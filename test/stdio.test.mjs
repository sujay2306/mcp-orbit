// `mcp-orbit stdio`: the gateway over stdin/stdout. Run `npm run build` first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "dist/cli.js");
let dir, config;

before(() => {
  dir = mkdtempSync(join(tmpdir(), "orbit-stdio-"));
  config = join(dir, "servers.json");
  writeFileSync(config, JSON.stringify({ mcpServers: { demo: { command: process.execPath, args: [join(root, "examples/demo-server.mjs")] } } }));
});
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

async function connect(...args) {
  const client = new Client({ name: "stdio-test", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "stdio", ...args], stderr: "ignore" }));
  return client;
}

test("discover mode lists the meta-tools with no servers set up", async () => {
  const c = await connect("--db", join(dir, "empty.db"), "--mode", "discover");
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name), ["search_tools", "describe_tool", "call_tool"]);
  for (const t of tools) {
    for (const hint of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
      assert.equal(typeof t.annotations?.[hint], "boolean", `${t.name} missing boolean ${hint}`);
    }
  }
  await c.close();
});

test("full mode lists upstream tools on the first request", async () => {
  const c = await connect("--db", join(dir, "full.db"), "--config", config);
  const { tools } = await c.listTools();
  assert.ok(tools.length > 0);
  assert.ok(tools.every((t) => t.name.startsWith("demo__")));
  await c.close();
});

test("exits when the client closes stdin, and prints nothing but MCP to stdout", async () => {
  const p = spawn(process.execPath, [cli, "stdio", "--db", join(dir, "exit.db"), "--config", config], { stdio: ["pipe", "pipe", "ignore"] });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  const exited = new Promise((r) => p.on("exit", r));
  p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }) + "\n");
  while (!out.includes("\n")) await new Promise((r) => setTimeout(r, 20));
  p.stdin.end();
  const timer = setTimeout(() => p.kill("SIGKILL"), 5000);
  assert.equal(await exited, 0);
  clearTimeout(timer);
  for (const line of out.trim().split("\n")) assert.equal(JSON.parse(line).jsonrpc, "2.0");
});
