import { existsSync, readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import type { ServerRecord, Transport } from "./db.js";

/**
 * Finds MCP servers already configured in the MCP clients on this machine (Claude Code, Claude Desktop,
 * Cursor, VS Code, Cline, Roo Code, Windsurf, Gemini CLI, Codex, Zed) so they can be moved behind the gateway in one step.
 */

export interface Found {
  id: string;
  client: string;
  scope: string;
  file: string;
  name: string;
  record: Omit<ServerRecord, "createdAt">;
}

const home = () => homedir();
const appData = () =>
  platform() === "darwin"
    ? join(home(), "Library", "Application Support")
    : platform() === "win32"
      ? (process.env.APPDATA ?? join(home(), "AppData", "Roaming"))
      : (process.env.XDG_CONFIG_HOME ?? join(home(), ".config"));

function readJson(file: string): any {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(stripJsonc(readFileSync(file, "utf8")));
  } catch {
    return undefined;
  }
}

/** Removes // and /* *\/ comments and trailing commas (VS Code settings are JSONC). */
function stripJsonc(text: string) {
  let out = "";
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      out += c;
      if (c === "\\") out += text[++i] ?? "";
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2);
      if (i < 0) break;
      i++;
    } else out += c;
  }
  // Drop trailing commas, but only outside strings: a value like "{a,}" or "x,]"
  // is data, not punctuation, and a regex over the whole text would corrupt it.
  let cleaned = "";
  inStr = false;
  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    if (inStr) {
      cleaned += c;
      if (c === "\\") cleaned += out[++i] ?? "";
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      cleaned += c;
    } else if (c === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] !== "}" && out[j] !== "]") cleaned += c;
    } else cleaned += c;
  }
  return cleaned;
}

/** Minimal TOML reader for Codex's `[mcp_servers.<name>]` tables. */
function readCodexToml(file: string): Record<string, any> | undefined {
  if (!existsSync(file)) return undefined;
  const servers: Record<string, any> = {};
  let cur: Record<string, any> | null = null;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const sec = line.match(/^\[mcp_servers\.("?)([^"\].]+)\1(\.env|\.headers|\.http_headers)?\]$/);
    if (sec) {
      const s = (servers[sec[2]] ??= {});
      cur = sec[3] ? (s[sec[3] === ".env" ? "env" : "headers"] ??= {}) : s;
      continue;
    }
    if (line.startsWith("[")) {
      cur = null;
      continue;
    }
    const kv = line.match(/^("?)([A-Za-z0-9_-]+)\1\s*=\s*(.+)$/);
    if (kv && cur) cur[kv[2]] = tomlValue(kv[3]);
  }
  return servers;
}

/** Cuts a trailing `# comment`, leaving `#` inside quoted strings (env values, args) intact. */
function stripTomlComment(v: string): string {
  let quote: string | null = null;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (quote === '"') {
      if (c === "\\") i++;
      else if (c === '"') quote = null;
    } else if (quote === "'") {
      if (c === "'") quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "#") return v.slice(0, i);
  }
  return v;
}

function tomlValue(v: string): unknown {
  v = stripTomlComment(v).trim();
  if (v.startsWith("{")) {
    const obj: Record<string, unknown> = {};
    for (const m of v.slice(1, -1).matchAll(/("?)([A-Za-z0-9_-]+)\1\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')/g)) obj[m[2]] = tomlValue(m[3]);
    return obj;
  }
  if (v.startsWith("'")) return v.slice(1, -1);
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

export const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "server";

/** Expands ${VAR} and ${VAR:-default} the way Claude Code does in .mcp.json. */
export function expand(v: string): string {
  return v.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_, k, d) => process.env[k] ?? d ?? "");
}
export const expandMap = (m: Record<string, unknown> = {}) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [k, expand(String(v))]));

function toRecord(
  name: string,
  c: any,
  cwd: string | null,
  defaultRemoteTransport: "http" | "sse" = "http",
): Omit<ServerRecord, "createdAt"> | null {
  if (!c || typeof c !== "object" || c.disabled === true || c.enabled === false) return null;
  const url = c.url ?? c.serverUrl ?? c.httpUrl;
  const cmdObj = c.command && typeof c.command === "object" ? c.command : null;
  const command = cmdObj ? cmdObj.path : c.command;
  if (!url && !command) return null;
  const rawType = c.type ?? c.transport ?? c.transportType;
  const transport: Transport = command ? "stdio" : rawType === "sse" ? "sse" : rawType ? "http" : defaultRemoteTransport;
  const headers = expandMap(c.headers ?? c.http_headers);
  if (c.bearer_token_env_var && process.env[c.bearer_token_env_var]) headers.Authorization = `Bearer ${process.env[c.bearer_token_env_var]}`;
  const args = cmdObj ? cmdObj.args : c.args;
  const env = cmdObj ? cmdObj.env : c.env;
  return {
    name: slug(name),
    transport,
    description: "",
    url: command ? null : expand(String(url)),
    headers: command ? {} : headers,
    command: command ? expand(String(command)) : null,
    // A malformed args value in one client's config must not abort discovery of the rest.
    args: command && Array.isArray(args) ? args.map((a: unknown) => expand(String(a))) : [],
    env: command ? expandMap(env) : {},
    cwd: command ? (c.cwd ? expand(String(c.cwd)) : cwd) : null,
  };
}

export function discoverLocal(): Found[] {
  const H = home();
  const found: Found[] = [];
  const add = (
    client: string,
    scope: string,
    file: string,
    map: Record<string, any> | undefined,
    cwd: string | null = null,
    defaultRemoteTransport: "http" | "sse" = "http",
  ) => {
    for (const [name, cfg] of Object.entries(map ?? {})) {
      const record = toRecord(name, cfg, cwd, defaultRemoteTransport);
      if (record) found.push({ id: `${client}|${scope}|${name}`, client, scope, file, name, record });
    }
  };

  // Claude Code: user scope, per-project (local) scope, and each known project's .mcp.json
  const ccFile = join(H, ".claude.json");
  const cc = readJson(ccFile);
  if (cc) {
    add("Claude Code", "user", ccFile, cc.mcpServers);
    for (const [proj, p] of Object.entries<any>(cc.projects ?? {})) {
      add("Claude Code", proj, ccFile, p?.mcpServers, proj);
      const mcpJson = join(proj, ".mcp.json");
      add("Claude Code", `${proj} (.mcp.json)`, mcpJson, readJson(mcpJson)?.mcpServers, proj);
    }
  }

  const desktop = join(appData(), "Claude", "claude_desktop_config.json");
  add("Claude Desktop", "user", desktop, readJson(desktop)?.mcpServers);

  const cursor = join(H, ".cursor", "mcp.json");
  add("Cursor", "user", cursor, readJson(cursor)?.mcpServers);

  for (const variant of ["Code", "Code - Insiders"]) {
    const dir = join(appData(), variant, "User");
    add("VS Code", variant, join(dir, "mcp.json"), readJson(join(dir, "mcp.json"))?.servers);
    add("VS Code", `${variant} settings`, join(dir, "settings.json"), readJson(join(dir, "settings.json"))?.mcp?.servers);
    const cline = join(dir, "globalStorage", "saoudrizwan.claude-dev", "settings", "cline_mcp_settings.json");
    add("Cline", variant, cline, readJson(cline)?.mcpServers, null, "sse");
    const roo = join(dir, "globalStorage", "rooveterinaryinc.roo-cline", "settings", "mcp_settings.json");
    add("Roo Code", variant, roo, readJson(roo)?.mcpServers, null, "sse");
  }

  const windsurf = join(H, ".codeium", "windsurf", "mcp_config.json");
  add("Windsurf", "user", windsurf, readJson(windsurf)?.mcpServers);

  const gemini = join(H, ".gemini", "settings.json");
  add("Gemini CLI", "user", gemini, readJson(gemini)?.mcpServers);

  const codex = join(H, ".codex", "config.toml");
  add("Codex", "user", codex, readCodexToml(codex));

  const zed =
    platform() === "win32"
      ? join(appData(), "Zed", "settings.json")
      : join(process.env.XDG_CONFIG_HOME ?? join(H, ".config"), "zed", "settings.json");
  add("Zed", "user", zed, readJson(zed)?.context_servers);

  return found;
}

/** Names of the claude.ai connectors Claude Code has seen, such as "claude.ai Linear". Names only: no URLs or tokens. */
export function discoverClaudeConnectors(): string[] {
  const names = readJson(join(home(), ".claude.json"))?.claudeAiMcpEverConnected;
  if (!Array.isArray(names)) return [];
  return [...new Set(names.filter((n): n is string => typeof n === "string" && n.trim() !== ""))];
}

/** Same server, regardless of name: same URL, or same command line. */
export function sameTarget(a: Omit<ServerRecord, "createdAt">, b: Omit<ServerRecord, "createdAt">) {
  if (a.transport === "stdio" || b.transport === "stdio") {
    return a.command === b.command && JSON.stringify(a.args) === JSON.stringify(b.args);
  }
  return a.url === b.url;
}
