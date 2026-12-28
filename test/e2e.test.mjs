// End-to-end: start the built gateway, register the demo server, talk to it over MCP.
// Run `npm run build` first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = 18000 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;
const ADMIN = "test-admin-token";
let proc, dir;

const api = async (method, path, body, token = ADMIN) => {
  const r = await fetch(base + "/api" + path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, body: r.status === 204 ? null : await r.json() };
};

async function mcp(path, token = ADMIN) {
  const client = new Client({ name: "e2e", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + path), { requestInit: { headers: { authorization: `Bearer ${token}` } } }),
  );
  return client;
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "orbit-"));
  // A fake home with MCP client configs, for the discovery test.
  const home = join(dir, "home");
  mkdirSync(join(home, ".cursor"), { recursive: true });
  writeFileSync(join(home, ".claude.json"), JSON.stringify({
    mcpServers: {
      "Demo Copy": { type: "stdio", command: process.execPath, args: [join(root, "examples/demo-server.mjs")] },
      orbit: { type: "http", url: `http://localhost:${port}/mcp/discover` },
    },
    projects: { "/tmp/proj": { mcpServers: { linear: { type: "http", url: "https://mcp.linear.app/mcp" } } } },
    claudeAiMcpEverConnected: ["claude.ai Linear", "claude.ai Gmail", "claude.ai Some Unknown Thing", 42, "claude.ai Linear"],
  }));
  writeFileSync(join(home, ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { linear: { url: "https://mcp.linear.app/mcp" }, api: { url: "https://${ORBIT_TEST_HOST}/mcp" } } }));
  proc = spawn(process.execPath, [join(root, "dist/cli.js"), "start", "--port", String(port), "--db", join(dir, "t.db")], {
    // os.homedir() reads USERPROFILE on Windows and HOME elsewhere.
    env: { ...process.env, ORBIT_ADMIN_TOKEN: ADMIN, HOME: join(dir, "home"), USERPROFILE: join(dir, "home"), ORBIT_TEST_HOST: "example.com" },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base + "/api/health", { headers: { authorization: `Bearer ${ADMIN}` } })).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const r = await api("POST", "/servers", { name: "demo", command: process.execPath, args: [join(root, "examples/demo-server.mjs")] });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, "online", r.body.error);
});

after(() => {
  proc?.kill();
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

test("setup steps are off until they happen", async () => {
  const setup = async () => (await api("GET", "/overview")).body.setup;
  assert.deepEqual(await setup(), { server: true, client: false, call: false });
  await (await mcp("/mcp")).close();
  assert.equal((await setup()).client, true);
});

test("api rejects missing admin token", async () => {
  assert.equal((await api("GET", "/servers", undefined, "nope")).status, 401);
});

test("full mode exposes namespaced tools and routes calls", async () => {
  const c = await mcp("/mcp");
  const { tools } = await c.listTools();
  assert.ok(tools.some((t) => t.name === "demo__add"));
  const r = await c.callTool({ name: "demo__add", arguments: { a: 2, b: 3 } });
  assert.equal(r.content[0].text, "5");
  const { prompts } = await c.listPrompts();
  assert.ok(prompts.some((p) => p.name === "demo__summarize"));
  const res = await c.readResource({ uri: "demo://readme" });
  assert.match(res.contents[0].text, /demo server/);
  await c.close();
});

test("discover mode exposes only meta-tools and finds the right tool", async () => {
  const c = await mcp("/mcp/discover");
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["call_tool", "describe_tool", "search_tools"]);
  const annotations = Object.fromEntries(tools.map((t) => [t.name, t.annotations]));
  assert.deepEqual(annotations.search_tools, {
    title: "Search tools",
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  assert.deepEqual(annotations.describe_tool, {
    title: "Describe tool",
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  assert.deepEqual(annotations.call_tool, {
    title: "Call tool",
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: true,
  });
  const s = await c.callTool({ name: "search_tools", arguments: { query: "fahrenheit to celsius" } });
  assert.match(s.content[0].text.split("\n")[0], /demo__convert_temperature/);
  const d = await c.callTool({ name: "describe_tool", arguments: { name: "demo__convert_temperature" } });
  assert.match(d.content[0].text, /"inputSchema"/);
  const r = await c.callTool({ name: "call_tool", arguments: { name: "demo__convert_temperature", arguments: { value: 100, to: "fahrenheit" } } });
  assert.equal(r.content[0].text, "212°F");
  await c.close();
});

test("disabled tools disappear and cannot be called", async () => {
  await api("PATCH", "/tools/demo__generate_uuid", { enabled: false });
  const c = await mcp("/mcp");
  assert.ok(!(await c.listTools()).tools.some((t) => t.name === "demo__generate_uuid"));
  const r = await c.callTool({ name: "demo__generate_uuid", arguments: {} });
  assert.equal(r.isError, true);
  await c.close();
  await api("PATCH", "/tools/demo__generate_uuid", { enabled: true });
});

test("group tokens only see their group", async () => {
  await api("POST", "/groups", { name: "notes", tools: ["demo__create_note", "demo__read_note"] });
  const { body } = await api("POST", "/tokens", { name: "notes-bot", group: "notes" });
  const c = await mcp("/groups/notes/mcp", body.token);
  assert.deepEqual((await c.listTools()).tools.map((t) => t.name).sort(), ["demo__create_note", "demo__read_note"]);
  const denied = await c.callTool({ name: "demo__add", arguments: { a: 1, b: 1 } });
  assert.equal(denied.isError, true);
  await c.close();
  await assert.rejects(mcp("/mcp", body.token));
});

test("expiring tokens stop working after their ttl", async () => {
  const bad = await api("POST", "/tokens", { name: "x", ttl: "soon" });
  assert.equal(bad.status, 400);
  const { body } = await api("POST", "/tokens", { name: "ci-job", ttl: "2s" });
  assert.ok(body.record.expiresAt);
  const c = await mcp("/mcp", body.token);
  assert.ok((await c.listTools()).tools.length > 0);
  await c.close();
  await new Promise((r) => setTimeout(r, 2200));
  const res = await fetch(base + "/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${body.token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(res.status, 401);
  assert.match((await res.json()).error.message, /expired/);
  const listed = (await api("GET", "/tokens")).body.find((t) => t.name === "ci-job");
  assert.equal(listed.expired, true);
});

test("calls are logged", async () => {
  const { body } = await api("GET", "/calls");
  assert.ok(body.some((c) => c.target === "demo__add" && c.ok));
});

test("only successful calls from AI apps count towards milestones", async () => {
  const count = async () => (await api("GET", "/overview")).body.appCalls;
  const before = await count();
  await api("POST", "/tools/demo__add/invoke", { arguments: { a: 1, b: 1 } });
  const c = await mcp("/mcp");
  await c.callTool({ name: "demo__read_note", arguments: { title: "missing" } });
  assert.equal(await count(), before, "the playground and failed calls do not count");
  await c.callTool({ name: "demo__add", arguments: { a: 1, b: 1 } });
  await c.close();
  assert.equal(await count(), before + 1);
  assert.equal((await api("GET", "/overview")).body.setup.call, true);
});

test("discovers servers configured in local apps", async () => {
  const { body } = await api("GET", "/discover/local");
  const byName = Object.fromEntries(body.map((f) => [f.name, f]));
  // stdio server that is already registered (as "demo") is recognised by its command line
  assert.equal(byName["Demo Copy"].imported, "demo");
  // the same linear URL in Claude Code and Cursor is listed once
  assert.equal(body.filter((f) => f.target === "https://mcp.linear.app/mcp").length, 1);
  // ${VAR} is expanded
  assert.equal(byName.api.target, "https://example.com/mcp");
  // an entry pointing back at this gateway is not offered
  assert.equal(byName.orbit, undefined);
  const r = await api("POST", "/discover/local/import", { ids: [byName["Demo Copy"].id] });
  assert.equal(r.body.length, 0, "already-registered servers are not imported twice");
});

test("lists the claude.ai connectors Claude Code has seen", async () => {
  const { status, body } = await api("GET", "/discover/connectors");
  assert.equal(status, 200);
  // the number and the repeated name are dropped
  assert.equal(body.length, 3);
  const byId = Object.fromEntries(body.map((v) => [v.id, v]));
  assert.deepEqual(byId["claude.ai Linear"], {
    id: "claude.ai Linear",
    name: "Linear",
    status: "available",
    url: "https://mcp.linear.app/mcp",
    transport: "http",
    imported: null,
    suggestedName: "linear",
  });
  // a connector that only exists inside Claude has no URL to add
  assert.deepEqual(
    { ...byId["claude.ai Gmail"], suggestedName: undefined },
    { id: "claude.ai Gmail", name: "Gmail", status: "claude-only", url: null, transport: null, imported: null, suggestedName: undefined },
  );
  const unknown = byId["claude.ai Some Unknown Thing"];
  assert.deepEqual([unknown.name, unknown.status, unknown.url, unknown.suggestedName], ["Some Unknown Thing", "unknown", null, "some-unknown-thing"]);
  assert.deepEqual(body.map((v) => v.status), ["available", "unknown", "claude-only"]);
});

test("only connectors with a known server can be imported", async () => {
  const names = async () => (await api("GET", "/servers")).body.map((s) => s.name).sort();
  const before = await names();
  for (const ids of [["claude.ai Notion"], ["https://evil.example/mcp"], ["claude.ai Gmail"], ["claude.ai Some Unknown Thing"], "claude.ai Gmail"]) {
    const r = await api("POST", "/discover/connectors/import", { ids });
    assert.equal(r.status, 201);
    assert.deepEqual(r.body, []);
  }
  assert.deepEqual(await names(), before);
});
