---
description: "Common questions about mcp-orbit: supported MCP clients, how to run it, tokens and access, and what to check when a server does not appear."
---

# FAQ

## What is mcp-orbit?

mcp-orbit is a self-hosted MCP gateway. It puts your MCP servers behind one endpoint and a small set of tools, so each server does not fill your context window with its own tool definitions.

## Which clients does it work with?

Any MCP client that speaks Streamable HTTP. [Connect a client](/guide/connect) has the configuration for each one, because the format differs between them.

## How do I run it?

Follow [Getting started](/guide/getting-started) to run it with `npx`, or [Deploy](/guide/deploy) for Docker and a shared gateway.

## How are access and tokens handled?

mcp-orbit supports OAuth, groups and expiring tokens, with an activity log for reviewing use. See [Groups and tokens](/guide/groups-and-tokens) and [Signing in to servers (OAuth)](/guide/oauth). Never share a live token in an issue or screenshot.

## A server does not appear in my client. What should I check?

Confirm that the gateway is running, that the client points at the gateway endpoint rather than an individual server and that your token has not expired. Restart the client after changing its MCP configuration.

## Where should I report a bug?

Open a [GitHub issue](https://github.com/sujay2306/mcp-orbit/issues) with your operating system, how you run mcp-orbit, the client you use and the relevant log output. Remove tokens, keys and private server details before posting.

## How can I contribute?

Read the [contributing guide](https://github.com/sujay2306/mcp-orbit/blob/main/.github/CONTRIBUTING.md) first. Keep pull requests focused, explain how you tested the change and link the related issue where there is one.
