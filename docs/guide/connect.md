---
description: "Connect Claude Code, Cursor, Claude Desktop, VS Code / Copilot or your own agent to the mcp-orbit MCP gateway with one URL."
---

# Connect a client

Use `/mcp/discover` for [discovery mode](./discovery-mode) or `/mcp/full` for the full tool list. For a
[group](./groups-and-tokens), use `/groups/<name>/mcp` (or `/groups/<name>/mcp/discover`).

The dashboard's **Connect** page builds these snippets for you.

::: tip Auth
Auth is off by default, and the examples below work as they are. If you set `ORBIT_ADMIN_TOKEN`, every client also needs
an `Authorization: Bearer <token>` header, shown under each example.
:::

## Claude Code

```bash
claude mcp add -s user --transport http orbit http://127.0.0.1:8080/mcp/discover ; claude
```

This adds the gateway for every folder (`-s user`) and opens a new session. Sessions that were already open do not
connect. With auth on, add `--header "Authorization: Bearer <token>"` after the URL.

## Cursor

`~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "orbit": {
      "url": "http://127.0.0.1:8080/mcp/discover"
    }
  }
}
```

With auth on, add `"headers": { "Authorization": "Bearer <token>" }` next to `url`. Reload Cursor afterwards.

## Claude Desktop

Claude Desktop connects to local commands, so use `mcp-remote` as a bridge:

```json
{
  "mcpServers": {
    "orbit": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://127.0.0.1:8080/mcp/discover"]
    }
  }
}
```

With auth on, add `"--header", "Authorization: Bearer <token>"` to the end of `args`. Restart Claude Desktop afterwards.

## VS Code

`.vscode/mcp.json` or the user `mcp.json`:

```json
{
  "servers": {
    "orbit": {
      "type": "http",
      "url": "http://127.0.0.1:8080/mcp/discover"
    }
  }
}
```

With auth on, add `"headers": { "Authorization": "Bearer <token>" }` next to `url`.

## Windsurf

`~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "orbit": {
      "serverUrl": "http://127.0.0.1:8080/mcp/discover"
    }
  }
}
```

With auth on, add `"headers": { "Authorization": "Bearer <token>" }` next to `serverUrl`. Restart Windsurf after editing the file.

## Zed

Add this to `context_servers` in your Zed `settings.json`:

```json
{
  "context_servers": {
    "orbit": {
      "url": "http://127.0.0.1:8080/mcp/discover"
    }
  }
}
```

With auth on, add `"headers": { "Authorization": "Bearer <token>" }` next to `url`. Restart Zed after editing the file.

## Zed

Add this to `context_servers` in your Zed `settings.json`:

```json
{
  "context_servers": {
    "orbit": {
      "url": "http://127.0.0.1:8080/mcp/discover"
    }
  }
}
```

With auth on, add `"headers": { "Authorization": "Bearer <token>" }` next to `url`. Restart Zed after editing the file.

## Your own agent

Any MCP client that speaks Streamable HTTP works. With the TypeScript SDK:

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL("http://127.0.0.1:8080/mcp/discover"), {
    // Only needed when auth is on:
    // requestInit: { headers: { Authorization: "Bearer <token>" } },
  }),
);
const result = await client.callTool({ name: "search_tools", arguments: { query: "send a slack message" } });
```
