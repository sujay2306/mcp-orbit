---
description: "REST API reference for the mcp-orbit MCP gateway: servers, tools, groups, tokens, activity and MCP endpoints."
---

# REST API

Everything the dashboard does goes through this API. All paths are under `/api`. When auth is on, send
`Authorization: Bearer <admin token>`. Requests with a body must use `Content-Type: application/json`.

## Overview

| Method | Path | |
| --- | --- | --- |
| GET | `/health` | `{ ok, version }` |
| GET | `/overview` | counts, context sizes, 24h call stats, recent calls, `setup` (checklist steps done) and `appCalls` (successful tool calls from AI apps) |

## Servers

| Method | Path | Body |
| --- | --- | --- |
| GET | `/servers` | |
| POST | `/servers` | `{ name, url?, transport?, bearerToken?, headers?, command?, args?, env?, cwd?, description? }` |
| POST | `/import` | an `mcpServers` object |
| DELETE | `/servers/:name` | |
| POST | `/servers/:name/reconnect` | |
| POST | `/servers/:name/authorize` | starts OAuth; returns `{ authUrl }` to open |
| GET | `/discover/local` | servers found in local app configs |
| POST | `/discover/local/import` | `{ ids: string[] }` |
| GET | `/discover/connectors` | claude.ai connectors Claude Code has seen, each `available`, `unknown` or `claude-only` |
| POST | `/discover/connectors/import` | `{ ids: string[] }`; only `available` ones are added |

Header and env values are never returned, only their names.

## Tools

| Method | Path | |
| --- | --- | --- |
| GET | `/tools?q=` | all tools; with `q`, ranked by search |
| PATCH | `/tools/:name` | `{ "enabled": boolean }` |
| POST | `/tools/:name/invoke` | `{ "arguments": {} }` → `{ durationMs, result }` |
| GET | `/search?q=&group=&limit=` | discovery search |
| GET | `/prompts`, `/resources` | |

## Groups, tokens, calls

| Method | Path | |
| --- | --- | --- |
| GET / POST | `/groups` | `{ name, description?, servers?, tools? }` |
| DELETE | `/groups/:name` | |
| GET / POST | `/tokens` | `{ name, group?, ttl? }` → `{ token, record, enforced }`; `enforced` is `false` when auth is off and tokens are not checked; `ttl` like `"1h"`, `"30m"`, `"7d"` or seconds |
| DELETE | `/tokens/:id` | |
| GET | `/calls?limit=` | newest first, up to 1000 |
| GET | `/calls/export?format=csv\|json&limit=` | the call log as a CSV download or JSON array with `id, time, client, server, tool, duration_ms, ok, error` per call, newest first, up to 1000; unknown formats get a 400 |

## MCP endpoints

| Path | |
| --- | --- |
| `/mcp` | default mode |
| `/mcp/full`, `/mcp/discover` | explicit mode |
| `/groups/:group/mcp`, `/groups/:group/mcp/:mode` | one group |
| `/oauth/callback` | OAuth redirect target for upstream sign-in |

The MCP endpoints are stateless Streamable HTTP (POST, JSON responses).
