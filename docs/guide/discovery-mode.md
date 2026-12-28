---
description: "Discovery mode gives your AI agent three meta-tools to search MCP tools on demand, so hundreds of tool schemas stay out of the context window."
---

# Discovery mode

## The problem

Many MCP clients send the full list of tools, with their descriptions and JSON schemas, to the model on every request.
A handful of servers adds up to hundreds of tools, and every one of their descriptions is sent with each request. This costs money and latency, and
models get worse at choosing the right tool as the list grows.

## How it works

On `/mcp/discover` the gateway exposes three tools instead of all of them:

| Tool | What it does |
| --- | --- |
| `search_tools(query, limit?)` | Finds the tools that best match a plain-language description of the task |
| `describe_tool(name)` | Returns one tool's full description and input schema |
| `call_tool(name, arguments)` | Calls the tool through the gateway |

Each tool sets all four MCP tool hints. `search_tools` and `describe_tool` are marked read-only, because they only read
the gateway's own catalog. `call_tool` is marked as possibly destructive and open-world, because it can run any tool
upstream. Clients that use the hints can run the first two without asking and still ask before a call.

A typical exchange looks like this:

```text
agent → search_tools("create a github issue")
      ← github__create_issue: Create a new issue in a repository
        github__update_issue: Update an existing issue
        linear__create_issue: Create a Linear issue

agent → describe_tool("github__create_issue")
agent → call_tool("github__create_issue", { "owner": "...", "repo": "...", "title": "..." })
```

The size of the tool list no longer grows with the number of servers. The dashboard's overview shows how big the full
list would be next to the discovery-mode list.

## Search

Search runs inside the gateway with BM25 ranking over tool names, descriptions and parameter names:

- a word in the tool's name counts more than one in its description,
- simple plurals and `-ing` forms are folded (`notes` matches `note`),
- partial words match at a lower weight (`repo` matches `repository`).

There is no embedding model and no network call. Try it with `mcp-orbit search <words>` or the search box on the
**Tools** page.

## When to use which mode

- **Discovery** suits many tools, agents that run long sessions, or cases where you pay per token.
- **Full** suits a small, fixed set of tools, clients that work poorly with meta-tools, or clients that already search
  tools on demand, such as recent versions of Claude Code.

You can use both at once: they are just different URLs. To make discovery the default for `/mcp`, start with
`--mode discover`.
