import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Store } from "./db.js";
import { UpstreamManager } from "./upstream.js";
import { createApp, parseClientConfig } from "./app.js";
import { Gateway, type Mode } from "./gateway.js";

export interface StartOptions {
  port: number;
  host: string;
  dbPath: string;
  configPath: string | null;
  adminToken: string | null;
  defaultMode: Mode;
  publicUrl?: string | null;
  allowedHosts?: string[];
}

function loadConfig(store: Store, path: string | null) {
  if (!path) return;
  if (!existsSync(path)) throw new Error(`config file not found: ${path}`);
  for (const s of parseClientConfig(JSON.parse(readFileSync(path, "utf8")))) store.upsertServer(s);
}

export interface StdioOptions {
  dbPath: string;
  configPath: string | null;
  mode: Mode;
}

/**
 * Serves the gateway to a single client over stdin/stdout, with no HTTP server or dashboard.
 * stdout carries only MCP messages, so anything for people goes to stderr.
 */
export async function startStdio(opts: StdioOptions) {
  const store = new Store(opts.dbPath);
  const manager = new UpstreamManager(store, "http://127.0.0.1:8080/oauth/callback");
  loadConfig(store, opts.configPath);

  const connecting = Promise.allSettled(
    store.listServers().map(async (rec) => {
      const u = await manager.add(rec);
      if (u.status !== "online") console.error(`mcp-orbit: ${rec.name} is not available: ${u.error ?? u.status}`);
    }),
  );
  // Clients usually list tools once, right after connecting, so in full mode give upstreams a moment to come up.
  if (opts.mode === "full") {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([connecting, new Promise((r) => (timer = setTimeout(r, 10_000)))]);
    clearTimeout(timer);
  }

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await manager.closeAll();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.stdin.on("end", shutdown);
  process.stdin.on("close", shutdown);

  const server = new Gateway(manager, store).createServer({ mode: opts.mode, group: null, client: "stdio" });
  await server.connect(new StdioServerTransport());
}

export async function start(opts: StartOptions) {
  const store = new Store(opts.dbPath);
  const publicUrl = (opts.publicUrl ?? `http://${opts.host === "0.0.0.0" ? "localhost" : opts.host}:${opts.port}`).replace(/\/$/, "");
  const manager = new UpstreamManager(store, `${publicUrl}/oauth/callback`);

  loadConfig(store, opts.configPath);

  const webDir = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "dist");
  const app = createApp({
    store,
    manager,
    adminToken: opts.adminToken,
    defaultMode: opts.defaultMode,
    allowedHosts: [opts.host, ...(opts.allowedHosts ?? [])],
    publicUrl,
    serveStatic: existsSync(webDir)
      ? (a) => {
          a.use("/*", serveStatic({ root: webDir }));
          a.get("*", (c) => c.html(readFileSync(join(webDir, "index.html"), "utf8")));
        }
      : undefined,
  });

  const server = serve({ fetch: app.fetch, port: opts.port, hostname: opts.host });
  const base = `http://${opts.host === "0.0.0.0" ? "localhost" : opts.host}:${opts.port}`;
  console.log(`\n  ◉ mcp-orbit listening on ${base}`);
  console.log(`    ${"dashboard".padEnd(15)} ${base}/`);
  console.log(`    ${`mcp (${opts.defaultMode})`.padEnd(15)} ${base}/mcp`);
  console.log(`    ${`mcp (${opts.defaultMode === "full" ? "discover" : "full"})`.padEnd(15)} ${base}/mcp/${opts.defaultMode === "full" ? "discover" : "full"}`);
  if (!opts.adminToken) console.log("    auth        off (set ORBIT_ADMIN_TOKEN to require tokens)");
  console.log("");

  // Connect upstreams in the background so the dashboard is up immediately.
  for (const rec of store.listServers()) {
    manager.add(rec).then((u) => {
      const mark = u.status === "online" ? "✓" : "✗";
      console.log(`  ${mark} ${rec.name} (${rec.transport}) ${u.status === "online" ? `${u.tools.length} tools` : u.error}`);
    });
  }

  const prune = setInterval(() => {
    store.pruneCalls();
    store.pruneExpiredTokens();
  }, 10 * 60_000);
  const shutdown = async () => {
    clearInterval(prune);
    server.close();
    await manager.closeAll();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
