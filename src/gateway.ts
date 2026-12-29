import { readFileSync } from "node:fs";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
  McpError,
  ErrorCode,
  type CallToolResult,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import type { GroupRecord, Store } from "./db.js";
import { buildSearchIndex, catalog, exposedTool, searchTools, type CatalogTool, type SearchIndex } from "./catalog.js";
import { SEP, splitName, type UpstreamManager } from "./upstream.js";

export type Mode = "full" | "discover";

export interface GatewayContext {
  mode: Mode;
  group: GroupRecord | null;
  client: string | null;
}

/** Read from package.json so the CLI, /api/health and the MCP handshake always match the published version. */
export const VERSION: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

export const META_TOOLS: Tool[] = [
  {
    name: "search_tools",
    description:
      "Search every tool available through this gateway. Use this first to find the right tool for a task: " +
      "describe what you want to do in plain words (e.g. 'create a github issue', 'query postgres'). " +
      "Returns the best matching tool names with short descriptions, best match first, or a message saying nothing matched. " +
      "It only searches and never runs a tool. If nothing fits, try again with different words.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What you want to do, in plain words, e.g. 'list open pull requests'." },
        limit: { type: "integer", minimum: 1, maximum: 25, default: 8, description: "Max results to return." },
      },
      required: ["query"],
    },
    annotations: { title: "Search tools", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "describe_tool",
    description:
      "Get the full description and JSON input schema of one tool returned by search_tools. Use this before call_tool " +
      "when you don't already know the tool's arguments. It only reads the definition and never runs the tool. " +
      "Returns an error if the name is unknown or not available to you.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "Exact tool name, e.g. github__create_issue." } },
      required: ["name"],
    },
    annotations: { title: "Describe tool", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "call_tool",
    description:
      "Run a tool found with search_tools and return its result. Pass its exact name and arguments matching its input " +
      "schema (see describe_tool). Effects depend on the tool: it may change or delete data in the connected service, " +
      "so check what it does first. Each call to an available tool is recorded in the gateway's activity log. " +
      "Returns an error if the tool is not available or the call fails.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Exact tool name, e.g. github__create_issue." },
        arguments: { type: "object", description: "Arguments for the tool, matching its input schema. Leave out if it takes none." },
      },
      required: ["name"],
    },
    annotations: { title: "Call tool", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  },
];

const text = (t: string, isError = false): CallToolResult => ({ content: [{ type: "text", text: t }], isError });
const MAX_SEARCH_INDEXES = 32;
const DASHBOARD = Symbol("dashboard");

interface CachedIndex {
  index: SearchIndex;
  membership: Pick<GroupRecord, "tools" | "servers"> | null;
}

function sameMembers(a: string[], b: string[]) {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}

export class Gateway {
  private indexes = new Map<string | null | symbol, CachedIndex>();

  constructor(
    private manager: UpstreamManager,
    private store: Store,
  ) {
    manager.onChange(() => this.indexes.clear());
    store.onCatalogChange((group) => {
      if (group === undefined) this.indexes.clear();
      else this.indexes.delete(group);
    });
  }

  // The dashboard includes disabled tools. Never share its index with MCP clients.
  searchIndex(scope: GroupRecord | null | "dashboard"): SearchIndex {
    const key = scope === "dashboard" ? DASHBOARD : scope?.name ?? null;
    const group = scope === "dashboard" ? null : scope;
    let cached = this.indexes.get(key);
    // An in-flight request can populate the cache with an older group after invalidation.
    const matches = !group || (cached?.membership &&
      sameMembers(cached.membership.tools, group.tools) &&
      sameMembers(cached.membership.servers, group.servers));
    // Refresh insertion order on a hit or replacement before considering eviction.
    this.indexes.delete(key);
    if (!cached || !matches) {
      const tools = scope === "dashboard" ? catalog(this.manager, this.store) : this.tools(scope);
      cached = {
        index: buildSearchIndex(tools),
        membership: group ? { tools: group.tools.slice(), servers: group.servers.slice() } : null,
      };
      if (this.indexes.size >= MAX_SEARCH_INDEXES) this.indexes.delete(this.indexes.keys().next().value!);
    }
    this.indexes.set(key, cached);
    return cached.index;
  }

  search(group: GroupRecord | null, query: string, limit: number) {
    return searchTools(this.searchIndex(group), query, limit);
  }

  tools(group: GroupRecord | null): CatalogTool[] {
    return catalog(this.manager, this.store, { group }).filter((c) => c.enabled);
  }

  /** Routes one tool call to its upstream server and records it in the call log. */
  async callTool(qualified: string, args: Record<string, unknown>, ctx: GatewayContext): Promise<CallToolResult> {
    const target = this.tools(ctx.group).find((c) => c.qualified === qualified);
    if (!target) {
      return text(`Tool "${qualified}" is not available. Use search_tools to find available tools.`, true);
    }
    const parts = splitName(qualified)!;
    const started = performance.now();
    try {
      const result = (await this.manager.request(parts.server, (client) =>
        client.callTool({ name: parts.name, arguments: args }),
      )) as CallToolResult;
      this.store.logCall({
        kind: "tool",
        target: qualified,
        server: parts.server,
        durationMs: performance.now() - started,
        ok: !result.isError,
        error: result.isError ? firstText(result) : null,
        client: ctx.client,
      });
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.store.logCall({
        kind: "tool",
        target: qualified,
        server: parts.server,
        durationMs: performance.now() - started,
        ok: false,
        error: msg,
        client: ctx.client,
      });
      return text(`Error calling ${qualified}: ${msg}`, true);
    }
  }

  /** Builds a fresh MCP server for one request (the gateway runs stateless). */
  createServer(ctx: GatewayContext): Server {
    const server = new Server(
      { name: "mcp-orbit", version: VERSION },
      {
        capabilities: { tools: {}, prompts: {}, resources: {} },
        instructions:
          ctx.mode === "discover"
            ? "This gateway exposes many tools through three meta-tools. Call search_tools with what you want to do, " +
              "optionally describe_tool to see a tool's schema, then call_tool to run it."
            : undefined,
      },
    );

    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: ctx.mode === "discover" ? META_TOOLS : this.tools(ctx.group).map(exposedTool),
    }));

    server.setRequestHandler(CallToolRequestSchema, async (req) => {
      const { name } = req.params;
      const args = (req.params.arguments ?? {}) as Record<string, any>;
      if (ctx.mode === "discover") {
        if (name === "search_tools") {
          const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 25);
          const hits = this.search(ctx.group, String(args.query ?? ""), limit);
          if (hits.length === 0) return text("No matching tools. Try different words.");
          return text(
            hits.map((h) => `- ${h.qualified}: ${truncate(h.description, 200)}`).join("\n") +
              "\n\nUse describe_tool for the input schema, then call_tool.",
          );
        }
        if (name === "describe_tool") {
          const t = this.tools(ctx.group).find((c) => c.qualified === args.name);
          if (!t) return text(`Unknown tool "${args.name}". Use search_tools first.`, true);
          return text(JSON.stringify(exposedTool(t), null, 2));
        }
        if (name === "call_tool") {
          return this.callTool(String(args.name ?? ""), (args.arguments ?? {}) as Record<string, unknown>, ctx);
        }
      }
      return this.callTool(name, args, ctx);
    });

    server.setRequestHandler(ListPromptsRequestSchema, async () => ({
      prompts: this.manager
        .all()
        .filter((u) => !ctx.group || ctx.group.servers.includes(u.record.name))
        .flatMap((u) => u.prompts.map((p) => ({ ...p, name: `${u.record.name}${SEP}${p.name}` }))),
    }));

    server.setRequestHandler(GetPromptRequestSchema, async (req) => {
      const parts = splitName(req.params.name);
      if (!parts || (ctx.group && !ctx.group.servers.includes(parts.server))) {
        throw new McpError(ErrorCode.InvalidParams, `Unknown prompt: ${req.params.name}`);
      }
      const started = performance.now();
      try {
        const r = await this.manager.request(parts.server, (client) =>
          client.getPrompt({ name: parts.name, arguments: req.params.arguments }),
        );
        this.store.logCall({ kind: "prompt", target: req.params.name, server: parts.server, durationMs: performance.now() - started, ok: true, error: null, client: ctx.client });
        return r;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.store.logCall({ kind: "prompt", target: req.params.name, server: parts.server, durationMs: performance.now() - started, ok: false, error: msg, client: ctx.client });
        throw e;
      }
    });

    server.setRequestHandler(ListResourcesRequestSchema, async () => ({
      resources: this.manager
        .all()
        .filter((u) => !ctx.group || ctx.group.servers.includes(u.record.name))
        .flatMap((u) => u.resources),
    }));

    server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
      const owner = this.manager
        .all()
        .filter((u) => !ctx.group || ctx.group.servers.includes(u.record.name))
        .find((u) => u.resources.some((r) => r.uri === req.params.uri));
      if (!owner) throw new McpError(ErrorCode.InvalidParams, `Unknown resource: ${req.params.uri}`);
      const started = performance.now();
      try {
        const r = await this.manager.request(owner.record.name, (client) => client.readResource({ uri: req.params.uri }));
        this.store.logCall({ kind: "resource", target: req.params.uri, server: owner.record.name, durationMs: performance.now() - started, ok: true, error: null, client: ctx.client });
        return r;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.store.logCall({ kind: "resource", target: req.params.uri, server: owner.record.name, durationMs: performance.now() - started, ok: false, error: msg, client: ctx.client });
        throw e;
      }
    });

    return server;
  }
}

function truncate(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 1) + "…" : one;
}

function firstText(r: CallToolResult): string | null {
  const t = r.content?.find((c) => c.type === "text") as { text?: string } | undefined;
  return t?.text ? truncate(t.text, 300) : null;
}
