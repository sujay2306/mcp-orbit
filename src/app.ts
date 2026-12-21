import { Hono, type Context, type Next } from "hono";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import type { GroupRecord, Store, ServerRecord } from "./db.js";
import type { UpstreamManager } from "./upstream.js";
import { Gateway, META_TOOLS, VERSION, type Mode } from "./gateway.js";
import { catalog, estimateTokens, exposedTool, searchTools } from "./catalog.js";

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
      url: c.url ?? c.serverUrl,
      headers: c.headers ?? {},
      command: c.command,
      args: c.args ?? [],
      env: c.env ?? {},
    });
  });
}

export interface AppOptions {
  store: Store;
  manager: UpstreamManager;
  adminToken: string | null;
  defaultMode: Mode;
  serveStatic?: (app: Hono<any>) => void;
}

type Vars = { Variables: { tokenGroup: string | null | undefined; client: string | null } };

export function createApp({ store, manager, adminToken, defaultMode, serveStatic }: AppOptions) {
  const app = new Hono<Vars>();
  const gateway = new Gateway(manager, store);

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

  // ------------------------------------------------------------------ REST API
  const api = new Hono();
  api.use("*", requireAdmin);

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
      },
      tools: { total: all.length, enabled: enabled.length },
      prompts: ups.reduce((n, u) => n + u.prompts.length, 0),
      resources: ups.reduce((n, u) => n + u.resources.length, 0),
      context: {
        fullTokens,
        discoverTokens,
        savedPct: fullTokens > 0 ? Math.max(0, Math.round((1 - discoverTokens / fullTokens) * 100)) : 0,
      },
      calls: store.callStats(since),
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
    const result = await gateway.callTool(c.req.param("name"), body.arguments ?? {}, { mode: "full", group: null, client: "playground" });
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
    const body = (await c.req.json().catch(() => ({}))) as { name?: string; group?: string | null };
    if (!body.name) return c.json({ error: "`name` is required" }, 400);
    if (body.group && !store.getGroup(body.group)) return c.json({ error: `unknown group "${body.group}"` }, 400);
    return c.json(store.createToken(body.name, body.group || null), 201);
  });
  api.delete("/tokens/:id", (c) =>
    store.deleteToken(c.req.param("id")) ? c.body(null, 204) : c.json({ error: "not found" }, 404),
  );

  api.get("/calls", (c) => c.json(store.recentCalls(Math.min(Number(c.req.query("limit")) || 100, 1000))));

  app.route("/api", api);
  serveStatic?.(app);
  return app;
}
