<p align="center"><img src="https://raw.githubusercontent.com/sujay2306/mcp-orbit/main/docs/public/favicon.svg" alt="mcp-orbit logo" width="96" height="96" /></p>

<h1 align="center">mcp-orbit: one MCP gateway for all your MCP servers</h1>

<p align="center"><b>Too many MCP tools? Put them all behind 3, so they don't fill your AI's context window.</b><br/>A self-hosted <b>MCP gateway</b> and proxy for Claude Code, Cursor, VS Code, Claude Desktop and your own agents.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/mcp-orbit-gateway"><img src="https://img.shields.io/npm/v/mcp-orbit-gateway?color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://mcp-orbit-docs.vercel.app"><img src="https://img.shields.io/badge/docs-online-7c3aed" alt="Docs" /></a>
  <a href="https://mcpservers.org/servers/sujay2306/mcp-orbit"><img src="https://mcpservers.org/badge.svg" alt="Listed on mcpservers.org" /></a>
  <a href="https://m8ven.ai/mcp/sujay2306/mcp-orbit?s=readme"><img src="https://m8ven.ai/badge/mcp/sujay2306/mcp-orbit" alt="M8ven Score" /></a>
  <a href="https://mcprush.com/to/sujay2306-orbit-mcp?ref=badge"><img src="https://mcprush.com/badge/sujay2306-orbit-mcp/score.svg" alt="Orbit MCP on mcprush" /></a>
</p>

<p align="center"><img src="https://raw.githubusercontent.com/sujay2306/mcp-orbit/main/docs/public/demo.gif" alt="Demo: 8 MCP servers with 132 tools behind mcp-orbit, which lists 3 tools. John gets a token that expires in 1 hour, John's Claude Code finds and calls a tool, and the activity log shows each call" width="900" /></p>

<p align="center"><b>Try it in one command:</b> <code>npx mcp-orbit-gateway start</code></p>

## Why mcp-orbit?

The more MCP servers you connect, the messier it gets.

**The problem**

- 🧠 **Context overload.** Many MCP clients and agents send every tool's description to the model with every request
- 🐌 **More noise.** A long tool list costs tokens and can make it harder for the model to pick the right tool
- 🔁 **Same setup, every app.** Each server has to be configured again in Claude Code, Cursor, Claude Desktop, VS Code…
- 🗝️ **Secrets everywhere.** API keys and logins get copied into every app's config file
- ⏳ **Access that never ends.** The token in an MCP config usually lives forever. There's no easy way to give a teammate or a CI job access for just an hour
- 🕶️ **No visibility.** You can't see what the AI actually called, or stop it from using a risky tool

**How mcp-orbit fixes it**

<p align="center"><img src="https://raw.githubusercontent.com/sujay2306/mcp-orbit/main/docs/public/architecture.svg" alt="AI apps connect to mcp-orbit, which routes to all your MCP servers" width="900" /></p>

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
> claude mcp add -s user --transport http orbit http://127.0.0.1:8080/mcp/discover ; claude
> ```

## The dashboard

<p align="center"><img src="https://raw.githubusercontent.com/sujay2306/mcp-orbit/main/docs/public/servers.png" alt="mcp-orbit dashboard: servers page" width="900" /></p>

## Quick start

Needs Node.js 22.13 or newer.

**Just looking?** Start a throwaway gateway with dice, a magic 8-ball and a rocket countdown. No accounts, nothing saved:

```bash
npx mcp-orbit-gateway demo
```

**Set it up for real:**

```bash
npx mcp-orbit-gateway start                  # dashboard at http://127.0.0.1:8080
npx mcp-orbit-gateway discover --import all  # bring in servers from Claude Code, Cursor, Claude Desktop, ...
```

Then add the single `orbit` entry above to your apps and remove the old ones.

**Install it** to get the shorter `mcp-orbit` command:

```bash
npm install -g mcp-orbit-gateway
mcp-orbit start
mcp-orbit -v
```

**Or with Docker:**

```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
docker compose up -d                         # dashboard at http://localhost:8080, data in a volume
```

## Doesn't Claude Code already search tools?

Yes. Recent versions of Claude Code hold MCP tools back and search them on demand, so discovery mode saves little context there. It helps most in clients and agents that load every tool up front.

What you get in every client, Claude Code included: one endpoint to configure, one place to sign in, groups that limit what each agent can see, tokens that expire, and a log of every call.

Prefer to let your client handle the tools? Use `/mcp` instead of `/mcp/discover` and it gets the full list.

⭐ **If mcp-orbit cleans up your setup, a star helps other people find it.**

## Also included

- A dashboard for servers, tools, groups, tokens and activity, in light and dark modes
- Import from Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI and Codex
- One Node process with a SQLite file. **No database to run.** Docker image included.

📖 **Docs:** <https://mcp-orbit-docs.vercel.app>. They cover connecting clients, groups, the CLI, the REST API and deployment.
📝 **Changes:** [CHANGELOG.md](https://github.com/sujay2306/mcp-orbit/blob/main/CHANGELOG.md)

## License

[MIT](https://github.com/sujay2306/mcp-orbit/blob/main/LICENSE) © 2026 Sujay KS. Free to use, change and redistribute, including commercially, as long as the
copyright notice stays. No warranty. Contributions are accepted under the same license. All runtime dependencies
are MIT licensed.

mcp-orbit is independent and not affiliated with Anthropic, Cursor, Microsoft, Google or OpenAI.

[Contributing](https://github.com/sujay2306/mcp-orbit/blob/main/CONTRIBUTING.md) · [Security](https://github.com/sujay2306/mcp-orbit/blob/main/SECURITY.md)
