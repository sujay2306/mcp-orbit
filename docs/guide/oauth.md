---
description: "Sign in once to OAuth-protected hosted MCP servers through mcp-orbit; tokens are stored and refreshed automatically."
---

# Signing in to servers (OAuth)

Many hosted MCP servers (Linear, Atlassian, Sentry, Notion and others) ask you to sign in with OAuth instead of using
an API key. mcp-orbit handles this for you.

1. Add the server by URL, or [import it](./import). It shows **Needs sign-in**.
2. Press **Sign in** on its card. A new tab opens on the provider's login page.
3. After you approve, the provider redirects to the gateway's `/oauth/callback`, and the server comes online.

Behind the scenes the gateway uses MCP's standard OAuth flow: it discovers the authorization server, registers itself
as a client, and uses PKCE. Access and refresh tokens are stored in the gateway's database and refreshed
automatically, so you only sign in once.

## Servers without automatic sign-in

A few servers, GitHub's among them, only accept apps that were registered with them by hand, so the gateway cannot
start a sign-in. The server's card says so. Add it with an access token instead:

```bash
mcp-orbit register --name github --url https://api.githubcopilot.com/mcp/ --bearer <your token>
```

In the dashboard, use the **Bearer token** field when you add the server.

## Running on a server

The provider redirects your browser to the gateway, so the gateway must know its public address. Set
`ORBIT_PUBLIC_URL` to the URL you open the dashboard on:

```bash
ORBIT_PUBLIC_URL=https://orbit.example.com mcp-orbit start --host 0.0.0.0
```

The redirect URL is `${ORBIT_PUBLIC_URL}/oauth/callback`.

## Servers with API keys

If a server takes a static key, pass it as a header and no sign-in is needed:

```bash
mcp-orbit register --name example --url https://example.com/mcp --bearer "$EXAMPLE_API_KEY"
```
