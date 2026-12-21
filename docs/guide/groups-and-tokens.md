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

## Client tokens

Create one token per client so you can see who called what and revoke them separately:

```bash
mcp-orbit token create cursor-laptop
mcp-orbit token create support-bot --group support   # can only reach /groups/support/mcp
```

The token is printed once. The gateway stores only its SHA-256 hash. The activity log shows the token name as the
client.
