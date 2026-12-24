---
description: "Import the MCP servers already configured in Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI and Codex into one MCP gateway."
---

# Import from your apps

You probably already have MCP servers set up in one or more apps. mcp-orbit reads their config files and lets you move
those servers behind the gateway without retyping anything.

## Where it looks

| App | File |
| --- | --- |
| Claude Code | `~/.claude.json` (user and per-project servers) and each project's `.mcp.json` |
| Claude Desktop | `claude_desktop_config.json` in the app's config folder |
| Cursor | `~/.cursor/mcp.json` |
| VS Code | `User/mcp.json` and `mcp.servers` in `User/settings.json` |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |
| Gemini CLI | `~/.gemini/settings.json` |
| Codex | `~/.codex/config.toml` |

Config folders follow each platform's convention (`~/Library/Application Support` on macOS, `%APPDATA%` on Windows,
`~/.config` on Linux).

## From the dashboard

Open **Servers → Import from your apps**. The list is grouped by app. Servers already behind the gateway are marked
**added**, and the same server configured in several places is shown once. Pick the ones you want and press **Import**.

## From the CLI

```bash
mcp-orbit discover                          # list
mcp-orbit discover --import all             # import everything new
mcp-orbit discover --import github,linear   # import some
```

## What gets copied

- The command, arguments, environment and working directory of stdio servers. Project-scoped servers keep their
  project folder as the working directory, so relative paths still work.
- The URL and headers of remote servers.
- `${VAR}` and `${VAR:-default}` references are expanded from the gateway's environment at import time.

Servers that sign in with OAuth (most hosted servers) show **Needs sign-in** after the import. Press **Sign in** on the
server card once. See [Signing in to servers](./oauth).

::: tip
Import only reads the files. It never changes your apps' configs. After checking that everything works through the
gateway, you can remove the individual servers from your apps and keep just the gateway.
:::
