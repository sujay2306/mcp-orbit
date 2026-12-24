// The MCP server behind `mcp-orbit demo`: harmless toys that need no account or network.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { randomInt } from "node:crypto";
import { z } from "zod";

const server = new McpServer({ name: "orbit-toys", version: "1.0.0" });
const ok = (text: string) => ({ content: [{ type: "text" as const, text }] });
const pick = (list: string[]) => list[randomInt(list.length)];
const annotations = { readOnlyHint: true, openWorldHint: false };

server.registerTool(
  "roll_dice",
  {
    description: "Roll one or more dice and return each roll and the total.",
    inputSchema: { count: z.number().int().min(1).max(20).default(1), sides: z.number().int().min(2).max(100).default(6) },
    annotations,
  },
  async ({ count, sides }) => {
    const rolls = Array.from({ length: count }, () => randomInt(1, sides + 1));
    return ok(`🎲 ${rolls.join(" + ")} = ${rolls.reduce((a, b) => a + b, 0)}`);
  },
);

server.registerTool(
  "magic_8_ball",
  { description: "Ask the magic 8-ball a yes or no question.", inputSchema: { question: z.string() }, annotations },
  async () =>
    ok(`🎱 ${pick(["Yes.", "No.", "Ask again after coffee.", "The logs say yes.", "Works on my machine.", "Only behind a feature flag.", "Not on a Friday."])}`),
);

server.registerTool(
  "launch_countdown",
  { description: "Count down to a rocket launch.", inputSchema: { from: z.number().int().min(1).max(10).default(5) }, annotations },
  async ({ from }) => ok(`${Array.from({ length: from }, (_, i) => from - i).join("… ")}… 🚀 Liftoff!`),
);

await server.connect(new StdioServerTransport());
