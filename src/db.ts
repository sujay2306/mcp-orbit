import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { securePrivateFile } from "./security.js";

export type Transport = "http" | "sse" | "stdio";

export interface ServerRecord {
  name: string;
  transport: Transport;
  description: string;
  url: string | null;
  headers: Record<string, string>;
  command: string | null;
  args: string[];
  env: Record<string, string>;
  cwd: string | null;
  createdAt: string;
}

export interface GroupRecord {
  name: string;
  description: string;
  tools: string[];
  servers: string[];
  createdAt: string;
}

export interface TokenRecord {
  id: string;
  name: string;
  group: string | null;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** ISO time after which the token stops working; null = never expires. */
  expiresAt: string | null;
  expired: boolean;
}

export interface CallRecord {
  id: number;
  ts: string;
  kind: string;
  target: string;
  server: string;
  durationMs: number;
  ok: boolean;
  error: string | null;
  client: string | null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS servers (
  name TEXT PRIMARY KEY,
  transport TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  url TEXT,
  headers TEXT NOT NULL DEFAULT '{}',
  command TEXT,
  args TEXT NOT NULL DEFAULT '[]',
  env TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS disabled_tools (
  name TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS groups (
  name TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  tools TEXT NOT NULL DEFAULT '[]',
  servers TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,
  grp TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE TABLE IF NOT EXISTS calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  server TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  error TEXT,
  client TEXT
);
CREATE INDEX IF NOT EXISTS calls_ts ON calls(ts);
CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth (
  server TEXT PRIMARY KEY,
  client_info TEXT,
  tokens TEXT,
  verifier TEXT,
  state TEXT,
  auth_url TEXT
);
`;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const now = () => new Date().toISOString();

const isExpired = (at: string | null | undefined) => !!at && Date.parse(at) <= Date.now();

/** `client` of calls made from the dashboard or the CLI rather than by an AI app. */
export const PLAYGROUND = "playground";

/** Default number of calls kept in the activity log when pruning. */
export const DEFAULT_LOG_KEEP = 10_000;

export class Store {
  private db: DatabaseSync;
  private catalogListeners = new Set<(group?: string) => void>();

  /** A group edit affects just that scope. Tool changes affect all scopes. */
  onCatalogChange(listener: (group?: string) => void) {
    this.catalogListeners.add(listener);
    return () => this.catalogListeners.delete(listener);
  }

  private catalogChanged(group?: string) {
    for (const listener of this.catalogListeners) listener(group);
  }
  /** Called after each call is logged. `appCalls` is the new total when an AI app's tool call succeeded, else null. */
  onCall?: (call: Omit<CallRecord, "id" | "ts">, appCalls: number | null) => void;

  constructor(path: string) {
    securePrivateFile(path);
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec(SCHEMA);
    const cols = (this.db.prepare("PRAGMA table_info(servers)").all() as any[]).map((c) => c.name);
    if (!cols.includes("cwd")) this.db.exec("ALTER TABLE servers ADD COLUMN cwd TEXT");
    const tcols = (this.db.prepare("PRAGMA table_info(tokens)").all() as any[]).map((c) => c.name);
    if (!tcols.includes("expires_at")) this.db.exec("ALTER TABLE tokens ADD COLUMN expires_at TEXT");
    // Kept apart from the call log, which is pruned. Existing databases start from the calls they still have.
    this.db
      .prepare("INSERT OR IGNORE INTO counters (name, n) SELECT 'app_calls', COUNT(*) FROM calls WHERE kind = 'tool' AND ok = 1 AND client IS NOT ?")
      .run(PLAYGROUND);
  }

  // ---- servers ----
  listServers(): ServerRecord[] {
    return (this.db.prepare("SELECT * FROM servers ORDER BY name").all() as any[]).map(rowToServer);
  }

  getServer(name: string): ServerRecord | undefined {
    const row = this.db.prepare("SELECT * FROM servers WHERE name = ?").get(name);
    return row ? rowToServer(row) : undefined;
  }

  upsertServer(s: Omit<ServerRecord, "createdAt">): ServerRecord {
    this.db
      .prepare(
        `INSERT INTO servers (name, transport, description, url, headers, command, args, env, cwd, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(name) DO UPDATE SET transport=excluded.transport, description=excluded.description,
           url=excluded.url, headers=excluded.headers, command=excluded.command, args=excluded.args, env=excluded.env,
           cwd=excluded.cwd`,
      )
      .run(
        s.name,
        s.transport,
        s.description,
        s.url,
        JSON.stringify(s.headers),
        s.command,
        JSON.stringify(s.args),
        JSON.stringify(s.env),
        s.cwd,
        now(),
      );
    return this.getServer(s.name)!;
  }

  deleteServer(name: string): boolean {
    const r = this.db.prepare("DELETE FROM servers WHERE name = ?").run(name);
    if (!r.changes) return false;
    const disabled = this.db.prepare("DELETE FROM disabled_tools WHERE instr(name, ?) = 1").run(`${name}__`);
    if (disabled.changes) this.catalogChanged();
    this.db.prepare("DELETE FROM oauth WHERE server = ?").run(name);
    return true;
  }

  // ---- upstream OAuth state ----
  oauthGet(server: string): { clientInfo: any; tokens: any; verifier: string | null; state: string | null; authUrl: string | null } {
    const r = this.db.prepare("SELECT * FROM oauth WHERE server = ?").get(server) as any;
    return {
      clientInfo: r?.client_info ? JSON.parse(r.client_info) : undefined,
      tokens: r?.tokens ? JSON.parse(r.tokens) : undefined,
      verifier: r?.verifier ?? null,
      state: r?.state ?? null,
      authUrl: r?.auth_url ?? null,
    };
  }

  oauthSet(server: string, field: "client_info" | "tokens" | "verifier" | "state" | "auth_url", value: unknown) {
    const v = value === undefined || value === null ? null : typeof value === "string" ? value : JSON.stringify(value);
    this.db.prepare("INSERT OR IGNORE INTO oauth (server) VALUES (?)").run(server);
    this.db.prepare(`UPDATE oauth SET ${field} = ? WHERE server = ?`).run(v, server);
  }

  oauthServerForState(state: string): string | undefined {
    return (this.db.prepare("SELECT server FROM oauth WHERE state = ?").get(state) as any)?.server;
  }

  // ---- tool toggles ----
  disabledTools(): Set<string> {
    return new Set((this.db.prepare("SELECT name FROM disabled_tools").all() as any[]).map((r) => r.name));
  }

  setToolEnabled(name: string, enabled: boolean) {
    const sql = enabled ? "DELETE FROM disabled_tools WHERE name = ?" : "INSERT OR IGNORE INTO disabled_tools (name) VALUES (?)";
    if (this.db.prepare(sql).run(name).changes) this.catalogChanged();
  }

  // ---- groups ----
  listGroups(): GroupRecord[] {
    return (this.db.prepare("SELECT * FROM groups ORDER BY name").all() as any[]).map(rowToGroup);
  }

  getGroup(name: string): GroupRecord | undefined {
    const row = this.db.prepare("SELECT * FROM groups WHERE name = ?").get(name);
    return row ? rowToGroup(row) : undefined;
  }

  upsertGroup(g: Omit<GroupRecord, "createdAt">): GroupRecord {
    this.db
      .prepare(
        `INSERT INTO groups (name, description, tools, servers, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(name) DO UPDATE SET description=excluded.description, tools=excluded.tools, servers=excluded.servers`,
      )
      .run(g.name, g.description, JSON.stringify(g.tools), JSON.stringify(g.servers), now());
    this.catalogChanged(g.name);
    return this.getGroup(g.name)!;
  }

  deleteGroup(name: string): boolean {
    const deleted = this.db.prepare("DELETE FROM groups WHERE name = ?").run(name).changes > 0;
    if (deleted) this.catalogChanged(name);
    return deleted;
  }

  // ---- tokens ----
  listTokens(): TokenRecord[] {
    return (this.db.prepare("SELECT * FROM tokens ORDER BY created_at DESC").all() as any[]).map((r) => ({
      id: r.id,
      name: r.name,
      group: r.grp ?? null,
      prefix: r.prefix,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at ?? null,
      expiresAt: r.expires_at ?? null,
      expired: isExpired(r.expires_at),
    }));
  }

  createToken(name: string, group: string | null, ttlSeconds: number | null = null): { token: string; record: TokenRecord } {
    const token = `orb_${randomBytes(24).toString("base64url")}`;
    const id = randomUUID();
    const expiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000).toISOString() : null;
    this.db
      .prepare("INSERT INTO tokens (id, name, hash, prefix, grp, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, name, hash(token), token.slice(0, 10), group, now(), expiresAt);
    return { token, record: this.listTokens().find((t) => t.id === id)! };
  }

  deleteToken(id: string): boolean {
    return this.db.prepare("DELETE FROM tokens WHERE id = ?").run(id).changes > 0;
  }

  /** The token's record, or undefined if unknown. Expired tokens come back with expired: true and are not touched. */
  resolveToken(token: string): TokenRecord | undefined {
    const row = this.db.prepare("SELECT * FROM tokens WHERE hash = ?").get(hash(token)) as any;
    if (!row) return undefined;
    const base = { id: row.id, name: row.name, group: row.grp ?? null, prefix: row.prefix, createdAt: row.created_at, expiresAt: row.expires_at ?? null };
    if (isExpired(row.expires_at)) return { ...base, lastUsedAt: row.last_used_at ?? null, expired: true };
    const at = now();
    this.db.prepare("UPDATE tokens SET last_used_at = ? WHERE id = ?").run(at, row.id);
    return { ...base, lastUsedAt: at, expired: false };
  }

  /** Delete tokens that expired more than `graceMs` ago (they stay listed as expired until then). */
  pruneExpiredTokens(graceMs = 24 * 3600_000): number {
    const cutoff = new Date(Date.now() - graceMs).toISOString();
    return Number(this.db.prepare("DELETE FROM tokens WHERE expires_at IS NOT NULL AND expires_at < ?").run(cutoff).changes);
  }

  // ---- call log ----
  logCall(c: Omit<CallRecord, "id" | "ts">) {
    this.db
      .prepare("INSERT INTO calls (ts, kind, target, server, duration_ms, ok, error, client) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(now(), c.kind, c.target, c.server, Math.round(c.durationMs), c.ok ? 1 : 0, c.error, c.client);
    let appCalls: number | null = null;
    if (c.kind === "tool" && c.ok && c.client !== PLAYGROUND) {
      this.db.prepare("UPDATE counters SET n = n + 1 WHERE name = 'app_calls'").run();
      appCalls = this.appCalls();
    }
    this.onCall?.(c, appCalls);
  }

  private clientSeen?: boolean;

  /** Remembers that an AI app has connected at least once. Writes only the first time. */
  markClientSeen() {
    if (this.hasSeenClient()) return;
    this.db.prepare("INSERT OR IGNORE INTO counters (name, n) VALUES ('client_seen', 1)").run();
    this.clientSeen = true;
  }

  hasSeenClient(): boolean {
    return (this.clientSeen ??= !!this.db.prepare("SELECT 1 FROM counters WHERE name = 'client_seen'").get());
  }

  /** Successful tool calls made by AI apps since the database was created. */
  appCalls(): number {
    return (this.db.prepare("SELECT n FROM counters WHERE name = 'app_calls'").get() as any).n;
  }

  recentCalls(limit = 50): CallRecord[] {
    return (this.db.prepare("SELECT * FROM calls ORDER BY id DESC LIMIT ?").all(limit) as any[]).map((r) => ({
      id: r.id,
      ts: r.ts,
      kind: r.kind,
      target: r.target,
      server: r.server,
      durationMs: r.duration_ms,
      ok: !!r.ok,
      error: r.error,
      client: r.client,
    }));
  }

  callStats(sinceIso: string) {
    const totals = this.db
      .prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS errors, AVG(duration_ms) AS avg FROM calls WHERE ts >= ?")
      .get(sinceIso) as any;
    const series = this.db
      .prepare(
        `SELECT substr(ts, 1, 13) AS bucket, COUNT(*) AS n, SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS errors
         FROM calls WHERE ts >= ? GROUP BY bucket ORDER BY bucket`,
      )
      .all(sinceIso) as any[];
    const top = this.db
      .prepare("SELECT target, COUNT(*) AS n, AVG(duration_ms) AS avg FROM calls WHERE ts >= ? GROUP BY target ORDER BY n DESC LIMIT 6")
      .all(sinceIso) as any[];
    return {
      total: totals.n ?? 0,
      errors: totals.errors ?? 0,
      avgMs: Math.round(totals.avg ?? 0),
      series: series.map((s) => ({ hour: s.bucket, calls: s.n, errors: s.errors })),
      top: top.map((t) => ({ target: t.target, calls: t.n, avgMs: Math.round(t.avg) })),
    };
  }

  pruneCalls(keep = DEFAULT_LOG_KEEP) {
    this.db.prepare("DELETE FROM calls WHERE id <= (SELECT MAX(id) FROM calls) - ?").run(keep);
  }
}

function rowToServer(r: any): ServerRecord {
  return {
    name: r.name,
    transport: r.transport,
    description: r.description,
    url: r.url ?? null,
    headers: JSON.parse(r.headers),
    command: r.command ?? null,
    args: JSON.parse(r.args),
    env: JSON.parse(r.env),
    cwd: r.cwd ?? null,
    createdAt: r.created_at,
  };
}

function rowToGroup(r: any): GroupRecord {
  return {
    name: r.name,
    description: r.description,
    tools: JSON.parse(r.tools),
    servers: JSON.parse(r.servers),
    createdAt: r.created_at,
  };
}
