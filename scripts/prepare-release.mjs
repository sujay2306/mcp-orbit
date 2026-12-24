// Prepares a release: bumps the version, updates server.json, dates the "Unreleased" notes and writes them to a file for the GitHub release.
//   node scripts/prepare-release.mjs patch|minor|major|retry [notes-file]
// "retry" keeps the version, for when an earlier release stopped before reaching npm.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const [kind, notesFile] = process.argv.slice(2);
if (!["patch", "minor", "major", "retry"].includes(kind)) throw new Error(`expected patch, minor, major or retry, got "${kind}"`);

const REPO = "https://github.com/sujay2306/mcp-orbit";
const version = () => JSON.parse(readFileSync("package.json", "utf8")).version;
const old = version();
let log = readFileSync("CHANGELOG.md", "utf8");

if (kind !== "retry") {
  execFileSync("npm", ["version", kind, "--no-git-tag-version"], { stdio: "ignore" });
  const next = version();
  const found = log.match(/^## \[Unreleased\]\n([\s\S]*?)(?=^## \[)/m);
  if (!found) throw new Error("CHANGELOG.md has no Unreleased section");
  const notes = found[1].trim() || "### Changed\n- Maintenance release.";
  const date = new Date().toISOString().slice(0, 10);
  log = log.replace(found[0], () => `## [Unreleased]\n\n## [${next}] - ${date}\n\n${notes}\n\n`);
  log = log.replace(/^\[\d/m, (m) => `[${next}]: ${REPO}/compare/v${old}...v${next}\n${m}`);
  writeFileSync("CHANGELOG.md", log);
  const server = JSON.parse(readFileSync("server.json", "utf8"));
  server.version = next;
  for (const p of server.packages) p.version = next;
  writeFileSync("server.json", JSON.stringify(server, null, 2) + "\n");
}

const current = version();
const start = log.indexOf(`## [${current}]`);
const section = start < 0 ? "" : log.slice(log.indexOf("\n", start), log.indexOf("\n## [", start + 1)).trim();
if (notesFile) writeFileSync(notesFile, `${section}\n\nInstall: \`npx mcp-orbit-gateway@${current} start\`\n`);
console.log(current);
