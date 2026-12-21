<h1 align="center">mcp-orbit</h1>

<p align="center"><b>One MCP endpoint for all your MCP servers, without flooding your AI's context window.</b></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-7c3aed" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-7c3aed" alt="Node >= 22.13" />
  <a href="https://mcp-orbit-docs.vercel.app"><img src="https://img.shields.io/badge/docs-online-7c3aed" alt="Docs" /></a>
</p>

<p align="center"><img src="docs/public/architecture.svg" alt="AI apps connect to mcp-orbit, which routes to all your MCP servers" width="900" /></p>

## Why mcp-orbit?

The more MCP servers you connect, the worse your AI gets.

**The problem**

- 🧠 **Context overload.** Every tool's description rides along with every message, before the model even sees your question
- 🐌 **Slower, pricier, dumber.** All that noise costs money and time, and makes the model pick the wrong tool more often
- 🔁 **Same setup, every app.** Each server has to be configured again in Claude Code, Cursor, Claude Desktop, VS Code…
- 🗝️ **Secrets everywhere.** API keys and logins get copied into every app's config file
- ⏳ **Access that never ends.** The token in an MCP config usually lives forever. There's no easy way to give a teammate or a CI job access for just an hour
- 🕶️ **No visibility.** You can't see what the AI actually called, or stop it from using a risky tool

**How mcp-orbit fixes it**

- ⚡ **Discovery mode.** The model gets 3 tiny tools (`search_tools`, `describe_tool`, `call_tool`) and looks up what it needs. The tool list stays small however many servers you add
- 🔗 **One URL for every app.** Claude Code, Cursor, Claude Desktop, VS Code / Copilot and your own agents all connect to the same endpoint
- 📥 **Bring what you have.** It finds the servers already set up in your apps and imports them in one click
- 🔐 **Sign in once.** Hosted servers that use OAuth get a Sign in button; tokens are stored and refreshed for you
- 🧰 **You decide what's exposed.** Switch tools off, or give each agent a group with only the tools it needs
- ⏱️ **Short-lived access.** Give each person or job its own token that expires after an hour, a day or whatever you choose (`--ttl 1h`), limited to the tools it needs, and revocable any time
- 📈 **See everything.** An activity log of every call, with who called it, latency and errors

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
