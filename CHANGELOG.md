# Changelog

All notable changes to mcp-orbit. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.1] - 2026-12-31

### Fixed
- Import no longer mangles string values that contain JSONC/TOML punctuation: `",}"` / `",]"` in a Zed
  (JSONC) config and `" # "` in a Codex (TOML) config are kept as data instead of being treated as a
  trailing comma or a comment. A `#` in Codex `args` previously aborted discovery altogether.

## [1.1.0] - 2026-12-29

### Added
- Import finds the MCP servers configured in Cline and Roo Code (from VS Code and VS Code Insiders global storage),
  on the command line and in the dashboard.
- `--log-keep <n>` and `ORBIT_LOG_KEEP` set how many recent activity log calls the gateway keeps (default 10000).

### Changed
- Reuse a search index per group and refresh it when tools or group membership change. Searching an unknown group now returns 404.
- The dashboard follows the system color scheme on first visit; an explicit theme selection still takes precedence.
- `CONTRIBUTING.md`, `SECURITY.md` and `SUPPORT.md` moved to `.github/`, and the FAQ is now a docs page at
  `/guide/faq`, to keep the repository root small.
- The Docker files moved to `docker/`. Use `docker compose -f docker/docker-compose.yaml up -d` and
  `docker build -f docker/Dockerfile -t mcp-orbit .` from the repository root. The compose project keeps the name
  `mcp-orbit`, so the existing data volume is still used.
- README: the Zed import, JSON output and Help lines are back. Removing them in 1.0.3 did not bring the README
  back on npmjs.com, so they were not the cause.

## [1.0.3] - 2026-12-27

### Changed
- README: back to the 0.3.5 text for now, to test whether npmjs.com shows it again. The Zed, JSON output and Help
  lines return once it does.

## [1.0.2] - 2026-12-27

### Fixed
- README: the search example no longer uses an angle-bracket placeholder. The README has not rendered on npmjs.com
  since 0.4.0, where that placeholder was added.

## [1.0.1] - 2026-12-27

### Changed
- Maintenance release.

## [1.0.0] - 2026-12-27

### Fixed
- The terminal running `mcp-orbit start` prints a new line when a server's state changes, for example after you sign
  in from the dashboard. It used to keep showing "Sign-in required" from startup.

## [0.4.2] - 2026-12-27

### Changed
- A server that does not offer automatic sign-in, such as GitHub's, now says to add it with an access token
  (`--bearer <token>`) instead of showing a protocol error, and is no longer retried in the background.

## [0.4.1] - 2026-12-27

### Changed
- Maintenance release.

## [0.4.0] - 2026-12-27

### Added
- Import finds the MCP servers configured in Zed (`context_servers` in Zed's `settings.json`), on the command line
  and in the dashboard.
- `mcp-orbit list` and `mcp-orbit search` take `--json` and print JSON instead of a table, for scripts and CI.
- A support guide, `SUPPORT.md`, on where to look first and what to include in a bug report.
- Docs: connect examples for Windsurf and Gemini CLI.

### Changed
- The three discovery tools set all four MCP tool hints. `search_tools` and `describe_tool` are read-only;
  `call_tool` is marked as possibly destructive and open-world.

### Fixed
- Dashboard: the name field in Add server and New group checks the name in the browser again. Current Chrome
  rejected the pattern, so a bad name was only caught after submitting.

## [0.3.5] - 2026-12-26

### Changed
- The license is now Apache-2.0 instead of MIT. It adds an explicit patent grant. Versions up to 0.3.4 stay MIT.

## [0.3.4] - 2026-12-24

### Added
- Import now lists the connectors you added on claude.ai. Ones with a known public server, such as Linear, Notion or
  Atlassian, can be added with one click and a sign-in. The rest are shown with the reason they cannot be added.

## [0.3.3] - 2026-12-24

### Changed
- The checklist shows how to make the first tool call as soon as a server is online, instead of waiting for the
  "Connect your AI app" step to tick.

## [0.3.2] - 2026-12-24

### Added
- `mcpName` and `server.json`, for listing mcp-orbit in the official MCP Registry.

### Changed
- Connecting Claude Code is one command again. It adds orbit and opens a new session.
- Importing servers and signing in to them now happens on the home page, so setup no longer sends you to Servers.

## [0.3.1] - 2026-12-24

### Changed
- Clearer setup steps: connecting Claude Code is now two numbered commands, and the page says what it is waiting for.
- The checklist says when servers need you to sign in.

### Fixed
- After an update, the browser could keep showing the old dashboard. It now checks for a new one on each load, and an
  open dashboard reloads itself when the gateway is updated.

## [0.3.0] - 2026-12-24

### Added
- A getting-started checklist on the dashboard home page: add a server, connect your AI app and make the first
  call. Steps tick themselves off, and you can hide them and keep just the
  progress bar. Finishing a step on another page takes you back to it, and the other pages show what comes next.

### Changed
- The checklist replaces the messages for the first server and first call. The 100th and 1,000th call still get one.

## [0.2.1] - 2026-12-24

### Changed
- Clearer steps in `mcp-orbit demo`: use a second terminal, start a new Claude session, and ask for `orbit-demo` by name.
- Milestones in the dashboard show a large message in the middle of the page, without confetti. The terminal still has
  confetti on the first start.
- The `claude mcp add` command printed by `demo` and `start` uses `-s user`, so it works in every folder.

## [0.2.0] - 2026-12-24

### Added
- `mcp-orbit demo` starts a gateway with a few toy tools, so you can try it without setting up a server. Nothing is
  saved.
- `mcp-orbit start` shows each call in the terminal as it happens, and suggests next steps when no servers are set up.
- Confetti the first time you start the gateway in a terminal, and when the dashboard first sees a connected server.
- The dashboard and terminal mark the first, 100th and 1,000th tool call from your AI apps.
- Mistyped commands get a suggestion, and empty lists say what to run next.
- `mcp-orbit token create` warns when auth is off, because tokens are not checked then. The REST API returns `enforced`.

### Changed
- CLI colours are off when output is piped or `NO_COLOR` is set.

### Fixed
- `mcp-orbit start` says when mcp-orbit is already running, or that something else uses the port, instead of printing a
  stack trace.
- Servers that restart and lose the session are reconnected, and the call is sent again.
- Servers that were down when the gateway started are retried, after 5 seconds at first and then up to every 5 minutes.
- Tools, prompts and resources are reloaded when a server announces that its list changed.

## [0.1.4] - 2026-12-23

### Changed
- The README, and so the npm page, shows the mcp-orbit logo.

## [0.1.3] - 2026-12-23

### Added
- `mcp-orbit stdio` serves the gateway to a single client over stdin and stdout, without a web server.

### Changed
- Clearer descriptions for `search_tools`, `describe_tool` and `call_tool`.
- The README and npm description now lead with the problem mcp-orbit solves.

## [0.1.2] - 2026-12-22

### Security
- Without an admin token, the gateway now rejects requests from other websites (`Origin`) and unknown hostnames
  (`Host`). Previously a web page could reach the local API and register a stdio server. Use `ORBIT_ALLOWED_HOSTS` to
  accept extra hostnames.
- The REST API accepts only `application/json` request bodies.
- The OAuth callback page escapes error messages (reflected XSS).
- Docker Compose publishes the port on `127.0.0.1` by default. Set `ORBIT_BIND=0.0.0.0` with `ORBIT_ADMIN_TOKEN` to
  serve a network.
- The database file is readable and writable only by its owner; existing files are fixed at startup.

## [0.1.1] - 2026-12-21

### Added
- Published to npm as `mcp-orbit-gateway`: run `npx mcp-orbit-gateway start`, or install it globally for the
  `mcp-orbit` command.
- `mcp-orbit -v` prints the version. The version now comes from `package.json` everywhere (CLI, `/api/health`,
  MCP handshake).

### Changed
- Smaller npm package: source maps are no longer shipped.

## [0.1.0] - 2026-12-21

First release.

### Added
- **Discovery mode** (`/mcp/discover`): clients see three meta-tools (`search_tools`, `describe_tool`,
  `call_tool`) and search for the tool they need, instead of receiving every tool's schema.
- Full mode (`/mcp`) with namespaced tools (`server__tool`), plus prompts and resources passed through.
- Streamable HTTP, SSE and stdio upstreams; OAuth sign-in for hosted servers, with tokens refreshed automatically.
- Import of servers already configured in Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI and Codex.
- Groups (`/groups/<name>/mcp`), per-tool switches, client tokens pinned to a group, and **expiring tokens**
  (`--ttl 1h`).
- Activity log with latency, errors and the calling client.
- Dashboard (light and dark), CLI, REST API, Docker image and docs site.

[1.1.1]: https://github.com/sujay2306/mcp-orbit/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/sujay2306/mcp-orbit/compare/v1.0.3...v1.1.0
[1.0.3]: https://github.com/sujay2306/mcp-orbit/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/sujay2306/mcp-orbit/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/sujay2306/mcp-orbit/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/sujay2306/mcp-orbit/compare/v0.4.2...v1.0.0
[0.4.2]: https://github.com/sujay2306/mcp-orbit/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/sujay2306/mcp-orbit/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/sujay2306/mcp-orbit/compare/v0.3.5...v0.4.0
[0.3.5]: https://github.com/sujay2306/mcp-orbit/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/sujay2306/mcp-orbit/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/sujay2306/mcp-orbit/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/sujay2306/mcp-orbit/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/sujay2306/mcp-orbit/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/sujay2306/mcp-orbit/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/sujay2306/mcp-orbit/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/sujay2306/mcp-orbit/compare/v0.1.4...v0.2.0
[0.1.2]: https://github.com/sujay2306/mcp-orbit/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/sujay2306/mcp-orbit/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/sujay2306/mcp-orbit/releases/tag/v0.1.0
