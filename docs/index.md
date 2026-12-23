---
layout: home
hero:
  name: mcp-orbit
  text: One MCP endpoint for all your servers
  tagline: A self-hosted MCP gateway. Its discovery mode keeps hundreds of tools out of your agent's context window.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: How discovery mode works
      link: /guide/discovery-mode
features:
  - title: Discovery mode
    details: Clients see three meta-tools instead of every tool. The agent searches for what it needs, so context stays flat as you add servers.
  - title: Import what you already use
    details: Finds the MCP servers already configured in Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI and Codex, and moves them behind the gateway in one step.
  - title: Remote, local and OAuth servers
    details: Streamable HTTP, SSE and stdio upstreams. Servers that need sign-in get a Sign in button, and tokens are refreshed for you.
  - title: Groups and tokens
    details: Give each agent its own endpoint with only the tools it should see, and its own revocable token.
  - title: See every call
    details: An activity log with latency, errors and the calling client, plus a playground to run any tool by hand.
  - title: Runs anywhere
    details: One Node process with an embedded SQLite file. No database or queue to run. Docker image included.
---

<div style="max-width: 1100px; margin: 48px auto 0; padding: 0 24px">
  <picture><source media="(max-width: 640px)" srcset="/architecture-mobile.svg" /><img src="/architecture.svg" alt="mcp-orbit architecture" style="border-radius: 10px; border: 1px solid var(--vp-c-divider); width: 100%" /></picture>
</div>

<p style="text-align: center; margin: 32px 0 0">
  <a href="https://mcpservers.org/servers/sujay2306/mcp-orbit" target="_blank" rel="noopener"><img src="https://mcpservers.org/badge.svg" alt="Listed on mcpservers.org" width="163" height="20" style="display: inline-block" /></a>
</p>
