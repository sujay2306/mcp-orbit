export const TOKEN_KEY = "orbit.adminToken";

export class Unauthorized extends Error {}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(`/api${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) throw new Unauthorized("unauthorized");
  if (res.status === 204) return null as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `${res.status} ${res.statusText}`);
  return data as T;
}

export interface Server {
  name: string;
  transport: "http" | "sse" | "stdio";
  description: string;
  url: string | null;
  command: string | null;
  args: string[];
  headers: Record<string, string>;
  env: Record<string, string>;
  status: "online" | "connecting" | "auth" | "error" | "offline";
  authUrl: string | null;
  error: string | null;
  serverInfo: { name: string; version: string } | null;
  connectedAt: string | null;
  counts: { tools: number; prompts: number; resources: number };
}

export interface ToolInfo {
  name: string;
  server: string;
  enabled: boolean;
  title: string | null;
  description: string;
  inputSchema: any;
  annotations: Record<string, any> | null;
  tokens: number;
  score: number | null;
}

export interface Group {
  name: string;
  description: string;
  tools: string[];
  servers: string[];
  toolCount: number;
  tokens: number;
}

export interface Token {
  id: string;
  name: string;
  group: string | null;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  expired: boolean;
}

export interface Call {
  id: number;
  ts: string;
  kind: string;
  target: string;
  server: string;
  durationMs: number;
  ok: boolean;
  error: string | null;
  client: string | null;
}

export interface Overview {
  version: string;
  authEnabled: boolean;
  defaultMode: "full" | "discover";
  servers: { total: number; online: number; error: number };
  tools: { total: number; enabled: number };
  prompts: number;
  resources: number;
  context: { fullTokens: number; discoverTokens: number; savedPct: number };
  calls: {
    total: number;
    errors: number;
    avgMs: number;
    series: { hour: string; calls: number; errors: number }[];
    top: { target: string; calls: number; avgMs: number }[];
  };
  /** Successful tool calls made by AI apps, ever. */
  appCalls: number;
  /** Which getting-started steps are done. */
  setup: { server: boolean; client: boolean; call: boolean; group: boolean };
  recent: Call[];
}
