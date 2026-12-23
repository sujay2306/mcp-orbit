---
description: "Command reference for the mcp-orbit CLI: start the gateway, register and import MCP servers, search and call tools, groups and tokens."
---

# CLI

```text
mcp-orbit <command> [options]
```

Client commands talk to the gateway at `ORBIT_URL` (default `http://127.0.0.1:8080`) and send `ORBIT_ADMIN_TOKEN`
if it is set.

## start

```bash
mcp-orbit start [--port 8080] [--host 127.0.0.1] [--db orbit.db] [--config servers.json] [--mode full|discover]
```

`--config` loads an `mcpServers` file at startup (the same format as Claude Desktop and Cursor). `--mode` sets what
`/mcp` serves.

## stdio

```bash
mcp-orbit stdio [--db orbit.db] [--config servers.json] [--mode full|discover]
```

Serves the gateway to one client over stdin and stdout, for apps that launch MCP servers themselves. There is no web
server, so no dashboard, groups or client tokens: use `start` for those. Pass the full path of the `--db` file you use
with `start` to get the same servers. Servers that need a browser sign-in must be signed in through the dashboard first.

## Servers

| Command | |
| --- | --- |
| `register --name <n> --url <url> [--sse] [--bearer <t>] [--header K=V]... [--description <d>]` | add a remote server |
| `register --name <n> --command <cmd> [--env K=V]... -- [args...]` | add a stdio server |
| `import <file.json>` | import an `mcpServers` file |
| `discover [--import all\|a,b]` | find servers set up in your apps ([guide](../guide/import)) |
| `deregister <name>` | remove a server |
| `reconnect <name>` | reconnect and reload its tools |

## Tools

| Command | |
| --- | --- |
| `list servers\|tools\|groups\|tokens\|calls` | list things |
| `search <words...>` | search tools the way discovery mode does |
| `enable <tool>` / `disable <tool>` | switch a tool on or off |
| `call <tool> ['{"json":"args"}']` | run a tool |

## Groups and tokens

| Command | |
| --- | --- |
| `group create <name> [--servers a,b] [--tools s__t,...] [--description <d>]` | create or replace a group |
| `group delete <name>` | delete a group |
| `token create <name> [--group <g>] [--ttl 1h]` | create a client token (printed once); `--ttl` makes it expire |
| `token delete <id>` | revoke a token |
