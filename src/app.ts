import { Hono, type Context, type Next } from "hono";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { PLAYGROUND, type GroupRecord, type Store, type ServerRecord } from "./db.js";
import type { UpstreamManager } from "./upstream.js";
import { Gateway, META_TOOLS, VERSION, type Mode } from "./gateway.js";
import { catalog, estimateTokens, exposedTool, searchTools } from "./catalog.js";
import { parseDuration } from "./duration.js";
import { browserGuard, escapeHtml, requireJson } from "./security.js";
import { discoverClaudeConnectors, discoverLocal, expand, expandMap, sameTarget, slug } from "./discover.js";
import { matchConnector } from "./connectors.js";

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

export const serverInput = z
  .object({
    name: z.string().regex(NAME_RE, "lowercase letters, digits and dashes only (no '__')"),
    transport: z.enum(["http", "sse", "stdio"]).optional(),
    description: z.string().default(""),
    url: z.string().url().nullish(),
    headers: z.record(z.string(), z.string()).default({}),
    bearerToken: z.string().optional(),
    command: z.string().nullish(),
    args: z.array(z.string()).default([]),
    env: z.record(z.string(), z.string()).default({}),
    cwd: z.string().nullish(),
  })
  .transform((s) => {
    const transport = s.transport ?? (s.command ? "stdio" : "http");
    const headers = { ...s.headers };
    if (s.bearerToken) headers.Authorization = `Bearer ${s.bearerToken}`;
    return {
      name: s.name,
      transport,
      description: s.description,
      url: transport === "stdio" ? null : (s.url ?? null),
      headers: transport === "stdio" ? {} : headers,
      command: transport === "stdio" ? (s.command ?? null) : null,
      args: transport === "stdio" ? s.args : [],
      env: transport === "stdio" ? s.env : {},
      cwd: transport === "stdio" ? (s.cwd ?? null) : null,
    } satisfies Omit<ServerRecord, "createdAt">;
  })
  .refine((s) => (s.transport === "stdio" ? !!s.command : !!s.url), {
    message: "stdio servers need `command`; http/sse servers need `url`",
  });

const groupInput = z.object({
  name: z.string().regex(NAME_RE),
  description: z.string().default(""),
  tools: z.array(z.string()).default([]),
  servers: z.array(z.string()).default([]),
});

/**
 * Accepts the `mcpServers` map used by Claude Desktop, Cursor and most MCP clients, so an
 * existing client config can be pasted in as-is.
 */
export function parseClientConfig(json: unknown) {
  const root = (json ?? {}) as Record<string, any>;
  const map = (root.mcpServers ?? root.servers ?? root) as Record<string, any>;
  if (Array.isArray(map)) return map.map((s) => serverInput.parse(s));
  return Object.entries(map).map(([name, cfg]) => {
    const c = (cfg ?? {}) as Record<string, any>;
    const transport = c.type === "sse" ? "sse" : c.command ? "stdio" : "http";
    return serverInput.parse({
      name: name.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, ""),
      transport,
      description: c.description ?? "",
      url: c.url ?? c.serverUrl ? expand(String(c.url ?? c.serverUrl)) : undefined,
      headers: expandMap(c.headers),
      command: c.command ? expand(String(c.command)) : undefined,
      args: (c.args ?? []).map((a: unknown) => expand(String(a))),
      env: expandMap(c.env),
      cwd: c.cwd,
    });
  });
}

export interface AppOptions {
  store: Store;
  manager: UpstreamManager;
  adminToken: string | null;
  defaultMode: Mode;
  /** Extra hostnames accepted when no admin token is set. */
  allowedHosts?: string[];
  publicUrl?: string | null;
  serveStatic?: (app: Hono<any>) => void;
}

type Vars = { Variables: { tokenGroup: string | null | undefined; client: string | null } };

export function createApp({ store, manager, adminToken, defaultMode, allowedHosts, publicUrl, serveStatic }: AppOptions) {
  const app = new Hono<Vars>();
  const gateway = new Gateway(manager, store);

  if (!adminToken) app.use("*", browserGuard(allowedHosts ?? [], publicUrl));

  const bearer = (c: Context) => c.req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";

  const requireAdmin = async (c: Context, next: Next) => {
    if (adminToken && bearer(c) !== adminToken) return c.json({ error: "unauthorized" }, 401);
    await next();
  };

  // MCP clients may use the admin token (all tools) or a client token (optionally pinned to one group).
  const requireClient = async (c: Context<Vars>, next: Next) => {
    const token = bearer(c);
    if (!adminToken) {
      c.set("tokenGroup", undefined);
      c.set("client", c.req.header("user-agent")?.slice(0, 60) ?? null);
      return next();
    }
    if (token === adminToken) {
      c.set("tokenGroup", undefined);
      c.set("client", "admin");
      return next();
    }
    const rec = token ? store.resolveToken(token) : undefined;
    if (!rec) return c.json({ jsonrpc: "2.0", error: { code: -32001, message: "unauthorized" }, id: null }, 401);
    if (rec.expired) {
      return c.json({ jsonrpc: "2.0", error: { code: -32001, message: `token "${rec.name}" expired at ${rec.expiresAt}` }, id: null }, 401);
    }
    c.set("tokenGroup", rec.group);
    c.set("client", rec.name);
    return next();
  };

  const handleMcp = async (c: Context<Vars>, groupName: string | null, mode: Mode) => {
    const pinned = c.get("tokenGroup");
    if (pinned && pinned !== groupName) {
      return c.json({ jsonrpc: "2.0", error: { code: -32001, message: `token is limited to group "${pinned}"` }, id: null }, 403);
    }
    let group: GroupRecord | null = null;
    if (groupName) {
      group = store.getGroup(groupName) ?? null;
      if (!group) return c.json({ jsonrpc: "2.0", error: { code: -32004, message: `unknown group "${groupName}"` }, id: null }, 404);
    }
    if (c.req.method !== "POST") {
      return c.json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed (stateless gateway)" }, id: null }, 405);
    }
    store.markClientSeen();
    const server = gateway.createServer({ mode, group, client: c.get("client") });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      void server.close();
    }
  };

  const otherMode = (m: Mode): Mode => (m === "full" ? "discover" : "full");
  app.all("/mcp", requireClient, (c) => handleMcp(c, null, defaultMode));
  app.all(`/mcp/${otherMode(defaultMode)}`, requireClient, (c) => handleMcp(c, null, otherMode(defaultMode)));
  app.all(`/mcp/${defaultMode}`, requireClient, (c) => handleMcp(c, null, defaultMode));
  app.all("/groups/:group/mcp", requireClient, (c) => handleMcp(c, c.req.param("group") ?? null, defaultMode));
  app.all("/groups/:group/mcp/:mode{full|discover}", requireClient, (c) =>
    handleMcp(c, c.req.param("group") ?? null, c.req.param("mode") as Mode),
  );

  app.get("/oauth/callback", async (c) => {
    const state = c.req.query("state") ?? "";
    const code = c.req.query("code");
    const server = state ? store.oauthServerForState(state) : undefined;
    const page = (msg: string, ok: boolean) =>
      c.html(
        `<!doctype html><meta charset="utf-8"><title>mcp-orbit</title><body style="font:14px system-ui;background:#0b0b0c;color:#e4e4e7;display:grid;place-items:center;height:100vh;margin:0"><div><b>${ok ? "Signed in" : "Sign-in failed"}</b><p style="color:#a1a1aa">${escapeHtml(msg)}</p><script>setTimeout(()=>{try{window.opener&&window.opener.focus()}catch{};window.close()},1500)</script></div>`,
        ok ? 200 : 400,
      );
    if (!server || !code) return page(c.req.query("error_description") ?? c.req.query("error") ?? "Unknown or expired sign-in request.", false);
    try {
      store.oauthSet(server, "state", null);
      await manager.authorize(server, code);
      return page(`${server} is connected. You can close this tab.`, true);
    } catch (e) {
      return page(String(e instanceof Error ? e.message : e), false);
    }
  });

  // ------------------------------------------------------------------ REST API
  const api = new Hono();
  api.use("*", requireAdmin);
  api.use("*", requireJson);

  api.get("/health", (c) => c.json({ ok: true, version: VERSION }));

  api.get("/overview", (c) => {
    const all = catalog(manager, store);
    const enabled = all.filter((t) => t.enabled);
    const fullTokens = estimateTokens(enabled.map(exposedTool));
    const discoverTokens = estimateTokens(META_TOOLS);
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const ups = manager.all();
    return c.json({
      version: VERSION,
      authEnabled: !!adminToken,
      defaultMode,
      servers: {
        total: ups.length,
        online: ups.filter((u) => u.status === "online").length,
        error: ups.filter((u) => u.status === "error").length,
        auth: ups.filter((u) => u.status === "auth").length,
      },
      tools: { total: all.length, enabled: enabled.length },
      prompts: ups.reduce((n, u) => n + u.prompts.length, 0),
      resources: ups.reduce((n, u) => n + u.resources.length, 0),
      context: {
        fullTokens,
        discoverTokens,
        savedPct: fullTokens > 0 ? Math.max(0, Math.floor((1 - discoverTokens / fullTokens) * 100)) : 0,
      },
      calls: store.callStats(since),
      appCalls: store.appCalls(),
      // A successful call proves the earlier steps, also in databases from before they were recorded.
      setup: {
        server: store.appCalls() > 0 || ups.some((u) => u.connectedAt),
        client: store.appCalls() > 0 || store.hasSeenClient(),
        call: store.appCalls() > 0,
      },
      recent: store.recentCalls(12),
    });
  });

  // servers
  const serverView = (name: string) => {
    const u = manager.get(name);
    const rec = store.getServer(name);
    if (!rec) return null;
    return {
      ...rec,
      headers: Object.fromEntries(Object.keys(rec.headers).map((k) => [k, "••••••"])),
      env: Object.fromEntries(Object.keys(rec.env).map((k) => [k, "••••••"])),
      status: u?.status ?? "offline",
      error: u?.error ?? null,
      authUrl: u?.status === "auth" ? store.oauthGet(name).authUrl : null,
      serverInfo: u?.serverInfo ?? null,
      connectedAt: u?.connectedAt ?? null,
      counts: { tools: u?.tools.length ?? 0, prompts: u?.prompts.length ?? 0, resources: u?.resources.length ?? 0 },
    };
  };

  api.get("/servers", (c) => c.json(store.listServers().map((s) => serverView(s.name))));

  api.post("/servers", async (c) => {
    const parsed = serverInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, 400);
    const rec = store.upsertServer(parsed.data);
    await manager.add(rec);
    return c.json(serverView(rec.name), 201);
  });

  api.post("/import", async (c) => {
    let servers;
    try {
      servers = parseClientConfig(await c.req.json());
    } catch (e) {
      return c.json({ error: e instanceof z.ZodError ? e.issues.map((i) => i.message).join("; ") : String(e) }, 400);
    }
    await Promise.all(servers.map((s) => manager.add(store.upsertServer(s))));
    return c.json(servers.map((s) => serverView(s.name)), 201);
  });

  api.delete("/servers/:name", async (c) => {
    const name = c.req.param("name");
    if (!store.deleteServer(name)) return c.json({ error: "not found" }, 404);
    await manager.remove(name);
    return c.body(null, 204);
  });

  api.post("/servers/:name/reconnect", async (c) => {
    const name = c.req.param("name");
    if (!store.getServer(name)) return c.json({ error: "not found" }, 404);
    await manager.reconnect(name);
    return c.json(serverView(name));
  });

  // OAuth sign-in for upstream servers
  api.post("/servers/:name/authorize", async (c) => {
    const name = c.req.param("name");
    if (!store.getServer(name)) return c.json({ error: "not found" }, 404);
    try {
      const url = await manager.authorize(name);
      return c.json({ authUrl: url, server: serverView(name) });
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
  });

  // MCP servers already configured in local clients (Claude Code, Cursor, ...)
  // An entry that points back at this gateway (for example the "orbit" entry a user adds to
  // Claude Code) must not be offered for import: the gateway would end up calling itself.
  const isSelf = (url: string | null | undefined, self: URL) => {
    if (!url) return false;
    try {
      const u = new URL(url);
      const loopback = (h: string) => ["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "::1"].includes(h);
      const port = (x: URL) => x.port || (x.protocol === "https:" ? "443" : "80");
      const sameHost = u.hostname === self.hostname || (loopback(u.hostname) && loopback(self.hostname));
      return sameHost && port(u) === port(self);
    } catch {
      return false;
    }
  };

  const localView = (self: URL) => {
    const mine = store.listServers();
    const seenTargets = new Set<string>();
    const unique = discoverLocal().filter((f) => {
      if (isSelf(f.record.url, self)) return false;
      const key = `${f.record.transport}|${f.record.url ?? [f.record.command, ...f.record.args].join(" ")}`;
      if (seenTargets.has(key)) return false;
      seenTargets.add(key);
      return true;
    });
    return unique.map((f) => {
      const same = mine.find((m) => sameTarget(m, f.record));
      const nameTaken = mine.some((m) => m.name === f.record.name);
      return {
        id: f.id,
        client: f.client,
        scope: f.scope,
        file: f.file,
        name: f.name,
        transport: f.record.transport,
        target: f.record.url ?? [f.record.command, ...f.record.args].join(" "),
        envKeys: Object.keys(f.record.env),
        headerKeys: Object.keys(f.record.headers),
        imported: same?.name ?? null,
        suggestedName: same ? same.name : nameTaken ? `${f.record.name}-${f.client.split(" ").pop()!.toLowerCase()}` : f.record.name,
      };
    });
  };

  api.get("/discover/local", (c) => c.json(localView(new URL(c.req.url))));

  api.post("/discover/local/import", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { ids?: string[]; names?: Record<string, string> };
    const wanted = new Set(body.ids ?? []);
    const views = new Map(localView(new URL(c.req.url)).map((v) => [v.id, v]));
    const picked = discoverLocal().filter((f) => views.has(f.id) && wanted.has(f.id) && !views.get(f.id)?.imported);
    const seen = new Set<string>();
    const records = [];
    for (const f of picked) {
      const name = body.names?.[f.id] ?? views.get(f.id)!.suggestedName;
      if (seen.has(name) || store.listServers().some((m) => sameTarget(m, f.record))) continue;
      seen.add(name);
      records.push(store.upsertServer({ ...f.record, name, description: `from ${f.client}` }));
    }
    await Promise.all(records.map((r) => manager.add(r)));
    return c.json(records.map((r) => serverView(r.name)), 201);
  });

  // Connectors added on claude.ai: only their names are on disk, so each is looked up in the list of known servers.
  const connectorView = () => {
    const mine = store.listServers();
    const order = { available: 0, unknown: 1, "claude-only": 2 };
    return discoverClaudeConnectors()
      .map((id) => {
        const known = matchConnector(id);
        const name = known?.name ?? (id.replace(/^claude\.ai\s+/i, "") || id);
        const status: keyof typeof order = !known ? "unknown" : known.url ? "available" : "claude-only";
        const url = known?.url ?? null;
        const same = url ? mine.find((m) => m.transport !== "stdio" && m.url === url) : undefined;
        const wanted = slug(name);
        const nameTaken = mine.some((m) => m.name === wanted);
        return {
          id,
          name,
          status,
          url,
          transport: url ? known!.transport : null,
          imported: same?.name ?? null,
          suggestedName: same ? same.name : nameTaken ? `${wanted.slice(0, 41)}-claude` : wanted,
        };
      })
      .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  };

  api.get("/discover/connectors", (c) => c.json(connectorView()));

  // Only names Claude Code recorded can be imported, and the URL always comes from the built-in list, never the request.
  api.post("/discover/connectors/import", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { ids?: unknown };
    const wanted = new Set(Array.isArray(body?.ids) ? body.ids : []);
    const seen = new Set<string>();
    const records = [];
    for (const v of connectorView()) {
      if (!wanted.has(v.id) || v.status !== "available" || v.imported || !v.url || !v.transport) continue;
      if (seen.has(v.url) || seen.has(v.suggestedName)) continue;
      seen.add(v.url).add(v.suggestedName);
      records.push(
        store.upsertServer({
          name: v.suggestedName,
          transport: v.transport,
          description: "from Claude connectors",
          url: v.url,
          headers: {},
          command: null,
          args: [],
          env: {},
          cwd: null,
        }),
      );
    }
    await Promise.all(records.map((r) => manager.add(r)));
    return c.json(records.map((r) => serverView(r.name)), 201);
  });

  // tools
  api.get("/tools", (c) => {
    const q = c.req.query("q");
    const all = catalog(manager, store);
    const scores = q ? new Map(searchTools(all, q, 500).map((h) => [h.qualified, h.score])) : null;
    const list = all
      .filter((t) => !scores || scores.has(t.qualified))
      .map((t) => ({
        name: t.qualified,
        server: t.server,
        enabled: t.enabled,
        title: t.tool.title ?? t.tool.annotations?.title ?? null,
        description: t.tool.description ?? "",
        inputSchema: t.tool.inputSchema,
        annotations: t.tool.annotations ?? null,
        tokens: estimateTokens([exposedTool(t)]),
        score: scores?.get(t.qualified) ?? null,
      }));
    if (scores) list.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return c.json(list);
  });

  api.patch("/tools/:name", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { enabled?: boolean };
    if (typeof body.enabled !== "boolean") return c.json({ error: "`enabled` (boolean) is required" }, 400);
    store.setToolEnabled(c.req.param("name"), body.enabled);
    return c.json({ name: c.req.param("name"), enabled: body.enabled });
  });

  api.post("/tools/:name/invoke", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { arguments?: Record<string, unknown> };
    const started = performance.now();
    const result = await gateway.callTool(c.req.param("name"), body.arguments ?? {}, { mode: "full", group: null, client: PLAYGROUND });
    return c.json({ durationMs: Math.round(performance.now() - started), result });
  });

  api.get("/search", (c) => {
    const q = c.req.query("q") ?? "";
    const group = c.req.query("group") ? (store.getGroup(c.req.query("group")!) ?? null) : null;
    return c.json(searchTools(gateway.tools(group), q, Number(c.req.query("limit")) || 8));
  });

  api.get("/prompts", (c) =>
    c.json(manager.all().flatMap((u) => u.prompts.map((p) => ({ ...p, name: `${u.record.name}__${p.name}`, server: u.record.name })))),
  );
  api.get("/resources", (c) => c.json(manager.all().flatMap((u) => u.resources.map((r) => ({ ...r, server: u.record.name })))));

  // groups
  const groupView = (g: GroupRecord) => {
    const tools = gateway.tools(g);
    return { ...g, toolCount: tools.length, tokens: estimateTokens(tools.map(exposedTool)) };
  };
  api.get("/groups", (c) => c.json(store.listGroups().map(groupView)));
  api.post("/groups", async (c) => {
    const parsed = groupInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, 400);
    return c.json(groupView(store.upsertGroup(parsed.data)), 201);
  });
  api.delete("/groups/:name", (c) =>
    store.deleteGroup(c.req.param("name")) ? c.body(null, 204) : c.json({ error: "not found" }, 404),
  );

  // tokens
  api.get("/tokens", (c) => c.json(store.listTokens()));
  api.post("/tokens", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { name?: string; group?: string | null; ttl?: string | number | null };
    if (!body.name) return c.json({ error: "`name` is required" }, 400);
    if (body.group && !store.getGroup(body.group)) return c.json({ error: `unknown group "${body.group}"` }, 400);
    let ttl: number | null = null;
    if (body.ttl !== undefined && body.ttl !== null && body.ttl !== "") {
      try {
        ttl = parseDuration(body.ttl);
      } catch (e) {
        return c.json({ error: (e as Error).message }, 400);
      }
    }
    // Tokens are only checked when an admin token is set, so tell the caller whether this one has any effect yet.
    return c.json({ ...store.createToken(body.name, body.group || null, ttl), enforced: !!adminToken }, 201);
  });
  api.delete("/tokens/:id", (c) =>
    store.deleteToken(c.req.param("id")) ? c.body(null, 204) : c.json({ error: "not found" }, 404),
  );

  api.get("/calls", (c) => c.json(store.recentCalls(Math.min(Number(c.req.query("limit")) || 100, 1000))));

  const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  api.get("/calls/export", (c) => {
    const format = c.req.query("format") ?? "csv";
    if (format !== "csv" && format !== "json") return c.json({ error: "format must be csv or json" }, 400);
    const calls = store.recentCalls(Math.min(Number(c.req.query("limit")) || 1000, 1000));
    const rows = calls.map((call) => ({
      id: call.id,
      time: call.ts,
      client: call.client,
      server: call.server,
      tool: call.target,
      duration_ms: call.durationMs,
      ok: call.ok,
      error: call.error,
    }));
    if (format === "json") return c.json(rows);
    const header = "id,time,client,server,tool,duration_ms,ok,error";
    const body = [header, ...rows.map((row) => Object.values(row).map(csvCell).join(","))].join("\n") + "\n";
    return c.body(body, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mcp-orbit-calls.csv"',
    });
  });

  app.route("/api", api);
  serveStatic?.(app);
  return app;
}
