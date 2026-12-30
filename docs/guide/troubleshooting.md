# Troubleshooting

Most people run mcp-orbit with `npx mcp-orbit-gateway start`, or with Docker. Building from source is contributor territory and lives in CONTRIBUTING.md. The `start` command serves both the gateway and the dashboard on the same port, so there is no separate dashboard process to check.

## Port already in use

If the default port is taken, start on another one:

```bash
npx mcp-orbit-gateway start --port 8081
```

Then set `ORBIT_URL` for CLI commands so they talk to the gateway on that port.

## My servers disappeared

The `orbit.db` database is created in the folder you start mcp-orbit from. If you start it from a different folder, you get a fresh database with none of your servers in it. Start from the same folder each time, or set `ORBIT_DB` to a full path so the location does not depend on where you run the command.

## Requests refused on a custom hostname

If you reach the gateway through a custom hostname and requests are refused, set `ORBIT_ALLOWED_HOSTS` to include that hostname, or turn auth on with `ORBIT_ADMIN_TOKEN`.

## 401 from a client

A 401 means auth is on. The client needs to send an `Authorization: Bearer <token>` header with a valid token.

## One server is offline

Run that server's command on its own, outside mcp-orbit, and fix whatever it complains about. Then reload just that server's tools:

```bash
mcp-orbit reconnect <name>
```

You do not need to restart the gateway when you add or remove a server in the dashboard, or with `register` and `deregister`. Only a changed `--config` file needs a restart. Tool names cannot clash across servers either, because each tool is prefixed with its server name, like `github__create_issue`.

## Still stuck

The full list of flags and environment variables is in the configuration and CLI reference pages. When you report a problem, include the command you ran, the first error in the terminal output, and your Node.js version, with tokens and secrets removed.
