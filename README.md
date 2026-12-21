<h1 align="center">mcp-orbit</h1>

<p align="center"><b>One MCP endpoint for all your MCP servers, without flooding your AI's context window.</b></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-7c3aed" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-7c3aed" alt="Node >= 22.13" />
  <a href="https://mcp-orbit-docs.vercel.app"><img src="https://img.shields.io/badge/docs-online-7c3aed" alt="Docs" /></a>
</p>

<p align="center"><img src="docs/public/overview.png" alt="mcp-orbit dashboard" width="900" /></p>

## The problem

Every MCP server you add to Claude Code, Cursor or Claude Desktop sends **all of its tool descriptions to the model
on every message**. With a handful of servers, that's tens of thousands of tokens before the model reads your
question. Responses get slower and cost more, and the model gets worse at picking the right tool.

You also have to set up the same servers again in every app.

## The fix

> **Replace all your MCP entries with one entry pointing at mcp-orbit's discovery endpoint:**
>
> ```bash
> claude mcp add --transport http orbit http://127.0.0.1:8080/mcp/discover
> ```
>
> The model now sees **3 small tools** (`search_tools`, `describe_tool`, `call_tool`) instead of every tool. It
> looks up the one it needs, and mcp-orbit routes the call. **~340 tokens instead of tens of thousands.**

## Quick start

```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
npm install && npm run build
node dist/cli.js start                       # dashboard at http://127.0.0.1:8080
node dist/cli.js discover --import all       # bring in servers from Claude Code, Cursor, Claude Desktop, ...
```

Then add the single `orbit` entry above to your apps and remove the old ones.

## What else you get

- **One-click import** of servers already set up in Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI and Codex
- **OAuth sign-in** for hosted servers (Linear, Sentry, ...), done once
- **Activity log** of every tool call, with latency and errors
- **Tool on/off switches** and **groups** (give each agent only the tools it needs)
- **Access tokens** for sharing one gateway with a team
- One Node process with a SQLite file. **No database to run.** Docker image included.

📖 **Docs:** <https://mcp-orbit-docs.vercel.app>. They cover connecting clients, groups, the CLI, the REST API and deployment.

## License

[MIT](LICENSE) © 2026 Sujay KS. Free to use, change and redistribute, including commercially, as long as the
copyright notice stays. No warranty. Contributions are accepted under the same license. All runtime dependencies
are MIT licensed.

mcp-orbit is independent and not affiliated with Anthropic, Cursor, Microsoft, Google or OpenAI.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
