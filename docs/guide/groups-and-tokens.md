---
description: "Limit which MCP tools each agent sees with groups, and give each client its own revocable or expiring access token."
---

# Groups and tokens

## Groups

A group is a named subset of tools with its own endpoint. Use one per agent or team so each sees only what it needs.

```bash
# every tool from two servers
mcp-orbit group create support --servers zendesk,slack

# hand-picked tools
mcp-orbit group create notes --tools demo__create_note,demo__read_note
```

The group is served at `/groups/<name>/mcp`, and `/groups/<name>/mcp/discover` for discovery mode. Prompts and
resources are included for servers added as a whole.

## Turning tools off

A disabled tool disappears from every endpoint and cannot be called, without touching the upstream server:

```bash
mcp-orbit disable github__delete_repository
mcp-orbit enable github__delete_repository
```

Or use the switches on the **Tools** page.

## Auth

With no `ORBIT_ADMIN_TOKEN` set, the gateway is open to anyone who can reach its port. That is why it listens only on
`127.0.0.1` by default.

```bash
ORBIT_ADMIN_TOKEN="$(openssl rand -hex 24)" mcp-orbit start --host 0.0.0.0
```

With auth on:

- the admin token unlocks the dashboard, the REST API and every MCP endpoint,
- client tokens unlock the MCP endpoints only.

With auth off, client tokens are not checked: groups and expiry limit nobody. `token create` warns you about this.

## Client tokens

Create one token per client so you can see who called what and revoke them separately:

```bash
mcp-orbit token create cursor-laptop
mcp-orbit token create support-bot --group support   # can only reach /groups/support/mcp
```

The token is printed once. The gateway stores only its SHA-256 hash. The activity log shows the token name as the
client. It records which tool ran, but not its arguments or results.

## Expiring tokens

Give a token a lifetime with `--ttl` (or the **Expires** menu on the Tokens page):

```bash
mcp-orbit token create john --ttl 1h             # works for one hour
mcp-orbit token create ci-deploy --group ci --ttl 30m
```

Durations use `s`, `m`, `h`, `d` or `w` (for example `90s`, `8h`, `7d`), up to 366 days. After the time is up the
gateway answers that token with `401` and the message `token "john" expired at …`. The Tokens page marks it
**expired**, and the gateway deletes it a day later.

![Tokens page with expiring tokens](/tokens.png)

Expiring tokens suit CI jobs, scripts and temporary access for a teammate. Someone has to issue a new token when the
old one runs out, so for people who use the gateway every day a longer lifetime is usually easier.
