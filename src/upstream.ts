import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport, StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  PromptListChangedNotificationSchema,
  ResourceListChangedNotificationSchema,
  ToolListChangedNotificationSchema,
  type Tool,
  type Prompt,
  type Resource,
} from "@modelcontextprotocol/sdk/types.js";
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
const RETRY_MAX_MS = 5 * 60_000;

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

/**
 * Some servers, GitHub's among them, only accept apps that were registered with them by hand, so the gateway cannot
 * start a sign-in by itself. The SDK reports that in protocol terms; say what to do instead.
 */
export const NO_AUTO_SIGN_IN =
  "This server does not offer automatic sign-in. Add it again with an access token: the Bearer token field in the dashboard, or --bearer <token> on the command line.";
const noAutoSignIn = (e: unknown) => /dynamic client registration/i.test(String((e as Error)?.message ?? e));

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

/**
 * True when a Streamable HTTP server answered 404 to a request that carried our session ID, which is how it says
 * the session is gone (usually after a restart). The request was refused, so it is safe to send again.
 */
function sessionLost(client: Client, e: unknown): boolean {
  return e instanceof StreamableHTTPError && e.code === 404 && !!client.transport?.sessionId;
}

/** Holds one live MCP client per registered upstream server. */
export class UpstreamManager {
  private upstreams = new Map<string, Upstream>();
  private listeners = new Set<() => void>();
  private connecting = new Map<Upstream, Promise<void>>();
  private retries = new Map<Upstream, { failures: number; timer: NodeJS.Timeout }>();
  private closed = false;

  constructor(
    private store?: Store,
    private oauthCallbackUrl?: string,
    /** Wait before the first retry of a failed connection. Doubles each time, up to five minutes. */
    private retryBaseMs = 5_000,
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
    const result = await auth(provider, { serverUrl: u.record.url!, authorizationCode: code }).catch((e) => {
      throw noAutoSignIn(e) ? new Error(NO_AUTO_SIGN_IN) : e;
    });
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
    await this.connectShared(u);
    return u;
  }

  async remove(name: string) {
    const u = this.upstreams.get(name);
    if (!u) return;
    this.upstreams.delete(name);
    this.clearRetry(u);
    await u.client?.close().catch(() => {});
    this.emit();
  }

  async reconnect(name: string) {
    const u = this.upstreams.get(name);
    if (!u) throw new Error(`unknown server: ${name}`);
    // An attempt already under way may be using old credentials, so let it finish and then connect again.
    await this.connecting.get(u);
    const old = u.client;
    u.client = null;
    await old?.close().catch(() => {});
    await this.connectShared(u);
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
      // Removed (or shut down) while connecting: the catch below closes the connection.
      if (!this.isCurrent(u)) throw new Error("server was removed");
      u.client = client;
      this.watchLists(u, client);
      u.serverInfo = client.getServerVersion() ?? null;
      await this.refreshCatalog(u, client);
      u.status = "online";
      this.clearRetry(u);
      u.connectedAt = new Date().toISOString();
    } catch (e) {
      const needsAuth = e instanceof UnauthorizedError || /\b401\b|unauthorized/i.test(String((e as Error)?.message));
      u.status = needsAuth && this.oauthFor(u.record) ? "auth" : "error";
      const manual = u.status === "error" && noAutoSignIn(e);
      u.error = u.status === "auth" ? "Sign-in required" : manual ? NO_AUTO_SIGN_IN : e instanceof Error ? e.message : String(e);
      u.client = null;
      await client.close().catch(() => {});
      // A server waiting for sign-in, or for a token, needs a person, so only other failures are retried.
      if (u.status === "error" && !manual) this.scheduleRetry(u);
      else this.clearRetry(u);
    }
    this.emit();
  }

  private isCurrent(u: Upstream) {
    return !this.closed && this.upstreams.get(u.record.name) === u;
  }

  private scheduleRetry(u: Upstream) {
    if (!this.isCurrent(u)) return;
    const failures = (this.retries.get(u)?.failures ?? 0) + 1;
    this.clearRetry(u);
    const timer = setTimeout(
      () => {
        if (this.isCurrent(u) && !u.client) void this.connectShared(u);
      },
      Math.min(this.retryBaseMs * 2 ** (failures - 1), RETRY_MAX_MS),
    );
    timer.unref();
    this.retries.set(u, { failures, timer });
  }

  private clearRetry(u: Upstream) {
    clearTimeout(this.retries.get(u)?.timer);
    this.retries.delete(u);
  }

  /** Reloads the catalog when the server says its tools, prompts or resources changed. */
  private watchLists(u: Upstream, client: Client) {
    let running = false;
    let again = false;
    const refresh = async () => {
      again = true;
      if (running) return;
      running = true;
      while (again && u.client === client) {
        again = false;
        // On failure the previous list stays in place.
        await this.refreshCatalog(u, client).catch(() => {});
        this.emit();
      }
      running = false;
    };
    for (const schema of [ToolListChangedNotificationSchema, PromptListChangedNotificationSchema, ResourceListChangedNotificationSchema]) {
      client.setNotificationHandler(schema, () => void refresh());
    }
  }

  private async refreshCatalog(u: Upstream, c: Client) {
    const caps = c.getServerCapabilities() ?? {};
    const tools = caps.tools
      ? await listAll(async (cursor) => {
          const r = await c.listTools(cursor ? { cursor } : undefined);
          return { items: r.tools, nextCursor: r.nextCursor };
        })
      : [];
    const prompts = caps.prompts
      ? await listAll(async (cursor) => {
          const r = await c.listPrompts(cursor ? { cursor } : undefined);
          return { items: r.prompts, nextCursor: r.nextCursor };
        })
      : [];
    const resources = caps.resources
      ? await listAll(async (cursor) => {
          const r = await c.listResources(cursor ? { cursor } : undefined);
          return { items: r.resources, nextCursor: r.nextCursor };
        })
      : [];
    if (u.client === c) Object.assign(u, { tools, prompts, resources });
  }

  /** Returns a connected client for the server, reconnecting once if it dropped. */
  async clientFor(name: string): Promise<Client> {
    const u = this.upstreams.get(name);
    if (!u) throw new Error(`unknown server: ${name}`);
    if (!u.client) await this.connectShared(u);
    if (!u.client) throw new Error(`server ${name} is unavailable: ${u.error ?? u.status}`);
    return u.client;
  }

  /** Runs a request against a server. If the server lost our session, starts a new one and tries once more. */
  async request<T>(name: string, fn: (client: Client) => Promise<T>): Promise<T> {
    const client = await this.clientFor(name);
    try {
      return await fn(client);
    } catch (e) {
      if (!sessionLost(client, e)) throw e;
      const u = this.upstreams.get(name);
      // Another request may have replaced the client already. The old one is not closed here, because that would
      // fail requests still waiting for their own 404.
      if (u?.client === client) u.client = null;
      return fn(await this.clientFor(name));
    }
  }

  /** Requests that find the server disconnected at the same time share one connection attempt. */
  private connectShared(u: Upstream): Promise<void> {
    let p = this.connecting.get(u);
    if (!p) {
      p = this.connect(u).finally(() => this.connecting.delete(u));
      this.connecting.set(u, p);
    }
    return p;
  }

  async closeAll() {
    this.closed = true;
    for (const u of [...this.retries.keys()]) this.clearRetry(u);
    await Promise.all([...this.upstreams.values()].map((u) => u.client?.close().catch(() => {})));
  }
}

export function splitName(qualified: string): { server: string; name: string } | null {
  const i = qualified.indexOf(SEP);
  if (i <= 0) return null;
  return { server: qualified.slice(0, i), name: qualified.slice(i + SEP.length) };
}
