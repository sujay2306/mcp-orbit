import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { Tool, Prompt, Resource } from "@modelcontextprotocol/sdk/types.js";
import { auth, UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import type { ServerRecord, Store } from "./db.js";
import { StoreOAuthProvider } from "./oauth.js";

export const SEP = "__";

export type Status = "connecting" | "online" | "auth" | "error" | "offline";

export interface Upstream {
  record: ServerRecord;
  client: Client | null;
  status: Status;
  error: string | null;
  tools: Tool[];
  prompts: Prompt[];
  resources: Resource[];
  serverInfo: { name: string; version: string } | null;
  connectedAt: string | null;
}

const CONNECT_TIMEOUT_MS = 20_000;

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} timed out after ${ms}ms`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

const hasAuthHeader = (r: ServerRecord) => Object.keys(r.headers).some((k) => k.toLowerCase() === "authorization");

function makeTransport(r: ServerRecord, authProvider?: StoreOAuthProvider) {
  switch (r.transport) {
    case "http":
      return new StreamableHTTPClientTransport(new URL(r.url!), { requestInit: { headers: r.headers }, authProvider });
    case "sse":
      return new SSEClientTransport(new URL(r.url!), { requestInit: { headers: r.headers }, authProvider });
    case "stdio":
      return new StdioClientTransport({
        command: r.command!,
        args: r.args,
        env: { ...getDefaultEnvironment(), ...r.env },
        cwd: r.cwd ?? undefined,
        stderr: "ignore",
      });
  }
}

async function listAll<T>(fetchPage: (cursor?: string) => Promise<{ items: T[]; nextCursor?: string }>): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const page = await fetchPage(cursor);
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

/** Holds one live MCP client per registered upstream server. */
export class UpstreamManager {
  private upstreams = new Map<string, Upstream>();
  private listeners = new Set<() => void>();

  constructor(
    private store?: Store,
    private oauthCallbackUrl?: string,
  ) {}

  private oauthFor(r: ServerRecord) {
    if (r.transport === "stdio" || hasAuthHeader(r) || !this.store || !this.oauthCallbackUrl) return undefined;
    return new StoreOAuthProvider(r.name, this.store, this.oauthCallbackUrl);
  }

  /** Starts (or completes, with `code`) an OAuth sign-in. Returns the URL to open, or null if already signed in. */
  async authorize(name: string, code?: string): Promise<string | null> {
    const u = this.upstreams.get(name);
    if (!u) throw new Error(`unknown server: ${name}`);
    const provider = this.oauthFor(u.record);
    if (!provider) throw new Error(`${name} does not use OAuth`);
    const result = await auth(provider, { serverUrl: u.record.url!, authorizationCode: code });
    if (result === "REDIRECT") return this.store!.oauthGet(name).authUrl;
    await this.reconnect(name);
    return null;
  }

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  all(): Upstream[] {
    return [...this.upstreams.values()].sort((a, b) => a.record.name.localeCompare(b.record.name));
  }

  get(name: string) {
    return this.upstreams.get(name);
  }

  async add(record: ServerRecord) {
    await this.remove(record.name);
    const u: Upstream = {
      record,
      client: null,
      status: "connecting",
      error: null,
      tools: [],
      prompts: [],
      resources: [],
      serverInfo: null,
      connectedAt: null,
    };
    this.upstreams.set(record.name, u);
    await this.connect(u);
    return u;
  }

  async remove(name: string) {
    const u = this.upstreams.get(name);
    if (!u) return;
    this.upstreams.delete(name);
    await u.client?.close().catch(() => {});
    this.emit();
  }

  async reconnect(name: string) {
    const u = this.upstreams.get(name);
    if (!u) throw new Error(`unknown server: ${name}`);
    await u.client?.close().catch(() => {});
    u.client = null;
    await this.connect(u);
    return u;
  }

  private async connect(u: Upstream) {
    u.status = "connecting";
    u.error = null;
    this.emit();
    const client = new Client({ name: "mcp-orbit", version: "0.1.0" });
    try {
      await withTimeout(client.connect(makeTransport(u.record, this.oauthFor(u.record))), CONNECT_TIMEOUT_MS, `connect to ${u.record.name}`);
      client.onclose = () => {
        if (this.upstreams.get(u.record.name) === u && u.client === client) {
          u.status = "offline";
          u.client = null;
          this.emit();
        }
      };
      u.client = client;
      u.serverInfo = client.getServerVersion() ?? null;
      await this.refreshCatalog(u);
      u.status = "online";
      u.connectedAt = new Date().toISOString();
    } catch (e) {
      const needsAuth = e instanceof UnauthorizedError || /\b401\b|unauthorized/i.test(String((e as Error)?.message));
      u.status = needsAuth && this.oauthFor(u.record) ? "auth" : "error";
      u.error = u.status === "auth" ? "Sign-in required" : e instanceof Error ? e.message : String(e);
      u.client = null;
      await client.close().catch(() => {});
    }
    this.emit();
  }

  private async refreshCatalog(u: Upstream) {
    const c = u.client!;
    const caps = c.getServerCapabilities() ?? {};
    u.tools = caps.tools
      ? await listAll(async (cursor) => {
          const r = await c.listTools(cursor ? { cursor } : undefined);
          return { items: r.tools, nextCursor: r.nextCursor };
        })
      : [];
    u.prompts = caps.prompts
      ? await listAll(async (cursor) => {
          const r = await c.listPrompts(cursor ? { cursor } : undefined);
          return { items: r.prompts, nextCursor: r.nextCursor };
        })
      : [];
    u.resources = caps.resources
      ? await listAll(async (cursor) => {
          const r = await c.listResources(cursor ? { cursor } : undefined);
          return { items: r.resources, nextCursor: r.nextCursor };
        })
      : [];
  }

  /** Returns a connected client for the server, reconnecting once if it dropped. */
  async clientFor(name: string): Promise<Client> {
    const u = this.upstreams.get(name);
    if (!u) throw new Error(`unknown server: ${name}`);
    if (!u.client) await this.connect(u);
    if (!u.client) throw new Error(`server ${name} is unavailable: ${u.error ?? u.status}`);
    return u.client;
  }

  async closeAll() {
    await Promise.all([...this.upstreams.values()].map((u) => u.client?.close().catch(() => {})));
  }
}

export function splitName(qualified: string): { server: string; name: string } | null {
  const i = qualified.indexOf(SEP);
  if (i <= 0) return null;
  return { server: qualified.slice(0, i), name: qualified.slice(i + SEP.length) };
}
