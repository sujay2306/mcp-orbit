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
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("discovers MCP servers from Cline and Roo Code VS Code globalStorage settings", () => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-cline-roo-"));
  try {
    const home = join(dir, "home");
    const appData = join(dir, "appdata");
    const baseAppData =
      platform() === "darwin"
        ? join(home, "Library", "Application Support")
        : platform() === "win32"
          ? appData
          : join(home, ".config");

    const clineDir = join(baseAppData, "Code", "User", "globalStorage", "saoudrizwan.claude-dev", "settings");
    const clineInsidersDir = join(
      baseAppData,
      "Code - Insiders",
      "User",
      "globalStorage",
      "saoudrizwan.claude-dev",
      "settings",
    );
    const rooDir = join(baseAppData, "Code", "User", "globalStorage", "rooveterinaryinc.roo-cline", "settings");
    mkdirSync(clineDir, { recursive: true });
    mkdirSync(clineInsidersDir, { recursive: true });
    mkdirSync(rooDir, { recursive: true });

    writeFileSync(
      join(clineDir, "cline_mcp_settings.json"),
      JSON.stringify({
        mcpServers: {
          filesystem: {
            command: "npx",
            args: ["-y", "@modelcontextprotocol/server-filesystem", "/workspace"],
            env: { TOKEN: "${ORBIT_CLINE_TOKEN}" },
            disabled: false,
            autoApprove: [],
          },
          "remote-sse": {
            type: "sse",
            url: "https://example.com/sse",
            headers: { Authorization: "Bearer abc" },
          },
          "legacy-url": {
            url: "https://legacy.example.com/sse",
          },
          paused: {
            command: "npx",
            args: ["paused"],
            disabled: true,
          },
        },
      }),
    );

    writeFileSync(
      join(clineInsidersDir, "cline_mcp_settings.json"),
      JSON.stringify({
        mcpServers: {
          insiders: {
            type: "streamableHttp",
            url: "https://insiders.example.com/mcp",
          },
        },
      }),
    );

    writeFileSync(
      join(rooDir, "mcp_settings.json"),
      JSON.stringify({
        mcpServers: {
          github: {
            command: "node",
            args: ["/opt/mcp/github.js"],
            env: { GITHUB_TOKEN: "${ORBIT_ROO_TOKEN:-fallback}" },
            alwaysAllow: ["list_issues"],
          },
          linear: {
            type: "streamable-http",
            url: "https://mcp.linear.app/mcp",
            headers: { "X-Api-Key": "roo-key" },
          },
          "legacy-url": {
            url: "https://roo-legacy.example.com/sse",
          },
          disabled: {
            url: "https://disabled.example.com/mcp",
            disabled: true,
          },
        },
      }),
    );

    const found = withFakeEnv(
      {
        HOME: home,
        USERPROFILE: home,
        APPDATA: appData,
        XDG_CONFIG_HOME: undefined,
        ORBIT_CLINE_TOKEN: "cline-secret",
        ORBIT_ROO_TOKEN: undefined,
      },
      () => discoverLocal().filter((f) => f.client === "Cline" || f.client === "Roo Code"),
    );

    const clineFound = found.filter((f) => f.client === "Cline");
    const rooFound = found.filter((f) => f.client === "Roo Code");

    assert.equal(clineFound.length, 4);
    const clineByName = Object.fromEntries(clineFound.map((f) => [f.name, f]));
    assert.equal(clineByName.filesystem.scope, "Code");
    assert.equal(clineByName.filesystem.record.transport, "stdio");
    assert.equal(clineByName.filesystem.record.command, "npx");
    assert.deepEqual(clineByName.filesystem.record.args, ["-y", "@modelcontextprotocol/server-filesystem", "/workspace"]);
    assert.deepEqual(clineByName.filesystem.record.env, { TOKEN: "cline-secret" });

    assert.equal(clineByName["remote-sse"].record.transport, "sse");
    assert.equal(clineByName["remote-sse"].record.url, "https://example.com/sse");
    assert.deepEqual(clineByName["remote-sse"].record.headers, { Authorization: "Bearer abc" });

    assert.equal(clineByName["legacy-url"].record.transport, "sse");
    assert.equal(clineByName["legacy-url"].record.url, "https://legacy.example.com/sse");

    assert.equal(clineByName.insiders.scope, "Code - Insiders");
    assert.equal(clineByName.insiders.record.transport, "http");
    assert.equal(clineByName.insiders.record.url, "https://insiders.example.com/mcp");

    assert.equal(rooFound.length, 3);
    const rooByName = Object.fromEntries(rooFound.map((f) => [f.name, f]));
    assert.equal(rooByName.github.scope, "Code");
    assert.equal(rooByName.github.record.transport, "stdio");
    assert.equal(rooByName.github.record.command, "node");
    assert.deepEqual(rooByName.github.record.args, ["/opt/mcp/github.js"]);
    assert.deepEqual(rooByName.github.record.env, { GITHUB_TOKEN: "fallback" });

    assert.equal(rooByName.linear.record.transport, "http");
    assert.equal(rooByName.linear.record.url, "https://mcp.linear.app/mcp");
    assert.deepEqual(rooByName.linear.record.headers, { "X-Api-Key": "roo-key" });

    assert.equal(rooByName["legacy-url"].record.transport, "sse");
    assert.equal(rooByName["legacy-url"].record.url, "https://roo-legacy.example.com/sse");
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("discovery preserves string contents that look like JSONC/TOML punctuation", () => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-strings-"));
  try {
    const home = join(dir, "home");
    const appData = join(dir, "appdata");
    const zedDir = platform() === "win32" ? join(appData, "Zed") : join(home, ".config", "zed");
    mkdirSync(zedDir, { recursive: true });
    // Trailing commas are JSONC syntax, but ",}" / ",]" inside a string is data.
    writeFileSync(
      join(zedDir, "settings.json"),
      `{
  "context_servers": {
    "demo": {
      "command": "npx",
      "args": ["-y", "demo", "--format", "{a,}", "--list", "[1,]"],
      "env": { "PATTERN": "x,]", },
    },
  },
}
`,
    );
    // A "#" inside a quoted TOML string is data too, not the start of a comment.
    // In args it used to leave an unparseable value that crashed discoverLocal().
    const codexDir = join(home, ".codex");
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(
      join(codexDir, "config.toml"),
      `[mcp_servers.demo]
command = "npx"
args = ["-y", "demo", "--label", "team #1"] # the demo server
[mcp_servers.demo.env]
GREETING = "hello # world" # a comment
QUOTED = 'single # quoted'
`,
    );

    const found = withFakeEnv(
      { HOME: home, USERPROFILE: home, APPDATA: appData, XDG_CONFIG_HOME: undefined },
      () => discoverLocal(),
    );
    const zed = found.find((f) => f.client === "Zed");
    assert.deepEqual(zed.record.args, ["-y", "demo", "--format", "{a,}", "--list", "[1,]"]);
    assert.deepEqual(zed.record.env, { PATTERN: "x,]" });

    const codex = found.find((f) => f.client === "Codex");
    assert.deepEqual(codex.record.args, ["-y", "demo", "--label", "team #1"]);
    assert.deepEqual(codex.record.env, { GREETING: "hello # world", QUOTED: "single # quoted" });
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
