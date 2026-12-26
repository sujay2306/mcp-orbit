---
description: "Configure mcp-orbit with environment variables and an mcpServers JSON file: port, host, database, default mode and admin token."
---

# Configuration

## Environment variables

| Variable | Default | |
| --- | --- | --- |
| `ORBIT_PORT` | `8080` | port to listen on |
| `ORBIT_HOST` | `127.0.0.1` | address to bind (`0.0.0.0` in Docker) |
| `ORBIT_DB` | `orbit.db` | SQLite file |
| `ORBIT_CONFIG` | — | `mcpServers` file to load at startup |
| `ORBIT_MODE` | `full` | mode served at `/mcp` (`full` or `discover`) |
| `ORBIT_ADMIN_TOKEN` | — | turns auth on |
| `ORBIT_PUBLIC_URL` | `http://<host>:<port>` | external URL, used for OAuth redirects |
| `ORBIT_ALLOWED_HOSTS` | — | extra hostnames (comma-separated) accepted when no admin token is set |
| `ORBIT_LOG_KEEP` | `10000` | number of calls to keep in the activity log |
| `ORBIT_URL` | `http://127.0.0.1:8080` | where CLI client commands send requests |

Command-line flags on `start` override these.

`orbit.db` is created in the folder you start the gateway from. Start it from the same folder each time, or set
`ORBIT_DB` to a full path, to keep your servers.

Without an admin token, the gateway accepts requests only for `localhost`, IP addresses, the `ORBIT_PUBLIC_URL` host and
`ORBIT_ALLOWED_HOSTS`, and refuses requests sent by other websites.

## Server config file

`--config` and `mcp-orbit import` accept the `mcpServers` format used by most MCP clients:

```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "${GITHUB_TOKEN}" }
    },
    "linear": { "url": "https://mcp.linear.app/mcp" },
    "legacy": { "type": "sse", "url": "https://example.com/sse", "headers": { "Authorization": "Bearer ..." } }
  }
}
```

Names are lowercased, and characters other than letters, digits and dashes become dashes. A server with `command`
is stdio. One with `url` is Streamable HTTP, or SSE with `"type": "sse"`.
