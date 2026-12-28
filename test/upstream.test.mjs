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
