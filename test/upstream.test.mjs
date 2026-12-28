// Recovery of upstream connections, against a small in-process MCP server. Run `npm run build` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { spawnSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { UpstreamManager } from "../dist/upstream.js";
import { createApp } from "../dist/app.js";
import { Store } from "../dist/db.js";

const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "dist/cli.js");
const reply = (text) => async () => ({ content: [{ type: "text", text }] });

async function until(check, what) {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail(`timed out waiting for ${what}`);
}

/** An MCP server with real sessions. forget() drops them all, as a restart would. */
async function upstream(port = 0) {
  const sessions = new Map();
  const stats = { initialized: 0, calls: 0 };
  const http = createServer(async (req, res) => {
    const id = req.headers["mcp-session-id"];
    if (id && !sessions.has(id)) return res.writeHead(404).end("session not found");
    if (id) return sessions.get(id).transport.handleRequest(req, res);
    const server = new McpServer({ name: "up", version: "1" });
    server.registerTool("ping", { description: "Ping" }, async () => (stats.calls++, reply("pong")()));
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sid) => (stats.initialized++, sessions.set(sid, { server, transport })),
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  });
  await new Promise((r) => http.listen(port, "127.0.0.1", r));
  return {
    port: http.address().port,
    stats,
    sessions,
    forget: () => sessions.clear(),
    stop: () => (http.closeAllConnections(), new Promise((r) => http.close(r))),
  };
}

const record = (port) => ({
  name: "up", transport: "http", description: "", url: `http://127.0.0.1:${port}/mcp`, headers: {},
  command: null, args: [], env: {}, cwd: null, createdAt: "",
});
const ping = (m) => m.request("up", (c) => c.callTool({ name: "ping", arguments: {} }));

test("calls survive an upstream that lost its sessions, sharing one reconnect", async () => {
  const up = await upstream();
  const m = new UpstreamManager();
  try {
    await m.add(record(up.port));
    up.forget();
    const results = await Promise.all([ping(m), ping(m), ping(m)]);
    for (const r of results) assert.equal(r.content[0].text, "pong");
    assert.equal(up.stats.initialized, 2);
    assert.equal(up.stats.calls, 3, "each call runs once");
  } finally {
    await m.closeAll();
    await up.stop();
  }
});

test("a server that was down at startup comes online by itself", async () => {
  const probe = await upstream();
  await probe.stop();
  const m = new UpstreamManager(undefined, undefined, 50);
  let up;
  try {
    const u = await m.add(record(probe.port));
    assert.equal(u.status, "error");
    up = await upstream(probe.port);
    await until(() => u.status === "online", "the retry");
    assert.deepEqual(u.tools.map((t) => t.name), ["ping"]);
  } finally {
    await m.closeAll();
    await up?.stop();
  }
});

test("a removed server is not retried", async () => {
  const probe = await upstream();
  await probe.stop();
  const m = new UpstreamManager(undefined, undefined, 50);
  await m.add(record(probe.port));
  await m.remove("up");
  const up = await upstream(probe.port);
  try {
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(up.stats.initialized, 0);
  } finally {
    await m.closeAll();
    await up.stop();
  }
});

test("an in-flight group search cannot leave stale membership in later searches", async () => {
  const up = await upstream();
  const manager = new UpstreamManager();
  const store = new Store(":memory:");
  const app = createApp({ manager, store, adminToken: "test", defaultMode: "discover" });
  const headers = { authorization: "Bearer test", "content-type": "application/json", accept: "application/json, text/event-stream" };
  const searchMcp = async () => {
    const response = await app.request("/groups/g/mcp/discover", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "search_tools", arguments: { query: "ping" } },
      }),
    });
    assert.equal(response.status, 200);
    return (await response.json()).result.content[0].text;
  };
  try {
    await manager.add(record(up.port));
    const empty = { name: "g", description: "", tools: [], servers: [] };
    for (const membership of [{ tools: ["up__ping"] }, { servers: ["up"] }]) {
      store.upsertGroup({ ...empty, ...membership });
      const inFlight = searchMcp();
      store.upsertGroup(empty);
      assert.match(await inFlight, /up__ping/, "the request captured the old group");
      const fresh = await app.request("/api/search?q=ping&group=g", { headers });
      assert.equal(fresh.status, 200);
      assert.deepEqual(await fresh.json(), []);
      assert.match(await searchMcp(), /No matching tools/);
    }
  } finally {
    await manager.closeAll();
    await up.stop();
  }
});

test("search reuses a scoped index and refreshes it when tools or groups change", async () => {
  const up = await upstream();
  const manager = new UpstreamManager();
  const store = new Store(":memory:");
  const app = createApp({ manager, store, adminToken: "test", defaultMode: "discover" });
  const request = async (path, method = "GET", body) => {
    const res = await app.request("/api" + path, {
      method,
      headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 200);
    return res.json();
  };
  const search = (q, group = "") => request(`/search?q=${q}${group ? "&group=" + group : ""}`);
  try {
    await manager.add(record(up.port));
    const disabled = store.disabledTools.bind(store);
    let reads = 0;
    store.disabledTools = () => {
      reads++;
      return disabled();
    };
    const first = await search("ping");
    assert.deepEqual(first.map((hit) => hit.qualified), ["up__ping"]);
    assert.deepEqual(await search("ping"), first);
    assert.equal(reads, 1, "a repeated search should not read the disabled tools again");
    const [{ server }] = up.sessions.values();
    server.registerTool("late", { description: "Added later" }, reply("hi"));
    await until(async () => {
      server.sendToolListChanged();
      return (await search("later")).length > 0;
    }, "the new tool in search");
    assert.equal((await search("later"))[0].qualified, "up__late");
    const group = { name: "limited", description: "", tools: ["up__ping"], servers: [] };
    store.upsertGroup(group);
    assert.deepEqual(await search("ping", group.name), first, "group scores use only the group's tools");
    assert.deepEqual(await search("later", group.name), []);
    store.upsertGroup({ ...group, tools: ["up__late"] });
    assert.deepEqual(await search("ping", group.name), []);
    assert.equal((await search("later", group.name))[0].qualified, "up__late");
    await request("/tools/up__late", "PATCH", { enabled: false });
    assert.deepEqual(await search("later", group.name), []);
    assert.deepEqual(await search("later"), []);
    assert.equal((await request("/tools?q=later"))[0].enabled, false);
    await request("/tools/up__late", "PATCH", { enabled: true });
    assert.equal((await search("later"))[0].qualified, "up__late");
    assert.equal((await search("later", group.name))[0].qualified, "up__late");
    const { token } = store.createToken("limited-client", group.name);
    store.deleteGroup(group.name);
    const denied = await app.request("/groups/limited/mcp/discover", {
      method: "POST",
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "search_tools", arguments: { query: "later" } },
      }),
    });
    assert.equal(denied.status, 404);
    assert.equal((await app.request("/api/search?q=later&group=limited", {
      headers: { authorization: "Bearer test" },
    })).status, 404);
    store.upsertGroup(group);
    assert.deepEqual(await search("later", group.name), []);
    assert.deepEqual(await search("ping", group.name), first);
    await manager.remove("up");
    assert.deepEqual(await search("ping"), []);
  } finally {
    await manager.closeAll();
    await up.stop();
  }
});

test("tools added later show up when the server announces them", async () => {
  const up = await upstream();
  const m = new UpstreamManager();
  try {
    const u = await m.add(record(up.port));
    const [{ server }] = up.sessions.values();
    // The notification stream opens just after connecting, so announce until it gets through.
    server.registerTool("late", { description: "Added later" }, reply("hi"));
    await until(() => (server.sendToolListChanged(), u.tools.some((t) => t.name === "late")), "the new tool");
  } finally {
    await m.closeAll();
    await up.stop();
  }
});

for (const admin of ["", "secret"]) {
  test(`token create ${admin ? "does not warn when auth is on" : "warns when auth is off"}`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "orbit-token-"));
    const port = 19000 + Math.floor(Math.random() * 1000);
    const env = { ...process.env, ORBIT_ADMIN_TOKEN: admin, ORBIT_URL: `http://127.0.0.1:${port}` };
    const proc = spawn(process.execPath, [cli, "start", "--port", String(port), "--db", join(dir, "t.db")], { env, stdio: "ignore" });
    try {
      await until(() => fetch(env.ORBIT_URL).then(() => true, () => false), "the gateway");
      const r = spawnSync(process.execPath, [cli, "token", "create", "john", "--ttl", "1h"], { env, encoding: "utf8" });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /orb_/);
      assert.equal(/auth is off/.test(r.stderr), !admin);
    } finally {
      proc.kill();
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
}
