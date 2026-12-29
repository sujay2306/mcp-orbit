// Protections for a gateway running without an admin token. Run `npm run build` first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { chmodSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = 19000 + Math.floor(Math.random() * 1000);
let proc, dir, db;

// node:http rather than fetch, which does not allow setting Host.
const send = (method, path, headers = {}, body) =>
  new Promise((resolve, reject) => {
    const r = request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
      let text = "";
      res.on("data", (d) => (text += d)).on("end", () => resolve({ status: res.statusCode, text }));
    });
    r.on("error", reject).end(body);
  });
const json = { "content-type": "application/json" };
const group = (name) => JSON.stringify({ name });

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "orbit-sec-"));
  db = join(dir, "t.db");
  writeFileSync(db, "");
  chmodSync(db, 0o644); // a database left behind by an older version
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, ORBIT_ALLOWED_HOSTS: "orbit.lan", ORBIT_PUBLIC_URL: "https://orbit.example.com" };
  delete env.ORBIT_ADMIN_TOKEN;
  proc = spawn(process.execPath, [join(root, "dist/cli.js"), "start", "--port", String(port), "--db", db], { env, stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    if ((await send("GET", "/api/health").catch(() => null))?.status === 200) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("gateway did not start");
});

after(() => {
  proc?.kill();
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

test("a cross-site request cannot register a stdio server", async () => {
  const marker = join(dir, "ran");
  const body = JSON.stringify({ name: "x", command: "touch", args: [marker] });
  for (const origin of ["https://evil.example", "http://localhost:3000", "null"]) {
    for (const type of ["text/plain", "application/json"]) {
      assert.equal((await send("POST", "/api/servers", { origin, "content-type": type }, body)).status, 403);
    }
  }
  assert.equal((await send("POST", "/mcp", { ...json, origin: "https://evil.example" }, "{}")).status, 403);
  assert.equal(existsSync(marker), false);
});

test("bodies must be declared as JSON", async () => {
  assert.equal((await send("POST", "/api/groups", { "content-type": "text/plain" }, group("a"))).status, 415);
  assert.equal((await send("POST", "/api/groups", {}, group("a"))).status, 415);
  assert.equal((await send("POST", "/api/groups", { "content-type": "application/json; charset=utf-8" }, group("a"))).status, 201);
});

test("unknown Host names are rejected (DNS rebinding)", async () => {
  for (const host of ["evil.example", `evil.example:${port}`, "localhost.evil.example", "127.0.0.1.evil.example"]) {
    assert.equal((await send("GET", "/api/tokens", { host })).status, 403, host);
  }
  for (const host of [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`, "192.168.1.5:8080", "orbit.lan", "orbit.example.com"]) {
    assert.equal((await send("GET", "/api/tokens", { host })).status, 200, host);
  }
});

test("the dashboard's own requests still work", async () => {
  const local = { ...json, host: `localhost:${port}`, origin: `http://localhost:${port}` };
  assert.equal((await send("POST", "/api/groups", local, group("b"))).status, 201);
  // behind a TLS proxy, with and without the original Host
  const pub = { ...json, origin: "https://orbit.example.com" };
  assert.equal((await send("POST", "/api/groups", { ...pub, host: "orbit.example.com" }, group("c"))).status, 201);
  assert.equal((await send("POST", "/api/groups", pub, group("d"))).status, 201);
});

test("the OAuth callback page escapes error text", async () => {
  for (const key of ["error", "error_description"]) {
    const { status, text } = await send("GET", `/oauth/callback?${key}=${encodeURIComponent("<img src=x onerror=alert(1)>")}`);
    assert.equal(status, 400);
    assert.ok(!text.includes("<img"));
    assert.ok(text.includes("&lt;img"));
  }
});

test("the database is private to its owner", { skip: process.platform === "win32" }, () => {
  for (const f of [db, `${db}-wal`, `${db}-shm`]) if (existsSync(f)) assert.equal(statSync(f).mode & 0o777, 0o600, f);
});
