import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import type { GroupRecord, Store } from "./db.js";
import { SEP, type UpstreamManager } from "./upstream.js";

export interface CatalogTool {
  qualified: string;
  server: string;
  enabled: boolean;
  tool: Tool;
}

export interface Scope {
  group: GroupRecord | null;
}

function inGroup(group: GroupRecord | null, qualified: string, server: string) {
  if (!group) return true;
  return group.servers.includes(server) || group.tools.includes(qualified);
}

/** Every tool from every online upstream, namespaced as `server__tool`. */
export function catalog(manager: UpstreamManager, store: Store, scope: Scope = { group: null }): CatalogTool[] {
  const disabled = store.disabledTools();
  const out: CatalogTool[] = [];
  for (const u of manager.all()) {
    for (const t of u.tools) {
      const qualified = `${u.record.name}${SEP}${t.name}`;
      if (!inGroup(scope.group, qualified, u.record.name)) continue;
      out.push({ qualified, server: u.record.name, enabled: !disabled.has(qualified), tool: t });
    }
  }
  return out;
}

export function exposedTool(c: CatalogTool): Tool {
  return { ...c.tool, name: c.qualified, description: c.tool.description ?? "" };
}

/** Rough token estimate (~4 chars per token) of what a client receives from tools/list. */
export function estimateTokens(tools: Tool[]): number {
  return Math.ceil(JSON.stringify(tools).length / 4);
}

// ---------------------------------------------------------------------------
// Search: BM25 over tool name, description and parameter names/descriptions.
// ---------------------------------------------------------------------------

const STOP = new Set("a an and are as at be by for from has in is it of on or that the this to was with you your".split(" "));

export function tokenize(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

function stem(t: string) {
  if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 4 && t.endsWith("ing")) return t.slice(0, -3);
  if (t.length > 3 && t.endsWith("es") && !t.endsWith("ses")) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
  return t;
}

function docText(c: CatalogTool): { name: string[]; body: string[] } {
  const props = (c.tool.inputSchema?.properties ?? {}) as Record<string, { description?: string }>;
  const params = Object.entries(props)
    .map(([k, v]) => `${k} ${v?.description ?? ""}`)
    .join(" ");
  return {
    name: tokenize(`${c.server} ${c.tool.name} ${c.tool.title ?? ""} ${c.tool.annotations?.title ?? ""}`),
    body: tokenize(`${c.tool.description ?? ""} ${params}`),
  };
}

export interface SearchHit {
  qualified: string;
  score: number;
  description: string;
}

/** Compute BM25 statistics once for exactly the tools visible in this scope. */
export function buildSearchIndex(tools: CatalogTool[]) {
  // Name tokens count triple: a match in the tool's name is a much stronger signal.
  const docs = tools.map((c) => {
    const { name, body } = docText(c);
    const terms = [...name, ...name, ...name, ...body];
    const tf = new Map<string, number>();
    for (const t of terms) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { c, tf, len: terms.length };
  });
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / (docs.length || 1);
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  return { tools, docs, avgLen, df };
}

export type SearchIndex = ReturnType<typeof buildSearchIndex>;

export function searchTools(index: SearchIndex, query: string, limit = 8): SearchHit[] {
  const { docs, avgLen, df } = index;
  const q = [...new Set(tokenize(query))];
  if (q.length === 0 || docs.length === 0) return [];

  const k1 = 1.2;
  const b = 0.75;
  const N = docs.length;
  const hits: SearchHit[] = [];
  for (const d of docs) {
    let score = 0;
    for (const term of q) {
      // Allow prefix matches ("repo" → "repository") at a discount.
      let f = d.tf.get(term) ?? 0;
      let weight = 1;
      if (f === 0 && term.length >= 3) {
        for (const [t, n] of d.tf) if (t.startsWith(term) || term.startsWith(t) && t.length >= 4) f += n;
        weight = 0.6;
      }
      if (f === 0) continue;
      const n = df.get(term) ?? 1;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += weight * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avgLen)));
    }
    if (score > 0) {
      hits.push({ qualified: d.c.qualified, score: Math.round(score * 100) / 100, description: d.c.tool.description ?? "" });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
