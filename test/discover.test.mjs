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

function fakeAppData(home, appData) {
  if (platform() === "darwin") return join(home, "Library", "Application Support");
  if (platform() === "win32") return appData;
  return join(home, ".config");
}

test("discovers MCP servers from Cline and Roo Code VS Code globalStorage", () => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-cline-roo-"));
  try {
    const home = join(dir, "home");
    const appData = join(dir, "appdata");
    const base = fakeAppData(home, appData);

    const clineDir = join(base, "Code", "User", "globalStorage", "saoudrizwan.claude-dev", "settings");
    const clineInsidersDir = join(base, "Code - Insiders", "User", "globalStorage", "saoudrizwan.claude-dev", "settings");
    const rooDir = join(base, "Code", "User", "globalStorage", "rooveterinaryinc.roo-cline", "settings");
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
            type: "streamableHttp",
            url: "https://mcp.linear.app/mcp",
            headers: { "X-Api-Key": "roo-key" },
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

    assert.equal(clineFound.length, 3);
    const clineByName = Object.fromEntries(clineFound.map((f) => [f.name, f]));
    assert.equal(clineByName.filesystem.scope, "Code");
    assert.equal(clineByName.filesystem.record.transport, "stdio");
    assert.equal(clineByName.filesystem.record.command, "npx");
    assert.deepEqual(clineByName.filesystem.record.args, ["-y", "@modelcontextprotocol/server-filesystem", "/workspace"]);
    assert.deepEqual(clineByName.filesystem.record.env, { TOKEN: "cline-secret" });

    assert.equal(clineByName["remote-sse"].record.transport, "sse");
    assert.equal(clineByName["remote-sse"].record.url, "https://example.com/sse");
    assert.deepEqual(clineByName["remote-sse"].record.headers, { Authorization: "Bearer abc" });

    assert.equal(clineByName.insiders.scope, "Code - Insiders");
    assert.equal(clineByName.insiders.record.transport, "http");
    assert.equal(clineByName.insiders.record.url, "https://insiders.example.com/mcp");

    assert.equal(rooFound.length, 2);
    const rooByName = Object.fromEntries(rooFound.map((f) => [f.name, f]));
    assert.equal(rooByName.github.scope, "Code");
    assert.equal(rooByName.github.record.transport, "stdio");
    assert.equal(rooByName.github.record.command, "node");
    assert.deepEqual(rooByName.github.record.args, ["/opt/mcp/github.js"]);
    assert.deepEqual(rooByName.github.record.env, { GITHUB_TOKEN: "fallback" });

    assert.equal(rooByName.linear.record.transport, "http");
    assert.equal(rooByName.linear.record.url, "https://mcp.linear.app/mcp");
    assert.deepEqual(rooByName.linear.record.headers, { "X-Api-Key": "roo-key" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
