<h1 align="center">mcp-orbit</h1>

<p align="center">
  <b>One MCP endpoint for all your MCP servers, with a discovery mode that keeps hundreds of tools out of your agent's context window.</b>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-7c3aed" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-7c3aed" alt="Node >= 22.13" />
  <a href="https://mcp-orbit-docs.vercel.app"><img src="https://img.shields.io/badge/docs-mcp--orbit--docs.vercel.app-7c3aed" alt="Docs" /></a>
</p>

<p align="center">
  <a href="https://mcp-orbit-docs.vercel.app">Documentation</a> ·
  <a href="https://mcp-orbit-docs.vercel.app/guide/getting-started">Getting started</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <img src="docs/public/overview.png" alt="mcp-orbit dashboard" width="900" />
</p>

---

## Why

Every MCP server you add to a client pushes its whole tool list into the model's context on **every request**.
Ten servers can mean 200+ tools and tens of thousands of tokens before the model has read the user's message, and
tool selection gets worse as the list grows.

mcp-orbit sits between your clients and your MCP servers:

- **Discovery mode.** Clients see **3 meta-tools** (`search_tools`, `describe_tool`, `call_tool`) instead of every
  tool. The agent searches for the tool it needs, reads its schema, and calls it through the gateway.
  Context stays flat no matter how many servers you add. The dashboard shows the token savings.
- **One endpoint.** Register remote (Streamable HTTP / SSE) and local (stdio) servers once and point Claude, Cursor,
  VS Code or your own agents at `http://localhost:8080/mcp`.
- **Import what you already use.** mcp-orbit finds the MCP servers already set up in Claude Code, Claude Desktop,
  Cursor, VS Code, Windsurf, Gemini CLI and Codex, and moves them behind the gateway in one click
  (`mcp-orbit discover --import all`). You can also paste any `mcpServers` block.
- **OAuth sign-in for hosted servers.** Servers like Linear or Sentry that need a login show a **Sign in** button.
  Tokens are stored and refreshed for you.
- **Groups.** Give each agent its own endpoint (`/groups/<name>/mcp`) with only the tools it should see.
- **Tool switches.** Turn individual tools off globally without touching the upstream server.
- **Tokens.** Per-client access tokens, optionally pinned to a group.
- **Activity log.** Every tool, prompt and resource call with latency, status, error and client.
- **Playground.** Run any tool from the UI with JSON arguments.
- **Simple to run.** One Node process with an embedded SQLite file and no other services.

## Quick start

```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
npm install && npm run build
node dist/cli.js start                          # http://127.0.0.1:8080
```

Bring in the servers you already use in your apps:

```bash
node dist/cli.js discover --import all
```

Or register servers by hand:

```bash
# remote server
node dist/cli.js register --name context7 --url https://mcp.context7.com/mcp

# local stdio server
node dist/cli.js register --name fs --command npx -- -y @modelcontextprotocol/server-filesystem /tmp

# or import an existing Claude Desktop / Cursor config
node dist/cli.js import ~/Library/Application\ Support/Claude/claude_desktop_config.json
```

Open the dashboard at <http://127.0.0.1:8080>.

### Docker

```bash
ORBIT_ADMIN_TOKEN=$(openssl rand -hex 24) docker compose up -d
```

## Connect a client

| Endpoint | What the client sees |
| --- | --- |
| `/mcp` | the default mode (`--mode`, `full` unless changed) |
| `/mcp/discover` | 3 meta-tools; the agent searches across every tool |
| `/mcp/full` | every enabled tool, named `server__tool` |
| `/groups/<group>/mcp[/discover]` | only that group's tools |

**Claude Code**

```bash
claude mcp add --transport http orbit http://127.0.0.1:8080/mcp/discover
```

**Cursor** (`~/.cursor/mcp.json`)

```json
{ "mcpServers": { "orbit": { "url": "http://127.0.0.1:8080/mcp/discover" } } }
```

**Claude Desktop**

```json
{ "mcpServers": { "orbit": { "command": "npx", "args": ["-y", "mcp-remote", "http://127.0.0.1:8080/mcp/discover"] } } }
```

The **Connect** page in the dashboard generates these for you, including group URLs and auth headers.

## How discovery mode works

```
agent ──► search_tools("create a github issue")
      ◄── github__create_issue: Create a new issue in a repository
          github__update_issue: Update an existing issue
          linear__create_issue: Create a Linear issue

agent ──► describe_tool("github__create_issue")      # full JSON schema
agent ──► call_tool("github__create_issue", {...})   # routed to the github server
```

Search is BM25 over tool names, descriptions and parameter names. A match in the tool's name counts more, and
partial words match too. It runs locally with no embedding model and no network calls.
Try it from the CLI with `mcp-orbit search <words>` or from the Tools page search box.

## Auth

By default the gateway listens on `127.0.0.1` with auth **off**. To expose it:

```bash
ORBIT_ADMIN_TOKEN=<long random string> node dist/cli.js start --host 0.0.0.0
```

- The admin token unlocks the dashboard, REST API and every MCP endpoint.
- Create per-client tokens on the **Tokens** page or with `mcp-orbit token create <name> [--group <group>]`.
  A group-pinned token can only reach `/groups/<group>/mcp`.
- Tokens are stored as SHA-256 hashes. Upstream headers and env values are never returned by the API.

## CLI

```
mcp-orbit start [--port 8080] [--host 127.0.0.1] [--db orbit.db] [--config servers.json] [--mode full|discover]
mcp-orbit register --name <n> --url <url> [--sse] [--bearer <token>] [--header K=V]
mcp-orbit register --name <n> --command <cmd> [--env K=V] -- [args...]
mcp-orbit import <file.json>
mcp-orbit deregister <name> | reconnect <name>
mcp-orbit list servers|tools|groups|tokens|calls
mcp-orbit search <query...>
mcp-orbit enable <tool> | disable <tool>
mcp-orbit call <tool> '{"json":"args"}'
mcp-orbit group create <name> [--servers a,b] [--tools s__t,...]
mcp-orbit token create <name> [--group <group>] | token delete <id>
```

Client commands talk to `ORBIT_URL` (default `http://127.0.0.1:8080`) and send `ORBIT_ADMIN_TOKEN` if set.

## REST API

All under `/api`, with `Authorization: Bearer <admin token>` when auth is on.

| Method | Path | |
| --- | --- | --- |
| GET | `/overview` | stats, context savings, recent calls |
| GET / POST | `/servers` | list / register a server |
| POST | `/import` | import an `mcpServers` config |
| DELETE | `/servers/:name` | remove a server |
| POST | `/servers/:name/reconnect` | reconnect and refresh its catalog |
| GET | `/tools?q=` | all tools, optionally ranked by search |
| PATCH | `/tools/:name` | `{ "enabled": false }` |
| POST | `/tools/:name/invoke` | `{ "arguments": {...} }` |
| GET | `/search?q=&group=` | discovery search |
| GET / POST / DELETE | `/groups`, `/groups/:name` | tool groups |
| GET / POST / DELETE | `/tokens`, `/tokens/:id` | client tokens |
| GET | `/calls?limit=` | call log |

## Documentation

Full documentation: **<https://mcp-orbit-docs.vercel.app>**

The source is in [`docs/`](docs/) (VitePress). Run it locally with `npm run docs:dev`.

## Development

```bash
npm install
npm run dev          # gateway with reload on :8080
npm run dev:web      # dashboard with HMR on :5173 (proxies to :8080)
npm run build && npm test
```

Requires Node 22.13+ (uses the built-in `node:sqlite`).

## Roadmap

- [ ] Semantic (embedding) search as an optional add-on to BM25
- [x] OAuth sign-in for upstream servers
- [x] Import servers from local MCP clients
- [ ] Per-tool rate limits and argument redaction in logs
- [ ] OpenTelemetry traces for tool calls
- [ ] Hot reload of upstream tool lists (`notifications/tools/list_changed`)

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up the project and what a
good pull request looks like.

## Security

Please don't report security problems in public issues. See [SECURITY.md](SECURITY.md).

## License

mcp-orbit is released under the **[MIT License](LICENSE)**. Copyright (c) 2026 Sujay KS.

In plain terms:

| You can | You must | You can't |
| --- | --- | --- |
| Use it for free, including commercially | Keep the copyright and license notice in copies or substantial portions | Hold the authors liable: it comes with no warranty |
| Change it, fork it, and ship your changes | | |
| Run it for your team or as part of a paid product | | |
| Sell or redistribute it, under any license, open or closed | | |

This table is a summary, not legal advice. The [LICENSE](LICENSE) file is the binding text.

**Contributions.** Unless you say otherwise, anything you submit to this repository is licensed under the same MIT
License.

**Third-party software.** mcp-orbit depends on open-source packages with their own licenses. The runtime
dependencies are all MIT: [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk),
[`hono`](https://github.com/honojs/hono), [`@hono/node-server`](https://github.com/honojs/node-server) and
[`zod`](https://github.com/colinhacks/zod). The dashboard is built with React and the docs with VitePress, both MIT.
The MCP servers you connect through the gateway are separate software, with their own licenses and terms.

**Trademarks.** mcp-orbit is an independent project. It is not affiliated with or endorsed by Anthropic, Cursor,
Microsoft, Google, OpenAI or any other company whose products are mentioned here. Product names are used only to
describe compatibility.
