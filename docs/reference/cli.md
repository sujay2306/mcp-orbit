---
description: "Command reference for the mcp-orbit CLI: start the gateway, register and import MCP servers, search and call tools, groups and tokens."
---

# CLI

```text
mcp-orbit <command> [options]
```

Client commands talk to the gateway at `ORBIT_URL` (default `http://127.0.0.1:8080`) and send `ORBIT_ADMIN_TOKEN`
if it is set.

## demo

```bash
mcp-orbit demo [--port 8099]
```

Starts a gateway with a few toy tools (`roll_dice`, `magic_8_ball`, `launch_countdown`), to try it before adding your
own servers. It listens on `127.0.0.1` only and saves nothing.
Without `--port` it uses the first free port from 8099.

## start

```bash
mcp-orbit start [--port 8080] [--host 127.0.0.1] [--db orbit.db] [--config servers.json] [--mode full|discover] [--log-keep 10000]
```

`--config` loads an `mcpServers` file at startup (the same format as Claude Desktop and Cursor). `--mode` sets what
`/mcp` serves. `--log-keep` sets how many calls are kept in the activity log (default `10000`).

The first start in a terminal plays a second of confetti, then creates `~/.mcp-orbit/welcomed` so it does not repeat.
It never plays in CI, Docker or piped output, or with `NO_COLOR` set.

In a terminal, each call is printed as it happens. Colours are off when output is piped or `NO_COLOR` is set.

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
| `list servers\|tools\|groups\|tokens\|calls [--json]` | list things (`--json` prints JSON instead of a table) |
| `search <words...> [--json]` | search tools the way discovery mode does (`--json` prints JSON instead of a table) |
| `enable <tool>` / `disable <tool>` | switch a tool on or off |
| `call <tool> ['{"json":"args"}']` | run a tool |

With `--json`, `list` and `search` print the same data the REST API returns and nothing else, so the output can go
straight into a script. Stored header and environment values are masked, as they are in the API.

```bash
mcp-orbit list tools --json | jq -r '.[].name'
mcp-orbit search create issue --json | jq '.[0].qualified'
```

## Groups and tokens

| Command | |
| --- | --- |
| `group create <name> [--servers a,b] [--tools s__t,...] [--description <d>]` | create or replace a group |
| `group delete <name>` | delete a group |
| `token create <name> [--group <g>] [--ttl 1h]` | create a client token (printed once); `--ttl` makes it expire |
| `token delete <id>` | revoke a token |
