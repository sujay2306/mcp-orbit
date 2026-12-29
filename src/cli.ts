#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { parseLogKeep, start, startStdio } from "./index.js";
import { VERSION } from "./gateway.js";
import { bold, closest, comet, dim, green, purple, red, yellow } from "./style.js";

const COMMANDS = "demo start stdio register import discover deregister reconnect list search enable disable call group token version help".split(" ");

const HELP = `${comet()} ${bold("mcp-orbit")} ${dim(VERSION)}  one MCP endpoint for all your MCP servers

New here? Try ${purple("mcp-orbit demo")}

Usage:
  mcp-orbit demo [--port 8099]          try it with built-in toy tools; nothing is saved
  mcp-orbit start [--port 8080] [--host 127.0.0.1] [--db orbit.db] [--config servers.json] [--mode full|discover] [--log-keep 10000]
  mcp-orbit stdio [--db orbit.db] [--config servers.json] [--mode full|discover]   serve one client over stdin/stdout

  mcp-orbit register --name <name> --url <url> [--sse] [--bearer <token>] [--header K=V]... [--description <text>]
  mcp-orbit register --name <name> --command <cmd> [--env K=V]... -- [args...]
  mcp-orbit import <file.json>          import an mcpServers config (Claude Desktop / Cursor format)
  mcp-orbit discover [--import all|name,...]   find servers already set up in Claude Code, Cursor, ...
  mcp-orbit deregister <name>
  mcp-orbit reconnect <name>

  mcp-orbit list servers|tools|groups|tokens|calls [--json]
  mcp-orbit search <query...> [--json]  search tools the way discovery mode does
  mcp-orbit enable <tool> | disable <tool>
  mcp-orbit call <tool> ['{"json":"args"}']

  mcp-orbit group create <name> [--servers a,b] [--tools s__t,...] [--description <text>]
  mcp-orbit group delete <name>
  mcp-orbit token create <name> [--group <group>] [--ttl 1h|30m|7d]
  mcp-orbit token delete <id>

Environment:
  ORBIT_URL           gateway URL for client commands (default http://127.0.0.1:8080)
  ORBIT_ADMIN_TOKEN   when set on the server, required for the API and MCP endpoints
  ORBIT_PUBLIC_URL    external URL of the gateway (used for OAuth redirects), default http://<host>:<port>
  ORBIT_ALLOWED_HOSTS extra hostnames to accept when no admin token is set (comma-separated)
  ORBIT_LOG_KEEP      activity log calls to keep (default 10000)
  ORBIT_PORT, ORBIT_HOST, ORBIT_DB, ORBIT_CONFIG, ORBIT_MODE   defaults for \`start\` (and \`stdio\`, where they apply)
`;

const base = (process.env.ORBIT_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(process.env.ORBIT_ADMIN_TOKEN ? { authorization: `Bearer ${process.env.ORBIT_ADMIN_TOKEN}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch((e) => {
    throw new Error(`cannot reach ${base} (${e.cause?.code ?? e.message}). Is \`mcp-orbit start\` running?`);
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data as any)?.error ?? `${res.status} ${res.statusText}`);
  return data as any;
}

const kv = (pairs: string[] = []) =>
  Object.fromEntries(
    pairs.map((p) => {
      const i = p.indexOf("=");
      if (i < 1) throw new Error(`expected KEY=VALUE, got "${p}"`);
      return [p.slice(0, i), p.slice(i + 1)];
    }),
  );

const dot = (s: string) => (s === "online" ? green : s === "connecting" || s === "auth" ? yellow : red)("●");

function table(rows: string[][], hint?: string) {
  if (rows.length === 0) return console.log(hint ? `(none)  ${dim("try:")} ${purple(hint)}` : "(none)");
  const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => strip(r[i] ?? "").length)));
  for (const r of rows) console.log(r.map((c, i) => c + " ".repeat(w[i] - strip(c).length)).join("  "));
}

/** The first free port from `from` upwards, so the demo starts even when its usual port is busy. */
async function freePort(from: number): Promise<number> {
  for (let port = from; port < from + 20; port++) {
    const free = await new Promise<boolean>((resolve) => {
      const probe = createServer();
      probe.once("error", () => resolve(false));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    });
    if (free) return port;
  }
  return from;
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const { values: o, positionals: pos } = parseArgs({
    args: argv.slice(1),
    allowPositionals: true,
    options: {
      port: { type: "string" },
      host: { type: "string" },
      db: { type: "string" },
      config: { type: "string" },
      mode: { type: "string" },
      "log-keep": { type: "string" },
      name: { type: "string" },
      url: { type: "string" },
      sse: { type: "boolean" },
      bearer: { type: "string" },
      header: { type: "string", multiple: true },
      command: { type: "string" },
      env: { type: "string", multiple: true },
      description: { type: "string" },
      servers: { type: "string" },
      tools: { type: "string" },
      group: { type: "string" },
      ttl: { type: "string" },
      import: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });

  switch (cmd) {
    case "demo":
      return start({
        port: o.port ? Number(o.port) : await freePort(8099),
        host: "127.0.0.1",
        dbPath: ":memory:",
        configPath: null,
        adminToken: null,
        defaultMode: "full",
        demo: true,
      });
    case "start": {
      const mode = (o.mode ?? process.env.ORBIT_MODE ?? "full") as "full" | "discover";
      if (mode !== "full" && mode !== "discover") throw new Error("--mode must be full or discover");
      const logKeep = parseLogKeep(
        o["log-keep"] ?? (process.env.ORBIT_LOG_KEEP || undefined),
        o["log-keep"] !== undefined ? "--log-keep" : "ORBIT_LOG_KEEP",
      );
      return start({
        port: Number(o.port ?? process.env.ORBIT_PORT ?? 8080),
        host: o.host ?? process.env.ORBIT_HOST ?? "127.0.0.1",
        dbPath: o.db ?? process.env.ORBIT_DB ?? "orbit.db",
        configPath: o.config ?? process.env.ORBIT_CONFIG ?? null,
        adminToken: process.env.ORBIT_ADMIN_TOKEN || null,
        defaultMode: mode,
        publicUrl: process.env.ORBIT_PUBLIC_URL || null,
        allowedHosts: process.env.ORBIT_ALLOWED_HOSTS?.split(","),
        logKeep,
      });
    }
    case "stdio": {
      const mode = (o.mode ?? process.env.ORBIT_MODE ?? "full") as "full" | "discover";
      if (mode !== "full" && mode !== "discover") throw new Error("--mode must be full or discover");
      return startStdio({
        dbPath: o.db ?? process.env.ORBIT_DB ?? "orbit.db",
        configPath: o.config ?? process.env.ORBIT_CONFIG ?? null,
        mode,
      });
    }
    case "register": {
      if (!o.name) throw new Error("--name is required");
      const s = await api("POST", "/servers", {
        name: o.name,
        transport: o.command ? "stdio" : o.sse ? "sse" : "http",
        url: o.url,
        bearerToken: o.bearer,
        headers: kv(o.header),
        command: o.command,
        args: pos,
        env: kv(o.env),
        description: o.description ?? "",
      });
      console.log(`${dot(s.status)} ${s.name}: ${s.status === "online" ? `${s.counts.tools} tools` : s.error}`);
      return;
    }
    case "import": {
      if (!pos[0]) throw new Error("usage: mcp-orbit import <file.json>");
      const res = await api("POST", "/import", JSON.parse(readFileSync(pos[0], "utf8")));
      for (const s of res) console.log(`${dot(s.status)} ${s.name}: ${s.status === "online" ? `${s.counts.tools} tools` : s.error}`);
      return;
    }
    case "discover": {
      const found = await api("GET", "/discover/local");
      if (o.import) {
        const want = o.import === "all" ? null : new Set(o.import.split(","));
        const ids = found.filter((f: any) => !f.imported && (!want || want.has(f.name) || want.has(f.suggestedName))).map((f: any) => f.id);
        const res = await api("POST", "/discover/local/import", { ids });
        for (const s of res) console.log(`${dot(s.status)} ${s.name}: ${s.status === "online" ? `${s.counts.tools} tools` : s.error}`);
        if (res.length === 0) console.log("nothing new to import");
        return;
      }
      return table(found.map((f: any) => [f.client, f.name, f.transport, f.target.slice(0, 60), f.imported ? `added as ${f.imported}` : "new"]));
    }
    case "deregister":
      await api("DELETE", `/servers/${pos[0]}`);
      return console.log(`removed ${pos[0]}`);
    case "reconnect": {
      const s = await api("POST", `/servers/${pos[0]}/reconnect`);
      return console.log(`${dot(s.status)} ${s.name}: ${s.status === "online" ? `${s.counts.tools} tools` : s.error}`);
    }
    case "list": {
      const what = pos[0] ?? "servers";
      if (what === "servers") {
        const items = await api("GET", "/servers");
        if (o.json) return console.log(JSON.stringify(items, null, 2));
        const rows = items.map((s: any) => [
          `${dot(s.status)} ${s.name}`,
          s.transport,
          s.url ?? [s.command, ...s.args].join(" "),
          s.status === "online" ? `${s.counts.tools} tools` : (s.error ?? s.status),
        ]);
        return table(rows, "mcp-orbit discover --import all");
      }
      if (what === "tools") {
        const items = await api("GET", "/tools");
        if (o.json) return console.log(JSON.stringify(items, null, 2));
        return table(items.map((t: any) => [t.enabled ? "✓" : "✗", t.name, `${t.tokens} tok`, t.description.split("\n")[0].slice(0, 70)]), "mcp-orbit discover --import all");
      }
      if (what === "groups") {
        const items = await api("GET", "/groups");
        if (o.json) return console.log(JSON.stringify(items, null, 2));
        return table(items.map((g: any) => [g.name, `${g.toolCount} tools`, `${base}/groups/${g.name}/mcp`]), "mcp-orbit group create <name> --servers a,b");
      }
      if (what === "tokens") {
        const items = await api("GET", "/tokens");
        if (o.json) return console.log(JSON.stringify(items, null, 2));
        return table(items.map((t: any) => [t.id, t.name, t.group ?? "(all)", `${t.prefix}…`, t.expired ? "EXPIRED" : t.expiresAt ? `expires ${t.expiresAt}` : "no expiry", t.lastUsedAt ?? "never used"]), "mcp-orbit token create <name> --ttl 1h");
      }
      if (what === "calls") {
        const items = await api("GET", "/calls?limit=30");
        if (o.json) return console.log(JSON.stringify(items, null, 2));
        return table(items.map((c: any) => [c.ts.slice(11, 19), c.ok ? green("ok") : red("err"), c.target, `${c.durationMs}ms`, c.client ?? ""]));
      }
      throw new Error(`unknown list target: ${what}`);
    }
    case "search": {
      const hits = await api("GET", `/search?q=${encodeURIComponent(pos.join(" "))}`);
      if (o.json) return console.log(JSON.stringify(hits, null, 2));
      return table(hits.map((h: any) => [h.score.toFixed(2), h.qualified, h.description.split("\n")[0].slice(0, 80)]));
    }
    case "enable":
    case "disable":
      await api("PATCH", `/tools/${pos[0]}`, { enabled: cmd === "enable" });
      return console.log(`${cmd}d ${pos[0]}`);
    case "call": {
      const r = await api("POST", `/tools/${pos[0]}/invoke`, { arguments: pos[1] ? JSON.parse(pos[1]) : {} });
      for (const c of r.result.content ?? []) console.log(c.type === "text" ? c.text : JSON.stringify(c, null, 2));
      if (r.result.isError) process.exitCode = 1;
      return;
    }
    case "group": {
      if (pos[0] === "create") {
        const split = (s?: string) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);
        const g = await api("POST", "/groups", { name: pos[1], description: o.description ?? "", servers: split(o.servers), tools: split(o.tools) });
        return console.log(`group ${g.name}: ${g.toolCount} tools → ${base}/groups/${g.name}/mcp`);
      }
      if (pos[0] === "delete") {
        await api("DELETE", `/groups/${pos[1]}`);
        return console.log(`deleted group ${pos[1]}`);
      }
      throw new Error("usage: mcp-orbit group create|delete <name>");
    }
    case "token": {
      if (pos[0] === "create") {
        const r = await api("POST", "/tokens", { name: pos[1], group: o.group ?? null, ttl: o.ttl ?? null });
        const exp = r.record.expiresAt ? `, expires ${new Date(r.record.expiresAt).toLocaleString()}` : "";
        console.log(`token for ${r.record.name}${r.record.group ? ` (group ${r.record.group})` : ""}${exp}:\n\n  ${r.token}\n\nIt is shown only once.`);
        if (r.enforced === false) {
          console.error(
            "\nwarning: auth is off, so the gateway does not check tokens yet. Anyone who can reach it can use every tool." +
              "\n         Restart it with ORBIT_ADMIN_TOKEN set to enforce tokens, groups and expiry.",
          );
        }
        return;
      }
      if (pos[0] === "delete") {
        await api("DELETE", `/tokens/${pos[1]}`);
        return console.log(`revoked ${pos[1]}`);
      }
      throw new Error("usage: mcp-orbit token create|delete ...");
    }
    case "version":
    case "--version":
    case "-v":
      return console.log(VERSION);
    case undefined:
    case "help":
    case "--help":
    case "-h":
      return console.log(HELP);
    default: {
      const guess = closest(cmd, COMMANDS);
      throw new Error(`unknown command "${cmd}".${guess ? ` Did you mean \`mcp-orbit ${guess}\`?` : ""} Run \`mcp-orbit help\` to see them all.`);
    }
  }
}

main().catch((e) => {
  console.error(`error: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
