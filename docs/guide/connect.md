---
description: "Connect Claude Code, Cursor, Claude Desktop, VS Code / Copilot or your own agent to the mcp-orbit MCP gateway with one URL."
---

# Connect a client

Use `/mcp/discover` for [discovery mode](./discovery-mode) or `/mcp/full` for the full tool list. For a
[group](./groups-and-tokens), use `/groups/<name>/mcp` (or `/groups/<name>/mcp/discover`).

If auth is on, add an `Authorization: Bearer <token>` header. The dashboard's **Connect** page builds these snippets
for you.

## Claude Code

```bash
claude mcp add --transport http orbit http://127.0.0.1:8080/mcp/discover \
  --header "Authorization: Bearer <token>"
```

## Cursor

`~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "orbit": {
      "url": "http://127.0.0.1:8080/mcp/discover",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

## Claude Desktop

Claude Desktop connects to local commands, so use `mcp-remote` as a bridge:

```json
{
  "mcpServers": {
    "orbit": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://127.0.0.1:8080/mcp/discover", "--header", "Authorization: Bearer <token>"]
    }
  }
}
```

## VS Code

`.vscode/mcp.json` or the user `mcp.json`:

```json
{
  "servers": {
    "orbit": {
      "type": "http",
      "url": "http://127.0.0.1:8080/mcp/discover",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

## Your own agent

Any MCP client that speaks Streamable HTTP works. With the TypeScript SDK:

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL("http://127.0.0.1:8080/mcp/discover"), {
    requestInit: { headers: { Authorization: "Bearer <token>" } },
  }),
);
const result = await client.callTool({ name: "search_tools", arguments: { query: "send a slack message" } });
```
