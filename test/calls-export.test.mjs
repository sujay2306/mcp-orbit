// Activity log export: route, CSV shape and admin gating. Run `npm run build` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../dist/app.js";
import { Store } from "../dist/db.js";

function makeApp(adminToken = null) {
  const dir = mkdtempSync(join(tmpdir(), "orbit-export-"));
  const store = new Store(join(dir, "t.db"));
  const app = createApp({ store, manager: null, adminToken, serveStatic: null });
  return { dir, store, app };
}

function recordCall(store) {
  store.logCall({
    kind: "tool",
    target: "demo__echo, loudly",
    server: "demo",
    durationMs: 42,
    ok: false,
    error: "boom \"quoted\"",
    client: "claude-code",
  });
}

test("GET /api/calls/export returns CSV with one row per call", async () => {
  const { dir, store, app } = makeApp();
  try {
    recordCall(store);
    const res = await app.request("/api/calls/export?format=csv", { headers: { host: "localhost" } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/csv/);
    const text = await res.text();
    const lines = text.trim().split("\n");
    assert.equal(lines[0], "id,time,client,server,tool,duration_ms,ok,error");
    assert.equal(lines.length, 2);
    assert.match(lines[1], /,claude-code,demo,"demo__echo, loudly",42,false,"boom ""quoted"""/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("GET /api/calls/export returns JSON with the same columns", async () => {
  const { dir, store, app } = makeApp();
  try {
    recordCall(store);
    const res = await app.request("/api/calls/export?format=json", { headers: { host: "localhost" } });
    assert.equal(res.status, 200);
    const rows = await res.json();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].tool, "demo__echo, loudly");
    assert.equal(rows[0].duration_ms, 42);
    assert.equal(rows[0].ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("GET /api/calls/export rejects an unknown format", async () => {
  const { dir, store, app } = makeApp();
  try {
    const res = await app.request("/api/calls/export?format=xml", { headers: { host: "localhost" } });
    assert.equal(res.status, 400);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("GET /api/calls/export needs the admin token when one is set", async () => {
  const { dir, store, app } = makeApp("secret-admin");
  try {
    recordCall(store);
    const denied = await app.request("/api/calls/export?format=csv");
    assert.equal(denied.status, 401);
    const allowed = await app.request("/api/calls/export?format=csv", {
      headers: { authorization: "Bearer secret-admin" },
    });
    assert.equal(allowed.status, 200);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
