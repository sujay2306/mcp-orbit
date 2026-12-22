import { chmodSync, closeSync, existsSync, openSync } from "node:fs";
import { isIP } from "node:net";
import type { Context, Next } from "hono";

export function escapeHtml(s: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return s.replace(/[&<>"']/g, (c) => map[c]);
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/**
 * Guards a gateway that runs without an admin token against web pages open in the user's browser.
 *
 * - Host must be a loopback name, an IP address or a configured name. DNS rebinding needs an
 *   attacker-controlled *name* that resolves to this machine, so IP addresses are safe.
 * - Origin, when a browser sends one, must be the gateway itself.
 *
 * With an admin token set, requests need a bearer token that other sites cannot send, so this is not used.
 */
export function browserGuard(allowedHosts: string[], publicUrl?: string | null) {
  const pub = publicUrl ? parse(publicUrl) : null;
  const names = new Set(allowedHosts.map((h) => h.trim().toLowerCase()).filter(Boolean));
  if (pub) names.add(pub.hostname);

  const hostAllowed = (hostname: string) =>
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    isIP(hostname.replace(/^\[|\]$/g, "")) !== 0 ||
    names.has(hostname);

  return async (c: Context, next: Next) => {
    const host = parse(`http://${c.req.header("host") ?? ""}`);
    if (!host || !hostAllowed(host.hostname)) {
      return c.json({ error: "host not allowed: set ORBIT_ALLOWED_HOSTS or ORBIT_ADMIN_TOKEN on the gateway" }, 403);
    }
    const origin = c.req.header("origin");
    if (origin !== undefined) {
      const o = parse(origin);
      if (!o || (o.host !== host.host && o.origin !== pub?.origin)) {
        return c.json({ error: "cross-origin request not allowed" }, 403);
      }
    }
    await next();
  };
}

/** Rejects request bodies that are not declared as JSON: browsers send other types cross-site without a preflight. */
export async function requireJson(c: Context, next: Next) {
  const hasBody = c.req.header("transfer-encoding") !== undefined || Number(c.req.header("content-length") ?? 0) > 0;
  const type = c.req.header("content-type")?.split(";")[0].trim().toLowerCase();
  if (hasBody && type !== "application/json") return c.json({ error: "content-type must be application/json" }, 415);
  await next();
}

/** Makes the database (which holds upstream secrets) accessible to its owner only, including existing files. */
export function securePrivateFile(path: string) {
  if (path === ":memory:" || path === "") return;
  closeSync(openSync(path, "a", 0o600));
  // SQLite gives new -wal and -shm files the mode of the main file.
  for (const f of [path, `${path}-wal`, `${path}-shm`]) {
    if (!existsSync(f)) continue;
    try {
      chmodSync(f, 0o600);
    } catch (e) {
      console.warn(`warning: could not restrict permissions of ${f}: ${(e as Error).message}`);
    }
  }
}
