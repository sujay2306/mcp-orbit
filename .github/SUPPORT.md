# Support

Thanks for using MCP Orbit. This page explains where to look first and what to include when you need help with a self-hosted gateway.

## Start with the documentation

Check the [README](../README.md), the guides in the `docs` folder, and the configurations in `examples`. Search existing issues before opening a new one, especially for client connection and OAuth problems that may already have a documented fix.

## Before opening an issue

1. Check the setup and configuration guidance in the [README](../README.md).
2. Confirm the gateway is running and reachable at the endpoint configured in your client.
3. Try the same request with one upstream MCP server enabled at a time, so you can tell whether the problem is in mcp-orbit or in a single server.
4. Search existing issues for the same error message.

## Asking a question

Open an issue with a clear title. Say which client you are connecting, such as Claude Code, Cursor, VS Code, or Claude Desktop, and explain whether MCP Orbit runs locally, in Docker, or on another host.

## Reporting a bug

Please include:

- The MCP Orbit version, image tag, or commit you are running.
- Your operating system and deployment method.
- The client name and version, and the transport it uses to connect.
- The type of upstream MCP server involved, without its credentials.
- Steps that reproduce the problem, plus the expected and actual result.
- Relevant log lines around the failure, with timestamps where available.

## Protect your credentials

Never paste access tokens, OAuth secrets, API keys, cookies, or private server URLs into an issue. Replace them with placeholders such as `REDACTED` while keeping the shape of the configuration visible. If a secret was posted by mistake, revoke or rotate it straight away.

## Security reports

Do not report security vulnerabilities in a public issue. Follow the route in [SECURITY.md](SECURITY.md) so that details stay private until a fix is available.
