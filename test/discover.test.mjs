// Local client discovery tests. Run `npm run build` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { platform, tmpdir } from "node:os";
import { join } from "node:path";
import { discoverLocal } from "../dist/discover.js";

function withFakeEnv(overrides, fn) {
  const prev = {};
  for (const [k, v] of Object.entries(overrides)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("discovers MCP servers from Zed settings.json with JSONC comments", () => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-zed-"));
  try {
    const home = join(dir, "home");
    const appData = join(dir, "appdata");
    const zedDir = platform() === "win32" ? join(appData, "Zed") : join(home, ".config", "zed");
    mkdirSync(zedDir, { recursive: true });
    writeFileSync(
      join(zedDir, "settings.json"),
      `{
  // Zed editor settings with comments and trailing commas
  "theme": "One Dark",
  "context_servers": {
    /* Flat stdio server format */
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
      "env": { "ROOT_DIR": "\${ORBIT_ZED_DIR:-/tmp}" },
    },
    // Nested command object format used by older Zed configs
    "github": {
      "command": {
        "path": "npx",
        "args": ["-y", "@modelcontextprotocol/server-github"],
        "env": { "GITHUB_TOKEN": "\${ORBIT_ZED_TOKEN}" },
      },
    },
    // Remote HTTP server (URL contains // which must not be stripped as a comment)
    "linear": {
      "url": "https://mcp.linear.app/mcp",
      "headers": { "Authorization": "Bearer secret" },
    },
    "disabled-server": {
      "enabled": false,
      "command": "npx",
      "args": ["disabled"],
    },
    "extension-only": {
      "settings": { "api_key": "abc" },
    },
  },
}
`,
    );

    const found = withFakeEnv(
      {
        HOME: home,
        USERPROFILE: home,
        APPDATA: appData,
        XDG_CONFIG_HOME: undefined,
        ORBIT_ZED_DIR: "/data",
        ORBIT_ZED_TOKEN: "ghp_test",
      },
      () => discoverLocal().filter((f) => f.client === "Zed"),
    );

    assert.equal(found.length, 3);
    const byName = Object.fromEntries(found.map((f) => [f.name, f]));

    assert.equal(byName.filesystem.client, "Zed");
    assert.equal(byName.filesystem.scope, "user");
    assert.equal(byName.filesystem.record.transport, "stdio");
    assert.equal(byName.filesystem.record.command, "npx");
    assert.deepEqual(byName.filesystem.record.args, ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"]);
    assert.deepEqual(byName.filesystem.record.env, { ROOT_DIR: "/data" });

    assert.equal(byName.github.record.transport, "stdio");
    assert.equal(byName.github.record.command, "npx");
    assert.deepEqual(byName.github.record.args, ["-y", "@modelcontextprotocol/server-github"]);
    assert.deepEqual(byName.github.record.env, { GITHUB_TOKEN: "ghp_test" });

    assert.equal(byName.linear.record.transport, "http");
    assert.equal(byName.linear.record.url, "https://mcp.linear.app/mcp");
    assert.deepEqual(byName.linear.record.headers, { Authorization: "Bearer secret" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
