import { defineConfig } from "vitepress";

export default defineConfig({
  title: "mcp-orbit",
  titleTemplate: ":title · mcp-orbit, the MCP gateway",
  description: "Self-hosted MCP gateway and proxy: one endpoint for all your MCP servers in Claude Code, Cursor, VS Code and Claude Desktop. Discovery mode keeps tools out of the context window.",
  lang: "en-US",
  sitemap: { hostname: "https://mcp-orbit-docs.vercel.app" },
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ["link", { rel: "icon", href: "/favicon.svg?v=3" }],
    ["meta", { name: "keywords", content: "MCP gateway, MCP proxy, MCP server, Model Context Protocol, Claude Code MCP, Cursor MCP, MCP aggregator, MCP hub, tool discovery, context window, self-hosted, OAuth, AI agents" }],
    ["meta", { name: "author", content: "Sujay KS" }],
    // Google Search Console: removing this un-verifies the site.
    ["meta", { name: "google-site-verification", content: "PyvGCs4SYyRJ4SanxV-MxyBcmiUBa5MmrcWeW14MyUc" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "mcp-orbit" }],
    ["meta", { property: "og:image", content: "https://mcp-orbit-docs.vercel.app/og.png" }],
    ["meta", { property: "og:image:width", content: "1280" }],
    ["meta", { property: "og:image:height", content: "640" }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { name: "twitter:image", content: "https://mcp-orbit-docs.vercel.app/og.png" }],
    [
      "script",
      { type: "application/ld+json" },
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "mcp-orbit",
        applicationCategory: "DeveloperApplication",
        operatingSystem: "macOS, Linux, Windows",
        description: "Self-hosted MCP gateway and proxy: one endpoint for all your MCP servers in Claude Code, Cursor, VS Code and Claude Desktop. Discovery mode keeps tools out of the context window.",
        url: "https://mcp-orbit-docs.vercel.app",
        downloadUrl: "https://www.npmjs.com/package/mcp-orbit-gateway",
        codeRepository: "https://github.com/sujay2306/mcp-orbit",
        license: "https://www.apache.org/licenses/LICENSE-2.0",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      }),
    ],
  ],
  // Per-page canonical URL, og:title, og:description and og:url.
  transformHead({ pageData }) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, "");
    const url = `https://mcp-orbit-docs.vercel.app/${path}`;
    const title = pageData.frontmatter.title ?? pageData.title ?? "mcp-orbit";
    const desc = pageData.frontmatter.description || pageData.description || "Self-hosted MCP gateway and proxy: one endpoint for all your MCP servers in Claude Code, Cursor, VS Code and Claude Desktop. Discovery mode keeps tools out of the context window.";
    return [
      ["link", { rel: "canonical", href: url }],
      ["meta", { property: "og:url", content: url }],
      ["meta", { property: "og:title", content: path ? `${title} · mcp-orbit` : "mcp-orbit: one MCP endpoint for all your MCP servers" }],
      ["meta", { property: "og:description", content: desc }],
      ["meta", { name: "twitter:title", content: path ? `${title} · mcp-orbit` : "mcp-orbit: one MCP endpoint for all your MCP servers" }],
      ["meta", { name: "twitter:description", content: desc }],
    ];
  },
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
          { text: "Troubleshooting", link: "/guide/troubleshooting" },
          { text: "FAQ", link: "/guide/faq" },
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
    socialLinks: [{ icon: "github", link: "https://github.com/sujay2306/mcp-orbit" }],
    search: { provider: "local" },
    footer: { message: "Released under the Apache License 2.0." },
  },
});
