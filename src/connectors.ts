/**
 * Connectors people add on claude.ai live in their Claude account, not in a config file, so the import cannot copy
 * them. Claude Code does record their names locally. This list maps those names to each vendor's public MCP server,
 * so they can be added here with one click and a sign-in.
 */

export interface KnownConnector {
  /** Display name, as claude.ai shows it without the "claude.ai " prefix. */
  name: string;
  /** Other spellings of the name, lower case. */
  aliases: string[];
  /** The vendor's public MCP endpoint, or null when the connector only exists inside Claude. */
  url: string | null;
  transport: "http" | "sse";
}

export const CONNECTORS: KnownConnector[] = [
  { name: "Airtable", aliases: [], url: "https://mcp.airtable.com/mcp", transport: "http" },
  { name: "Asana", aliases: [], url: "https://mcp.asana.com/v2/mcp", transport: "http" },
  { name: "Atlassian", aliases: ["atlassian mcp", "atlassian rovo", "atlassian rovo mcp", "atlassian rovo 2"], url: "https://mcp.atlassian.com/v2/mcp", transport: "http" },
  // Needs MCP turned on by a Box admin.
  { name: "Box", aliases: [], url: "https://mcp.box.com", transport: "http" },
  { name: "Canva", aliases: [], url: "https://mcp.canva.com/mcp", transport: "http" },
  { name: "ClickUp", aliases: [], url: "https://mcp.clickup.com/mcp", transport: "http" },
  {
    name: "Cloudflare",
    aliases: ["cloudflare developer platform"],
    url: "https://mcp.cloudflare.com/mcp",
    transport: "http",
  },
  // US1 site. Other Datadog sites have their own host, such as mcp.datadoghq.eu or mcp.us5.datadoghq.com.
  { name: "Datadog", aliases: [], url: "https://mcp.datadoghq.com/v1/mcp", transport: "http" },
  { name: "Egnyte", aliases: [], url: "https://mcp-server.egnyte.com/mcp", transport: "http" },
  { name: "Exa", aliases: [], url: "https://mcp.exa.ai/mcp", transport: "http" },
  { name: "Figma", aliases: [], url: "https://mcp.figma.com/mcp", transport: "http" },
  { name: "Fireflies", aliases: ["fireflies.ai"], url: "https://api.fireflies.ai/mcp", transport: "http" },
  { name: "GitHub", aliases: [], url: "https://api.githubcopilot.com/mcp/", transport: "http" },
  { name: "Globalping", aliases: [], url: "https://mcp.globalping.dev/mcp", transport: "http" },
  { name: "Granola", aliases: [], url: "https://mcp.granola.ai/mcp", transport: "http" },
  // Sign-in needs OAuth credentials from a connector made in the HubSpot account.
  { name: "HubSpot", aliases: [], url: "https://mcp.hubspot.com", transport: "http" },
  { name: "Hugging Face", aliases: [], url: "https://huggingface.co/mcp", transport: "http" },
  // US workspaces. EU workspaces use mcp.eu.intercom.com.
  { name: "Intercom", aliases: [], url: "https://mcp.intercom.com/mcp", transport: "http" },
  { name: "Jam", aliases: [], url: "https://mcp.jam.dev/mcp", transport: "http" },
  { name: "Linear", aliases: [], url: "https://mcp.linear.app/mcp", transport: "http" },
  { name: "Mem", aliases: ["mem.ai"], url: "https://mcp.mem.ai/mcp", transport: "http" },
  // The trailing slash matters: /mcp redirects to /mcp/.
  { name: "Mem0", aliases: ["mem0.ai"], url: "https://mcp.mem0.ai/mcp/", transport: "http" },
  // US data residency.
  { name: "Mixpanel", aliases: [], url: "https://mcp.mixpanel.com/mcp", transport: "http" },
  { name: "Mixpanel India", aliases: ["mixpanel in"], url: "https://mcp-in.mixpanel.com/mcp", transport: "http" },
  { name: "monday.com", aliases: ["monday"], url: "https://mcp.monday.com/mcp", transport: "http" },
  { name: "Neon", aliases: [], url: "https://mcp.neon.tech/mcp", transport: "http" },
  { name: "Netlify", aliases: [], url: "https://mcp.netlify.com/mcp", transport: "http" },
  { name: "Notion", aliases: [], url: "https://mcp.notion.com/mcp", transport: "http" },
  // PayPal also documents /http, but that path answered 404 when checked.
  { name: "PayPal", aliases: [], url: "https://mcp.paypal.com/sse", transport: "sse" },
  { name: "Sentry", aliases: [], url: "https://mcp.sentry.dev/mcp", transport: "http" },
  // Only works for a registered Slack app; Slack does not let clients register themselves.
  { name: "Slack", aliases: [], url: "https://mcp.slack.com/mcp", transport: "http" },
  { name: "Square", aliases: [], url: "https://mcp.squareup.com/mcp", transport: "http" },
  { name: "Stripe", aliases: [], url: "https://mcp.stripe.com", transport: "http" },
  { name: "Stytch", aliases: [], url: "https://mcp.stytch.dev/mcp", transport: "http" },
  { name: "Supabase", aliases: [], url: "https://mcp.supabase.com/mcp", transport: "http" },
  { name: "Vercel", aliases: [], url: "https://mcp.vercel.com", transport: "http" },
  // EU workspaces use mcp.eu.webflow.com.
  { name: "Webflow", aliases: [], url: "https://mcp.webflow.com/mcp", transport: "http" },
  { name: "Wix", aliases: [], url: "https://mcp.wix.com/mcp", transport: "http" },
  { name: "Zapier", aliases: [], url: "https://mcp.zapier.com/api/v1/connect", transport: "http" },

  // These run inside Claude only. There is no public endpoint to point at.
  { name: "Claude Data", aliases: [], url: null, transport: "http" },
  { name: "Claude Docs", aliases: [], url: null, transport: "http" },
  { name: "Gmail", aliases: [], url: null, transport: "http" },
  { name: "Google Calendar", aliases: [], url: null, transport: "http" },
  { name: "Google Docs", aliases: [], url: null, transport: "http" },
  { name: "Google Drive", aliases: [], url: null, transport: "http" },
  { name: "Google Sheets", aliases: [], url: null, transport: "http" },
  { name: "Google Slides", aliases: [], url: null, transport: "http" },
  { name: "Meetings", aliases: [], url: null, transport: "http" },
];

const key = (s: string) => s.toLowerCase().replace(/^claude\.ai\s+/, "").replace(/[^a-z0-9]+/g, "");

/** Finds the entry for a name such as "claude.ai Linear". */
export function matchConnector(claudeName: string): KnownConnector | undefined {
  const k = key(claudeName);
  return CONNECTORS.find((c) => key(c.name) === k || c.aliases.some((a) => key(a) === k));
}
