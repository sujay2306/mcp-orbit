import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const demoServer = join(root, "examples", "demo-server.mjs");

/** Starts the built gateway on its own port with an empty database and a made-up home folder. */
export async function startGateway({ adminToken, home: fillHome } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "orbit-ui-"));
  const home = join(dir, "home");
  mkdirSync(home, { recursive: true });
  fillHome?.(home);
  const port = 20000 + Math.floor(Math.random() * 2000);
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.ORBIT_ADMIN_TOKEN;
  if (adminToken) env.ORBIT_ADMIN_TOKEN = adminToken;
  const proc = spawn(process.execPath, [join(root, "dist/cli.js"), "start", "--port", String(port), "--db", join(dir, "t.db")], { env, stdio: "ignore" });
  const headers = adminToken ? { authorization: `Bearer ${adminToken}` } : {};
  for (let i = 0; ; i++) {
    if ((await fetch(base + "/api/health", { headers }).catch(() => null))?.ok) break;
    if (i > 100) throw new Error("the gateway did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    base,
    home,
    api: async (method, path, body) => {
      const r = await fetch(base + "/api" + path, { method, headers: { ...headers, "content-type": "application/json" }, body: body && JSON.stringify(body) });
      return r.status === 204 ? null : r.json();
    },
    stop: async () => {
      proc.kill();
      await new Promise((r) => (proc.exitCode !== null ? r() : proc.once("exit", r)));
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    },
  };
}

/** Fails the test if the page logs an error or throws. Returns the list so a test can allow one it expects. */
export function watchForErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console error: ${m.text()}`));
  return errors;
}

export { writeFileSync, mkdirSync, join };
