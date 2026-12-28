// OAuth sign-in to an upstream server, end to end: the gateway finds the authorization server, registers itself,
// shows a sign-in URL, takes the callback, swaps the code for a token and then calls tools with it.
// The upstream here is a fake that speaks just enough OAuth. Run `npm run build` first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "dist/cli.js");
const port = 19000 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;
const ADMIN = "test-admin-token";
let proc, dir, up;
let out = ""; // what the gateway prints in its terminal

const api = async (method, path, body) => {
  const r = await fetch(base + "/api" + path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${ADMIN}` },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, body: r.status === 204 ? null : await r.json() };
};

async function until(check, what) {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail(`timed out waiting for ${what}`);
}

const readBody = (req) =>
  new Promise((resolve) => {
    let s = "";
    req.on("data", (d) => (s += d)).on("end", () => resolve(s));
  });

/** An MCP server that needs a bearer token, plus the OAuth endpoints that hand one out. */
async function oauthUpstream({ registration = true, staticTokens = [] } = {}) {
  const state = { clients: new Map(), codes: new Map(), tokens: new Set(staticTokens), refresh: new Set(), calls: 0, registered: 0, seen: [] };
  const http = createServer(async (req, res) => {
    const origin = `http://127.0.0.1:${http.address().port}`;
    const url = new URL(req.url, origin);
    const json = (code, body) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));

    if (url.pathname.startsWith("/.well-known/oauth-protected-resource")) {
      return json(200, { resource: `${origin}/mcp`, authorization_servers: [origin] });
    }
    if (url.pathname.startsWith("/.well-known/oauth-authorization-server")) {
      return json(200, {
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        ...(registration ? { registration_endpoint: `${origin}/register` } : {}),
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
      });
    }
    if (url.pathname.startsWith("/.well-known/")) return json(404, { error: "not_found" });

    if (url.pathname === "/register" && req.method === "POST" && registration) {
      const meta = JSON.parse(await readBody(req));
      const client_id = `client-${randomUUID()}`;
      state.clients.set(client_id, meta);
      state.registered++;
      return json(201, { ...meta, client_id, client_id_issued_at: Math.floor(Date.now() / 1000) });
    }

    if (url.pathname === "/token" && req.method === "POST") {
      const form = new URLSearchParams(await readBody(req));
      if (form.get("grant_type") === "authorization_code") {
        const grant = state.codes.get(form.get("code"));
        const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
        if (!grant || grant.client_id !== form.get("client_id") || grant.challenge !== challenge) {
          return json(400, { error: "invalid_grant" });
        }
        state.codes.delete(form.get("code"));
      } else if (!(form.get("grant_type") === "refresh_token" && state.refresh.has(form.get("refresh_token")))) {
        return json(400, { error: "unsupported_grant_type" });
      }
      const access_token = `at-${randomUUID()}`;
      const refresh_token = `rt-${randomUUID()}`;
      state.tokens.add(access_token);
      state.refresh.add(refresh_token);
      return json(200, { access_token, token_type: "Bearer", expires_in: 3600, refresh_token });
    }

    if (url.pathname === "/mcp") {
      const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
      if (!state.tokens.has(token)) {
        res.writeHead(401, {
          "content-type": "application/json",
          "www-authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
        });
        return res.end(JSON.stringify({ error: "invalid_token" }));
      }
      state.seen.push(token);
      const server = new McpServer({ name: "secure-up", version: "1" });
      server.registerTool("whoami", { description: "Says who is signed in" }, async () => {
        state.calls++;
        return { content: [{ type: "text", text: "signed in" }] };
      });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => (transport.close(), server.close()));
      await server.connect(transport);
      return transport.handleRequest(req, res);
    }
    json(404, { error: "not_found" });
  });
  await new Promise((r) => http.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${http.address().port}`;
  return {
    origin,
    state,
    /** What the sign-in page would do after the person approves: issue a code for this request. */
    approve(authUrl) {
      const q = new URL(authUrl).searchParams;
      const code = `code-${randomUUID()}`;
      state.codes.set(code, { client_id: q.get("client_id"), challenge: q.get("code_challenge") });
      return `${q.get("redirect_uri")}?code=${code}&state=${encodeURIComponent(q.get("state"))}`;
    },
    stop: () => (http.closeAllConnections(), new Promise((r) => http.close(r))),
  };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "orbit-oauth-"));
  const home = join(dir, "home");
  mkdirSync(home, { recursive: true });
  up = await oauthUpstream();
  proc = spawn(process.execPath, [cli, "start", "--port", String(port), "--db", join(dir, "t.db")], {
    env: { ...process.env, ORBIT_ADMIN_TOKEN: ADMIN, HOME: home, USERPROFILE: home },
    stdio: ["ignore", "pipe", "ignore"],
  });
  proc.stdout.on("data", (d) => (out += d));
  await until(async () => (await fetch(base + "/api/health", { headers: { authorization: `Bearer ${ADMIN}` } }).catch(() => null))?.ok, "the gateway to start");
});

after(async () => {
  proc?.kill();
  await up?.stop();
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

test("a server that needs sign-in waits with a sign-in URL instead of failing", async () => {
  const r = await api("POST", "/servers", { name: "secure", url: `${up.origin}/mcp` });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, "auth", `expected auth, got ${r.body.status}: ${r.body.error}`);

  const a = await api("POST", "/servers/secure/authorize");
  assert.equal(a.status, 200);
  const authUrl = new URL(a.body.authUrl);
  assert.equal(authUrl.origin + authUrl.pathname, `${up.origin}/authorize`);
  assert.equal(authUrl.searchParams.get("redirect_uri"), `${base}/oauth/callback`);
  assert.equal(authUrl.searchParams.get("response_type"), "code");
  assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
  assert.ok(authUrl.searchParams.get("code_challenge"), "PKCE challenge is sent");
  assert.ok(up.state.clients.has(authUrl.searchParams.get("client_id")), "the gateway registered itself as a client");
  assert.match(authUrl.searchParams.get("state"), /^secure\./);
  await until(() => out.includes("✗ secure (http) Sign-in required"), "the terminal to say sign-in is needed");
});

test("a callback with an unknown state is refused", async () => {
  const r = await fetch(`${base}/oauth/callback?code=anything&state=secure.not-the-real-state`);
  assert.equal(r.status, 400);
  assert.match(await r.text(), /Sign-in failed/);
  assert.equal((await api("GET", "/servers")).body.find((s) => s.name === "secure").status, "auth");
});

test("a callback with a code the server does not accept fails and stays signed out", async () => {
  const { authUrl } = (await api("POST", "/servers/secure/authorize")).body;
  const q = new URL(authUrl).searchParams;
  const r = await fetch(`${q.get("redirect_uri")}?code=made-up&state=${encodeURIComponent(q.get("state"))}`);
  assert.equal(r.status, 400);
  assert.match(await r.text(), /Sign-in failed/);
  assert.equal(up.state.tokens.size, 0);
});

test("after sign-in the server comes online and its tools can be called", async () => {
  const { authUrl } = (await api("POST", "/servers/secure/authorize")).body;
  const r = await fetch(up.approve(authUrl));
  const page = await r.text();
  assert.equal(r.status, 200, page);
  assert.match(page, /Signed in/);

  await until(async () => (await api("GET", "/servers")).body.find((s) => s.name === "secure").status === "online", "the server to come online");
  const s = (await api("GET", "/servers")).body.find((x) => x.name === "secure");
  assert.equal(s.counts.tools, 1);
  assert.equal(s.authUrl, null);
  // The terminal said "Sign-in required" earlier; it must not be left saying that.
  await until(() => out.includes("✓ secure (http) 1 tools"), "the terminal to say the server is online");
  assert.ok(out.indexOf("✓ secure (http) 1 tools") > out.lastIndexOf("✗ secure (http) Sign-in required"));
  assert.equal(out.split("✗ secure (http) Sign-in required").length - 1, 1, "the same state is not printed twice");

  const client = new Client({ name: "oauth-test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(base + "/mcp"), { requestInit: { headers: { authorization: `Bearer ${ADMIN}` } } }));
  try {
    const out = await client.callTool({ name: "secure__whoami", arguments: {} });
    assert.equal(out.content[0].text, "signed in");
  } finally {
    await client.close();
  }
  assert.equal(up.state.calls, 1);
  assert.equal(up.state.tokens.size, 1, "one access token was issued");
  assert.ok(up.state.seen.every((t) => up.state.tokens.has(t)), "every request carried the issued token");
});

test("the access token is never shown by the API", async () => {
  const body = JSON.stringify((await api("GET", "/servers")).body);
  for (const t of [...up.state.tokens, ...up.state.refresh]) assert.ok(!body.includes(t), "token leaked in /api/servers");
});

test("the sign-in survives a gateway restart", async () => {
  proc.kill();
  await new Promise((r) => proc.once("exit", r));
  const home = join(dir, "home");
  proc = spawn(process.execPath, [cli, "start", "--port", String(port), "--db", join(dir, "t.db")], {
    env: { ...process.env, ORBIT_ADMIN_TOKEN: ADMIN, HOME: home, USERPROFILE: home },
    stdio: "ignore",
  });
  await until(async () => (await fetch(base + "/api/health", { headers: { authorization: `Bearer ${ADMIN}` } }).catch(() => null))?.ok, "the gateway to restart");
  await until(async () => (await api("GET", "/servers")).body.find((s) => s.name === "secure")?.status === "online", "the server to come back online");
  assert.equal(up.state.registered, 1, "the gateway did not register a second client");
});

test("a server without automatic sign-in says to use a token, and works once it has one", async () => {
  // GitHub's server is like this: it only takes apps registered with it by hand.
  const manual = await oauthUpstream({ registration: false, staticTokens: ["pat-123"] });
  try {
    const r = await api("POST", "/servers", { name: "manual", url: `${manual.origin}/mcp` });
    assert.equal(r.status, 201);
    assert.equal(r.body.status, "error");
    assert.match(r.body.error, /does not offer automatic sign-in/);
    assert.match(r.body.error, /--bearer <token>/);
    assert.doesNotMatch(r.body.error, /dynamic client registration/);

    const a = await api("POST", "/servers/manual/authorize");
    assert.equal(a.status, 400);
    assert.match(a.body.error, /does not offer automatic sign-in/);

    const fixed = await api("POST", "/servers", { name: "manual", url: `${manual.origin}/mcp`, bearerToken: "pat-123" });
    assert.equal(fixed.body.status, "online", fixed.body.error);
    assert.equal(fixed.body.counts.tools, 1);
  } finally {
    await api("DELETE", "/servers/manual");
    await manual.stop();
  }
});
