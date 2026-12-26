// The parts of the CLI people meet first. Run `npm run build` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Store } from "../dist/db.js";

const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "dist/cli.js");
const { FORCE_COLOR, ...env } = process.env;
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { env, encoding: "utf8", timeout: 10_000 });

test("a mistyped command gets a suggestion and fails", () => {
  const r = run("strat");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Did you mean `mcp-orbit start`/);
  assert.doesNotMatch(run("xyzzyplugh").stderr, /Did you mean/);
});

test("piped output has no colour codes", () => {
  const r = run("help");
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /\x1b/);
});

test("a port that is taken is explained", async () => {
  const busy = createServer();
  await new Promise((r) => busy.listen(0, "127.0.0.1", r));
  try {
    const r = run("demo", "--port", String(busy.address().port));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /already in use/);
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  } finally {
    busy.close();
  }
});

test("demo serves the toy tools", async () => {
  const port = 20000 + Math.floor(Math.random() * 1000);
  const p = spawn(process.execPath, [cli, "demo", "--port", String(port)], { env, stdio: ["ignore", "pipe", "ignore"] });
  try {
    let out = "";
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`demo did not start:\n${out}`)), 10_000);
      p.stdout.on("data", (d) => (out += d).includes("✓ toys") && (clearTimeout(t), resolve()));
    });
    const c = new Client({ name: "demo-test", version: "1" });
    await c.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp/discover`)));
    const found = await c.callTool({ name: "search_tools", arguments: { query: "roll dice" } });
    assert.match(found.content[0].text.split("\n")[0], /toys__roll_dice/);
    const r = await c.callTool({ name: "call_tool", arguments: { name: "toys__roll_dice", arguments: { count: 3 } } });
    assert.match(r.content[0].text, /🎲 \d \+ \d \+ \d = \d+/);
    await c.close();
    const get = (path) => fetch(`http://127.0.0.1:${port}${path}`);
    const page = await get("/");
    assert.equal(page.headers.get("cache-control"), "no-cache", "updates must reach the browser");
    const [asset] = (await page.text()).match(/\/assets\/[^"]+\.js/);
    assert.match((await get(asset)).headers.get("cache-control"), /immutable/);
    assert.equal((await get("/assets/gone.js")).headers.get("cache-control"), "no-cache");
  } finally {
    p.kill();
  }
});

test("starting twice says mcp-orbit is already running", async () => {
  const port = String(22000 + Math.floor(Math.random() * 1000));
  const p = spawn(process.execPath, [cli, "demo", "--port", port], { env, stdio: ["ignore", "pipe", "ignore"] });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("demo did not start")), 10_000);
      p.stdout.on("data", (d) => String(d).includes("listening on") && (clearTimeout(t), resolve()));
    });
    const r = run("demo", "--port", port);
    assert.match(r.stdout, /already running/);
    assert.doesNotMatch(r.stderr, /EADDRINUSE|error:/);
  } finally {
    p.kill();
  }
});

test("confetti stays out of piped output", async () => {
  const home = mkdtempSync(join(tmpdir(), "orbit-home-"));
  const port = 21000 + Math.floor(Math.random() * 1000);
  const p = spawn(process.execPath, [cli, "demo", "--port", String(port)], { env: { ...env, HOME: home, USERPROFILE: home }, stdio: ["ignore", "pipe", "ignore"] });
  try {
    let out = "";
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`demo did not start:\n${out}`)), 10_000);
      p.stdout.on("data", (d) => (out += d).includes("Try it") && (clearTimeout(t), resolve()));
    });
    assert.doesNotMatch(out, /\x1b/);
    assert.equal(existsSync(join(home, ".mcp-orbit")), false);
  } finally {
    p.kill();
    rmSync(home, { recursive: true, force: true });
  }
});

test("start rejects invalid --log-keep and ORBIT_LOG_KEEP values", () => {
  for (const bad of ["0", "-5", "1.5", "abc", ""]) {
    const r = run("start", `--log-keep=${bad}`);
    assert.equal(r.status, 1, `expected failure for --log-keep=${JSON.stringify(bad)}`);
    assert.match(r.stderr, /--log-keep.*positive whole number/);
  }
  for (const bad of ["0", "-1", "2.5", "many", ""]) {
    const r = spawnSync(process.execPath, [cli, "start"], {
      env: { ...env, ORBIT_LOG_KEEP: bad },
      encoding: "utf8",
      timeout: 10_000,
    });
    assert.equal(r.status, 1, `expected failure for ORBIT_LOG_KEEP=${JSON.stringify(bad)}`);
    assert.match(r.stderr, /ORBIT_LOG_KEEP.*positive whole number/);
  }
});

test("help lists --log-keep and ORBIT_LOG_KEEP, and start accepts valid values", async () => {
  const help = run("help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--log-keep/);
  assert.match(help.stdout, /ORBIT_LOG_KEEP/);

  const port = String(23000 + Math.floor(Math.random() * 1000));
  const p = spawn(process.execPath, [cli, "start", "--port", port, "--db", ":memory:", "--log-keep", "25"], {
    env: { ...env, ORBIT_LOG_KEEP: "invalid-overridden-by-flag" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    let out = "";
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`start did not listen:\nstdout: ${out}\nstderr: ${err}`)), 10_000);
      p.on("exit", (code) => (clearTimeout(t), reject(new Error(`start exited (${code}): ${err}`))));
      p.stdout.on("data", (d) => (out += d).includes("listening on") && (clearTimeout(t), resolve()));
    });
    assert.match(out, /listening on/);
  } finally {
    p.kill();
  }
});

test("Store.pruneCalls keeps only the requested number of newest calls", () => {
  const store = new Store(":memory:");
  for (let i = 1; i <= 8; i++) {
    store.logCall({ kind: "tool", target: `demo__t${i}`, server: "demo", durationMs: i, ok: true, error: null, client: "test" });
  }
  store.pruneCalls(3);
  const kept = store.recentCalls(100);
  assert.deepEqual(kept.map((c) => c.target), ["demo__t8", "demo__t7", "demo__t6"]);
});
