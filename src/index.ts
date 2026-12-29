import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { DEFAULT_LOG_KEEP, Store } from "./db.js";
import { UpstreamManager } from "./upstream.js";
import { createApp, parseClientConfig } from "./app.js";
import { Gateway, VERSION, type Mode } from "./gateway.js";
import { welcome } from "./confetti.js";
import { bold, comet, dim, green, plain, purple, red, yellow } from "./style.js";

export interface StartOptions {
  port: number;
  host: string;
  dbPath: string;
  configPath: string | null;
  adminToken: string | null;
  defaultMode: Mode;
  publicUrl?: string | null;
  allowedHosts?: string[];
  logKeep?: number;
  /** Serve the built-in toy server from an in-memory database. */
  demo?: boolean;
}

export function parseLogKeep(raw: string | undefined, source = "--log-keep"): number {
  if (raw === undefined) return DEFAULT_LOG_KEEP;
  if (!/^\d+$/.test(raw)) throw new Error(`${source} must be a positive whole number, got "${raw}"`);
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(`${source} must be a positive whole number, got "${raw}"`);
  return n;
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

/** Successful tool calls from AI apps worth a cheer. The dashboard has the same list. */
const MILESTONES: Record<number, string> = {
  1: "First tool call from your AI app!",
  100: "100 tool calls!",
  1000: "1,000 tool calls!",
};

/** Whether the gateway answering at `base` is mcp-orbit. */
async function isOrbit(base: string): Promise<boolean> {
  try {
    const page = await fetch(base, { signal: AbortSignal.timeout(2000) });
    return /<title>[^<]*mcp-orbit/i.test(await page.text());
  } catch {
    return false;
  }
}

export async function start(opts: StartOptions) {
  const logKeep = opts.logKeep ?? DEFAULT_LOG_KEEP;
  if (!Number.isSafeInteger(logKeep) || logKeep < 1) {
    throw new Error(`logKeep must be a positive whole number, got ${logKeep}`);
  }
  const store = new Store(opts.dbPath);
  const publicUrl = (opts.publicUrl ?? `http://${opts.host === "0.0.0.0" ? "localhost" : opts.host}:${opts.port}`).replace(/\/$/, "");
  const manager = new UpstreamManager(store, `${publicUrl}/oauth/callback`);

  loadConfig(store, opts.configPath);
  if (opts.demo) {
    const script = fileURLToPath(new URL("./demo-server.js", import.meta.url));
    store.upsertServer({ name: "toys", transport: "stdio", description: "Demo tools", url: null, headers: {}, command: process.execPath, args: [script], env: {}, cwd: null });
  }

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
          // Built assets have a hash in their name. Everything else is checked on each load, so an update shows up at once.
          a.use("/*", async (c, next) => {
            await next();
            const asset = c.req.path.startsWith("/assets/") && !c.res.headers.get("content-type")?.includes("text/html");
            c.header("cache-control", asset ? "public, max-age=31536000, immutable" : "no-cache");
          });
          a.use("/*", serveStatic({ root: webDir }));
          a.get("*", (c) => c.html(readFileSync(join(webDir, "index.html"), "utf8")));
        }
      : undefined,
  });

  const base = `http://${opts.host === "0.0.0.0" ? "localhost" : opts.host}:${opts.port}`;
  const server = serve({ fetch: app.fetch, port: opts.port, hostname: opts.host });
  server.on("error", async (e: NodeJS.ErrnoException) => {
    if (e.code === "EADDRINUSE" && (await isOrbit(base))) {
      console.log(`\n  ${comet()} ${bold("mcp-orbit is already running")} at ${base}\n`);
      console.log(`    ${dim("Nothing to do: open that link for the dashboard.")}`);
      console.log(`    ${dim("Want a second one?")} ${purple(`mcp-orbit start --port ${opts.port + 1} --db other.db`)}\n`);
      process.exit(1);
    }
    console.error(
      e.code === "EADDRINUSE"
        ? `error: port ${opts.port} is already in use. Pick another with --port ${opts.port + 1}`
        : `error: ${e.message}`,
    );
    process.exit(1);
  });
  await new Promise<void>((resolve) => (server.listening ? resolve() : server.once("listening", resolve)));

  await welcome();
  const row = (label: string, value: string) => console.log(`    ${dim(label.padEnd(15))} ${value}`);
  const other = opts.defaultMode === "full" ? "discover" : "full";
  console.log(`\n  ${comet()} ${bold("mcp-orbit")} ${dim(VERSION)} listening on ${base}\n`);
  row("dashboard", `${base}/`);
  row(`mcp (${opts.defaultMode})`, `${base}/mcp`);
  row(`mcp (${other})`, `${base}/mcp/${other}`);
  if (!opts.adminToken && !opts.demo) row("auth", `${yellow("off")} (set ORBIT_ADMIN_TOKEN to require tokens)`);

  const connect = `claude mcp add -s user --transport http orbit${opts.demo ? "-demo" : ""} ${base}/mcp/discover`;
  if (opts.demo) {
    console.log(`\n  ${bold("Try it")}\n    1. In a second terminal, connect Claude Code (or any MCP client):\n       ${purple(connect)}`);
    console.log(`    2. Start a new ${purple("claude")} session and ask:\n       ${purple('"Use orbit-demo to roll 3 dice, then ask the magic 8-ball if I should deploy today"')}`);
    console.log(`    3. Watch the calls land here and on the dashboard\n\n  ${dim("Nothing is saved. Press Ctrl+C to stop, then: claude mcp remove orbit-demo -s user")}`);
  } else if (store.listServers().length === 0) {
    console.log(`\n  ${bold("Next")}\n    ${purple("mcp-orbit discover --import all")}   bring in the servers from your apps`);
    console.log(`    ${purple(connect)}`);
  }
  console.log("");

  // A live feed for people watching the terminal. Piped output (Docker, systemd) stays as it was.
  if (process.stdout.isTTY) {
    store.onCall = (c, appCalls) => {
      console.log(
        `  ${dim(new Date().toTimeString().slice(0, 8))} ${c.ok ? green("✓") : red("✗")} ${plain(c.target)} ${dim(`${Math.round(c.durationMs)}ms ${plain(c.client ?? "")}`)}`,
      );
      const milestone = appCalls === null ? undefined : MILESTONES[appCalls];
      if (milestone) console.log(`\n  ${purple("✦ • ◆")} ${bold(milestone)} ${purple("◆ • ✦")}\n`);
    };
  }

  // One line per server, and a new one whenever its state changes later: a sign-in from the dashboard, a server
  // that came back or dropped, one added while running. Without this the terminal keeps saying "Sign-in required".
  const shown = new Map<string, string>();
  const report = () => {
    const names = new Set<string>();
    for (const rec of store.listServers()) {
      names.add(rec.name);
      const u = manager.get(rec.name);
      if (!u || u.status === "connecting") continue;
      const online = u.status === "online";
      const text = online ? `${u.tools.length} tools` : (u.error ?? u.status);
      if (shown.get(rec.name) === `${u.status} ${text}`) continue;
      shown.set(rec.name, `${u.status} ${text}`);
      console.log(`  ${online ? green("✓") : red("✗")} ${rec.name} (${rec.transport}) ${text}`);
    }
    for (const name of shown.keys()) if (!names.has(name)) shown.delete(name);
  };
  const stopReporting = manager.onChange(report);

  // Connect upstreams in the background so the dashboard is up immediately.
  for (const rec of store.listServers()) manager.add(rec).then(report);

  const prune = setInterval(() => {
    store.pruneCalls(logKeep);
    store.pruneExpiredTokens();
  }, 10 * 60_000);
  const shutdown = async () => {
    clearInterval(prune);
    stopReporting(); // closing every server is not news
    server.close();
    await manager.closeAll();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
