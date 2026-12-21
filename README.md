<h1 align="center">mcp-orbit</h1>

<p align="center"><b>One MCP endpoint for all your MCP servers, without flooding your AI's context window.</b></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-7c3aed" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-7c3aed" alt="Node >= 22.13" />
  <a href="https://mcp-orbit-docs.vercel.app"><img src="https://img.shields.io/badge/docs-online-7c3aed" alt="Docs" /></a>
</p>

<p align="center"><img src="docs/public/architecture.svg" alt="AI apps connect to mcp-orbit, which routes to all your MCP servers" width="900" /></p>

## What it fixes

**Your AI pays for tools it isn't using.** Every MCP server you connect sends the full description of every one of
its tools to the model on every single message. Connect five or six servers and the model reads tens of thousands
of tokens of tool manuals before it gets to your question. That makes it slower and more expensive, and worse at
choosing the right tool.

mcp-orbit sits between your AI apps and your MCP servers and changes that:

| | Today | With mcp-orbit |
| --- | --- | --- |
| **Context on every message** | every tool's full schema, often 10k–100k tokens | 3 meta-tools (`search_tools`, `describe_tool`, `call_tool`), about **340 tokens** |
| **Adding a server** | repeat it in Claude Code, Cursor, Claude Desktop, VS Code… | add it once; your existing ones import in one click |
| **API keys and logins** | copied into every app's config | kept in one place; OAuth servers sign in once |
| **"Which tool did it just run?"** | no way to tell | activity log with latency, errors and the calling app |
| **A risky tool** | stays switched on | switch it off, or give each agent a group with only the tools it needs |
| **Sharing with a team** | everyone copies configs around | one URL, a token per person |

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
