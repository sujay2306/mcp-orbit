---
description: "Install the mcp-orbit MCP gateway with npx or npm, add your MCP servers and point Claude Code, Cursor or VS Code at one endpoint."
---

# Getting started

mcp-orbit is a gateway that sits between your MCP clients (Claude Code, Cursor, VS Code, your own agents) and the MCP
servers they use. You register servers once, and every client connects to one URL.

## Requirements

- Node.js 22.13 or newer. mcp-orbit uses the built-in `node:sqlite` module, so there is no separate database to install.

## Try the demo

```bash
npx mcp-orbit-gateway demo
```

This starts a gateway with a few toy tools and prints how to connect to it. Nothing is saved.

## Install and run

Run it once with npx:

```bash
npx mcp-orbit-gateway start
```

or install it, which gives you the `mcp-orbit` command used in the rest of these docs:

```bash
npm install -g mcp-orbit-gateway
mcp-orbit start
```

::: details From source
```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
npm install && npm run build
node dist/cli.js start
```
:::

The gateway starts on `http://127.0.0.1:8080`:

| URL | What it is |
| --- | --- |
| `http://127.0.0.1:8080/` | dashboard |
| `http://127.0.0.1:8080/mcp` | MCP endpoint (default mode) |
| `http://127.0.0.1:8080/mcp/discover` | MCP endpoint in [discovery mode](./discovery-mode) |

State (servers, groups, tokens, call log) is kept in `orbit.db` in the current directory. Use `--db` to put it elsewhere.

The dashboard's home page has a short checklist: add a server, connect your AI app, make the first tool call. Steps tick
themselves off as they happen. The sections below cover the same steps.

On first visit the dashboard follows your system light or dark appearance. The theme toggle in the sidebar saves
an explicit choice for future visits.

## Add your first servers

The quickest way is to [import the servers you already use](./import):

```bash
mcp-orbit discover              # list what was found
mcp-orbit discover --import all # bring them all in
```

Or add one by hand:

```bash
# a remote server
mcp-orbit register --name context7 --url https://mcp.context7.com/mcp

# a local stdio server; everything after -- is passed to the command
mcp-orbit register --name fs --command npx -- -y @modelcontextprotocol/server-filesystem /tmp
```

Each server's tools appear as `<server>__<tool>`, for example `context7__query-docs`.

## Point a client at it

```bash
claude mcp add -s user --transport http orbit http://127.0.0.1:8080/mcp/discover ; claude
```

This adds the gateway for every folder and opens a new Claude session. Sessions that were already open do not connect.

See [Connect a client](./connect) for Cursor, Claude Desktop and VS Code.
