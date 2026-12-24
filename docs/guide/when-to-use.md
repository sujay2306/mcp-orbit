---
description: "When a self-hosted MCP gateway like mcp-orbit helps, when you don't need one, and what mcp-orbit does not do."
---

# When to use mcp-orbit

mcp-orbit sits between your AI apps and your MCP servers. That is worth it in some setups and not in others.

## Good fit

- **You use several AI apps.** Set your MCP servers up once instead of in Claude Code, Cursor, VS Code and Claude
  Desktop separately.
- **You want to share access for a while.** Give a teammate or a CI job a token that expires after an hour, limited to a
  group of tools. This needs [auth turned on](./groups-and-tokens#auth).
- **You want to know what was called.** The activity log shows each tool call with the client, latency and errors.
- **Your app loads every tool up front.** [Discovery mode](./discovery-mode) replaces a long tool list with three tools.
- **You want it on your own machine or server.** It is one Node.js process with a SQLite file.

## You probably don't need it

- **You have one app and one or two servers.** Connecting them directly is simpler.
- **You only want to save context in Claude Code.** Recent versions already load MCP tools on demand.

## What it does not do

- It has no user accounts or single sign-on for the gateway itself. Access is by admin token and client tokens.
- The activity log records which tool ran, not its arguments or results.
- It runs as a single process with a local database, so there is no built-in high availability.
