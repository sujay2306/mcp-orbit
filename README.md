<h1 align="center">mcp-orbit</h1>

<p align="center"><b>One MCP endpoint for all your MCP servers, without flooding your AI's context window.</b></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-7c3aed" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-7c3aed" alt="Node >= 22.13" />
  <a href="https://mcp-orbit-docs.vercel.app"><img src="https://img.shields.io/badge/docs-online-7c3aed" alt="Docs" /></a>
</p>

<p align="center"><img src="docs/public/architecture.svg" alt="AI apps connect to mcp-orbit, which routes to all your MCP servers" width="900" /></p>

## Why mcp-orbit?

MCP is great, until you have more than a few servers.

**Without a gateway:**

- 🧠 Every server's tool descriptions are sent to the model on **every message**, often tens of thousands of tokens before it reads your question
- 🐢 That makes answers slower and costlier, and the model gets worse at picking the right tool
- 🔌 You set up the same servers again in Claude Code, Cursor, Claude Desktop, VS Code…
- 🔐 API keys and OAuth logins end up scattered across every app's config
- 🙈 There's no way to see which tool the AI called, or to switch off a risky one

**With mcp-orbit:**

- ⚡ **Discovery mode.** The model sees 3 small tools (`search_tools`, `describe_tool`, `call_tool`) instead of hundreds, about **340 tokens** however many servers you add
- 🌐 **One endpoint** for Claude Code, Cursor, Claude Desktop, VS Code / Copilot and your own agents
- 📥 **One-click import** of the servers you already set up in those apps
- 🔑 **OAuth sign-in once** for hosted servers (Linear, Sentry, …), with tokens refreshed for you
- 🎛️ **Tool switches and groups**, so each agent sees only the tools it should
- 📊 **Activity log** of every call, with latency and errors, plus per-client tokens for teams

Start on your laptop. Run it as a shared gateway for your team when you need to.

> **The one thing to do:** replace all your MCP entries with a single one:
>
> ```bash
> claude mcp add --transport http orbit http://127.0.0.1:8080/mcp/discover
> ```

## The dashboard

<p align="center"><img src="docs/public/servers.png" alt="mcp-orbit dashboard: servers page" width="900" /></p>

## Quick start

```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
npm install && npm run build
node dist/cli.js start                       # dashboard at http://127.0.0.1:8080
node dist/cli.js discover --import all       # bring in servers from Claude Code, Cursor, Claude Desktop, ...
```

Then add the single `orbit` entry above to your apps and remove the old ones.

## Also included

- A dashboard for servers, tools, groups, tokens and activity, in light and dark modes
- Import from Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI and Codex
- One Node process with a SQLite file. **No database to run.** Docker image included.

📖 **Docs:** <https://mcp-orbit-docs.vercel.app>. They cover connecting clients, groups, the CLI, the REST API and deployment.

## License

[MIT](LICENSE) © 2026 Sujay KS. Free to use, change and redistribute, including commercially, as long as the
copyright notice stays. No warranty. Contributions are accepted under the same license. All runtime dependencies
are MIT licensed.

mcp-orbit is independent and not affiliated with Anthropic, Cursor, Microsoft, Google or OpenAI.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
