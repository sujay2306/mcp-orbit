# Troubleshooting

This guide covers common setup, server, tool discovery, and dashboard problems in mcp-orbit.

## Before you start

1. Confirm that Node.js and npm are available with `node --version` and `npm --version`.
2. Install dependencies from the repository root with `npm install`.
3. Build the project with `npm run build` before starting the server from compiled output.
4. Keep the full terminal output. The first error usually identifies the missing file, port, or configuration value.

## The server does not start

- Check that the build completed without TypeScript errors.
- Confirm that the start command points to the built entry file named in the README.
- Make sure no other process is using the configured port.
- If you use Docker, check container logs and confirm that required environment variables are set.

## A downstream MCP server is not discovered

- Check the server name, command, arguments, and working directory in your mcp-orbit configuration.
- Start the downstream server on its own to confirm that it works outside mcp-orbit.
- Confirm that environment variables needed by the downstream server are passed through.
- Restart mcp-orbit after changing server configuration.

## Tools are missing or stale

- Refresh or restart the gateway after adding or removing a downstream server.
- Check whether the downstream server failed during startup or tool listing.
- Look for duplicate tool names across servers and rename or filter tools if your configuration supports it.
- Compare the tool list in the dashboard with the list returned by the downstream server directly.

## The dashboard does not load

- Confirm that the web or dashboard process is running and that you opened the correct local URL.
- Hard refresh the browser to clear stale assets after a rebuild.
- Check the browser console and server logs for failed API requests.
- If you changed ports, update both the server configuration and the dashboard configuration.

## Tests or builds fail

- Run the failing command from a clean checkout to see whether the failure exists without your changes.
- Reinstall dependencies if `node_modules` may be incomplete.
- Check the Node.js version against `package.json`.
- Run a single failing test first to get a shorter error.

## Reporting a problem

Open an issue with your operating system, Node.js version, the command you ran, relevant configuration with secrets removed, full logs, and steps to reproduce the problem.
