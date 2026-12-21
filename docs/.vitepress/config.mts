import { defineConfig } from "vitepress";

export default defineConfig({
  title: "mcp-orbit",
  description: "One MCP endpoint for all your MCP servers, with a discovery mode that keeps tool lists out of your agent's context window.",
  cleanUrls: true,
  lastUpdated: true,
  head: [["link", { rel: "icon", href: "/favicon.svg?v=3" }]],
  themeConfig: {
    logo: "/favicon.svg",
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Reference", link: "/reference/cli" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Getting started", link: "/guide/getting-started" },
          { text: "Import from your apps", link: "/guide/import" },
          { text: "Discovery mode", link: "/guide/discovery-mode" },
          { text: "Connect a client", link: "/guide/connect" },
          { text: "Groups and tokens", link: "/guide/groups-and-tokens" },
          { text: "Signing in to servers (OAuth)", link: "/guide/oauth" },
          { text: "Deploy", link: "/guide/deploy" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "CLI", link: "/reference/cli" },
          { text: "REST API", link: "/reference/rest-api" },
          { text: "Configuration", link: "/reference/configuration" },
        ],
      },
    ],
    search: { provider: "local" },
    footer: { message: "Released under the MIT License." },
  },
});
