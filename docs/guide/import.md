---
description: "Import the MCP servers already configured in Claude Code, Claude Desktop, Cursor, VS Code, Cline, Roo Code, Windsurf, Gemini CLI, Codex and Zed into one MCP gateway."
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
| Cline | `User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json` in VS Code's config folder |
| Roo Code | `User/globalStorage/rooveterinaryinc.roo-cline/settings/mcp_settings.json` in VS Code's config folder |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |
| Gemini CLI | `~/.gemini/settings.json` |
| Codex | `~/.codex/config.toml` |
| Zed | `~/.config/zed/settings.json` (`%APPDATA%\Zed\settings.json` on Windows), under `context_servers` |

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

## Connectors added on claude.ai

Servers you added with `claude mcp add` are in a config file, so the import can copy them. Connectors you turned on
at claude.ai (Linear, Notion, Gmail and so on) are different: they live in your Claude account, not on your machine.
There is no file holding their address or sign-in, so they cannot be copied.

Claude Code does record their names in `~/.claude.json`. The dashboard import uses those names and lists the
connectors under your apps, in three groups:

| Group | What it means | What to do |
| --- | --- | --- |
| Can be added | The vendor runs a public MCP server that mcp-orbit knows, such as Linear, Notion, Atlassian, Sentry or Figma | Tick it, press **Import**, then **Sign in** on the server card |
| No known address | A connector mcp-orbit does not recognise, including custom ones you added by URL | Add it by hand: `mcp-orbit register --name <name> --url <url>` |
| Only in Claude | Gmail, Google Drive, Calendar, Docs, Sheets, Slides and Claude's own connectors have no public server | Keep using them from Claude directly |

A few things to know:

- Nothing is carried over from your Claude account. Each connector you add needs its own sign-in on the gateway.
- The names only exist if you have used Claude Code on this machine. If you only use claude.ai in the browser, the
  list is empty and you add servers by hand.
- The address is the vendor's default one. If your account is on another region or site (Datadog EU, Intercom EU,
  Webflow EU), register the server by hand with the right URL instead.
- Slack, HubSpot and Box need an app or setting created by an admin on their side before sign-in works.
- The list is in the dashboard only. `mcp-orbit discover` shows config files, not connectors.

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
