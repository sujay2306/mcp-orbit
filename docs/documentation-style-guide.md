# Documentation style guide

This guide keeps the mcp-orbit VitePress documentation clear for users who run MCP servers and contributors who extend the project.

## Put content in the right place

- Put task based help in `docs/guide/`.
- Put exact commands, options, and configuration in `docs/reference/`.
- Keep `docs/index.md` focused on what mcp-orbit does and where to start.
- Link between guide and reference pages instead of repeating details.

## Write for the reader

- State the required Node.js version, operating system, and MCP client where relevant.
- Use short sentences and sentence case headings.
- Define MCP server, tool, transport, and configuration terms on first use.
- Warn readers before a step starts a server, opens a port, or changes configuration.

## Commands and configuration

- Put commands, paths, environment variables, and JSON keys in code formatting.
- Show the expected output or health check after a setup command.
- Use placeholder tokens, hosts, and server names in examples.
- Note whether an example applies to Docker, a local install, or both.

## VitePress pages

- Give each page one clear purpose and a descriptive title.
- Update navigation when a page is added, renamed, or removed.
- Give images in `docs/public/` descriptive alternative text where they are used.
- Check internal links after moving a page.

## Review checklist

- Run the documented commands or examples where possible.
- Confirm that names match `package.json`, `server.json`, and `glama.json`.
- Check the changelog and contributing guide for related updates.
- Remove secrets and private server details from examples.
