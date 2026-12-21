#!/usr/bin/env node
// A tiny stdio MCP server with a handful of tools, used for demos and tests.
//   mcp-orbit register --name demo --command node -- examples/demo-server.mjs
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "orbit-demo", version: "1.0.0" });
const notes = new Map();
const ok = (text) => ({ content: [{ type: "text", text }] });

server.registerTool(
  "add",
  { description: "Add two numbers and return the sum.", inputSchema: { a: z.number(), b: z.number() } },
  async ({ a, b }) => ok(String(a + b)),
);
server.registerTool(
  "convert_temperature",
  {
    description: "Convert a temperature between celsius and fahrenheit.",
    inputSchema: { value: z.number(), to: z.enum(["celsius", "fahrenheit"]).describe("Target unit") },
  },
  async ({ value, to }) => ok(to === "fahrenheit" ? `${(value * 9) / 5 + 32}°F` : `${(((value - 32) * 5) / 9).toFixed(1)}°C`),
);
server.registerTool(
  "create_note",
  { description: "Save a short text note under a title.", inputSchema: { title: z.string(), body: z.string() } },
  async ({ title, body }) => (notes.set(title, body), ok(`saved note "${title}"`)),
);
server.registerTool(
  "list_notes",
  { description: "List the titles of all saved notes.", inputSchema: {} },
  async () => ok([...notes.keys()].join("\n") || "(no notes)"),
);
server.registerTool(
  "read_note",
  { description: "Read a saved note by its title.", inputSchema: { title: z.string() } },
  async ({ title }) => (notes.has(title) ? ok(notes.get(title)) : { ...ok(`no note "${title}"`), isError: true }),
);
server.registerTool(
  "generate_uuid",
  { description: "Generate a random UUID v4 identifier.", inputSchema: {} },
  async () => ok(crypto.randomUUID()),
);
server.registerTool(
  "word_count",
  { description: "Count words and characters in a piece of text.", inputSchema: { text: z.string() } },
  async ({ text }) => ok(`${text.trim().split(/\s+/).filter(Boolean).length} words, ${text.length} chars`),
);
server.registerTool(
  "slow_echo",
  { description: "Echo text back after a delay, useful for testing latency.", inputSchema: { text: z.string(), ms: z.number().default(300) } },
  async ({ text, ms }) => (await new Promise((r) => setTimeout(r, ms)), ok(text)),
);

server.registerPrompt(
  "summarize",
  { description: "Ask the model to summarize some text.", argsSchema: { text: z.string() } },
  ({ text }) => ({ messages: [{ role: "user", content: { type: "text", text: `Summarize this:\n\n${text}` } }] }),
);

server.registerResource("readme", "demo://readme", { description: "About the demo server", mimeType: "text/plain" }, async (uri) => ({
  contents: [{ uri: uri.href, text: "This is the mcp-orbit demo server." }],
}));

await server.connect(new StdioServerTransport());
