# Contributing to mcp-orbit

Thanks for taking the time to help.

## Set up

```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
npm install
npm run build
npm test
```

Requires Node.js 22.13 or newer.

| Command | What it does |
| --- | --- |
| `npm run dev` | gateway with reload on `:8080` |
| `npm run dev:web` | dashboard with hot reload on `:5173` (proxies the API to `:8080`) |
| `npm run docs:dev` | docs site |
| `npm run build && npm test` | type-check, build and run the end-to-end tests |
| `npm run test:ui` | click through the dashboard in a browser (run `npx playwright install chromium` once, and build first) |

## Layout

| Path | |
| --- | --- |
| `src/` | gateway: MCP routing (`gateway.ts`), search (`catalog.ts`), upstream connections (`upstream.ts`), OAuth (`oauth.ts`), local config discovery (`discover.ts`), REST API (`app.ts`), CLI (`cli.ts`) |
| `web/` | dashboard (React + Vite) |
| `docs/` | documentation site (VitePress) |
| `test/` | end-to-end tests against a real gateway and the demo server in `examples/` |

## Pull requests

- Open an issue first for anything larger than a small fix, so we can agree on the approach.
- Keep each pull request to one change, and add or update a test in `test/` when behaviour changes.
- `npm run build && npm test` must pass. CI also runs the dashboard browser tests,
  builds the docs and the Docker image, and installs the packed npm package.
- Update the docs in `docs/` when you change a flag, endpoint or user-facing behaviour.
- Do not add new Markdown files at the repository root. User documentation goes in `docs/guide/` or `docs/reference/`,
  with a sidebar entry in `docs/.vitepress/config.mts`. Project files such as this one live in `.github/`.

## Writing docs

- Task-based help goes in `docs/guide/`. Exact commands, options and settings go in `docs/reference/`.
- Link between guide and reference pages instead of repeating details.
- Use short sentences and sentence case headings.
- Put commands, paths, environment variables and JSON keys in code formatting.
- Use placeholder tokens, hosts and server names in examples, never real ones.
- Give each page a `description` in its frontmatter. Search results and link previews use it.
- Run the commands you document, and check links with `npm run docs:build`.

## Releases

Add a line under **Unreleased** in `CHANGELOG.md` with each change, and leave the version in `package.json` alone.
Merging never publishes anything. A maintainer releases from **Actions → Release to npm → Run workflow** by picking
`patch`, `minor` or `major`. Tick **Preview only** to test it and see the notes without publishing.

## License of contributions

By submitting a contribution you agree that it is licensed under the project's [Apache License 2.0](../LICENSE).
