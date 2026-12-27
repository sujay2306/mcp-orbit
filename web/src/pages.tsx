import { useMemo, useState } from "react";
import { api, type Call, type Group, type Overview, type Server, type Token, type ToolInfo } from "./api";
import { Icon } from "./icons";
import { backToSetup, Setup } from "./setup";
import { useSignIn } from "./signin";
import { Code, Drawer, Empty, Modal, ToolName, fmt, useData, useToast } from "./ui";

const origin = window.location.origin;

// =================================================================== Overview
export function OverviewPage({ go }: { go: (p: string) => void }) {
  const [importing, setImporting] = useState(false);
  const { data: o, reload } = useData(() => api<Overview>("GET", "/overview"), [], 2000);
  const fresh = useFreshLocal(o?.servers.total);
  if (!o) return <Loading />;

  const hours = lastHours(o.calls.series, 24);
  const max = Math.max(1, ...hours.map((h) => h.calls));
  const errRate = o.calls.total ? ((o.calls.errors / o.calls.total) * 100).toFixed(1) : "0.0";
  const fullW = 100;
  const discW = o.context.fullTokens ? Math.max(2, (o.context.discoverTokens / o.context.fullTokens) * 100) : 100;
  const disabled = o.tools.total - o.tools.enabled;
  const toolsSub = [
    disabled ? `${disabled} disabled` : null,
    `${o.prompts} ${o.prompts === 1 ? "prompt" : "prompts"}`,
    `${o.resources} ${o.resources === 1 ? "resource" : "resources"}`,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <Head title="Overview" sub="Everything flowing through your gateway.">
        <a className="btn" href="#/connect"><Icon.connect /> Connect a client</a>
      </Head>
      <Setup o={o} onImport={() => setImporting(true)} />
      {o.servers.total > 0 && <ImportBanner fresh={fresh} onImport={() => setImporting(true)} />}
      {importing && <ImportLocal onClose={() => setImporting(false)} onDone={() => (setImporting(false), reload())} />}

      <div className="grid g4">
        <Stat label="Servers online" value={`${o.servers.online}/${o.servers.total}`} sub={o.servers.total - o.servers.online ? `${o.servers.total - o.servers.online} need attention` : "all healthy"} icon={Icon.servers} tint="blue" />
        <Stat label="Tools exposed" value={fmt.n(o.tools.enabled)} sub={toolsSub} icon={Icon.tools} tint="violet" />
        <Stat label="Calls · 24h" value={fmt.n(o.calls.total)} sub={`${errRate}% errors`} icon={Icon.activity} tint="green" />
        <Stat label="Avg latency" value={`${o.calls.avgMs}ms`} sub="tool round-trip" icon={Icon.refresh} tint="amber" />
      </div>

      <div className="card card-pad mt">
        <h3 style={{ margin: "0 0 14px" }}>Context cost per request</h3>
        <div className="ctx">
          <div className="rows">
            <span className="muted">Full tool list</span>
            <div className="meter neutral"><div style={{ width: `${fullW}%` }} /></div>
            <span className="mono" style={{ textAlign: "right", whiteSpace: "nowrap" }}>~{fmt.n(o.context.fullTokens)} tok</span>
            <span className="muted">Discovery mode</span>
            <div className="meter"><div style={{ width: `${discW}%` }} /></div>
            <span className="mono" style={{ textAlign: "right", whiteSpace: "nowrap" }}>~{fmt.n(o.context.discoverTokens)} tok</span>
          </div>
          <div>
            <div className="num">{o.context.savedPct}% smaller</div>
            <div className="faint fs-xs">
              <code>/mcp/discover</code> sends 3 meta-tools instead of {o.tools.enabled}. Token counts are estimates.
            </div>
          </div>
        </div>
      </div>

      <div className="grid g2 mt">
        <div className="card card-pad">
          <div className="row between" style={{ marginBottom: 12 }}><h3 style={{ margin: 0 }}>Calls, last 24 hours</h3><span className="faint row fs-xs" style={{ gap: 6 }}><span className="dot" style={{ background: "var(--red)" }} /> errors</span></div>
          <div className="bars">
            {hours.map((h) => (
              <div key={h.hour} className={`bar ${h.calls ? "has" : ""}`} style={{ height: `${(h.calls / max) * 100}%` }} title={`${h.hour}:00 — ${h.calls} calls, ${h.errors} errors`}>
                {h.errors > 0 && <div className="e" style={{ height: `${(h.errors / h.calls) * 100}%` }} />}
              </div>
            ))}
          </div>
          <div className="axis"><span>-24h</span><span>-12h</span><span>now</span></div>
        </div>
        <div className="card card-pad">
          <h3>Most used tools</h3>
          {o.calls.top.length === 0 && <div className="faint">No calls yet.</div>}
          {o.calls.top.map((t) => (
            <div key={t.target} style={{ marginBottom: 12 }}>
              <div className="row between" style={{ marginBottom: 5 }}>
                <span className="ellipsis"><ToolName name={t.target} /></span>
                <span className="faint mono">{t.calls} · {t.avgMs}ms</span>
              </div>
              <div className="meter"><div style={{ width: `${(t.calls / o.calls.top[0].calls) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card mt">
        <div className="section-title">
          <h3>Recent calls</h3>
          <button className="btn ghost sm" onClick={() => go("activity")}>View all →</button>
        </div>
        <CallTable calls={o.recent} />
      </div>
    </>
  );
}

function lastHours(series: { hour: string; calls: number; errors: number }[], n: number) {
  const by = new Map(series.map((s) => [s.hour, s]));
  const out = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) {
    const key = new Date(now - i * 3600_000).toISOString().slice(0, 13);
    out.push(by.get(key) ?? { hour: key, calls: 0, errors: 0 });
  }
  return out;
}

// =================================================================== Servers
export function ServersPage() {
  const toast = useToast();
  const { data: servers, reload } = useData(() => api<Server[]>("GET", "/servers"), [], 5000);
  const fresh = useFreshLocal(servers?.length);
  const [adding, setAdding] = useState(false);
  const [importing, setImportingState] = useState(() => window.location.hash.includes("import"));
  const setImporting = (v: boolean) => {
    setImportingState(v);
    if (!v && window.location.hash.includes("import")) window.location.hash = "/servers";
  };
  const [busy, setBusy] = useState<string | null>(null);

  const signIn = useSignIn(reload);

  const act = async (name: string, fn: () => Promise<unknown>, msg: string) => {
    setBusy(name);
    try {
      await fn();
      toast(msg);
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Head title="Servers" sub="Upstream MCP servers behind this gateway.">
        <div className="row">
          {fresh.length === 0 && <button className="btn" onClick={() => setImporting(true)}>Import from your apps</button>}
          <button className="btn primary" onClick={() => setAdding(true)}><Icon.plus /> Add server</button>
        </div>
      </Head>
      <ImportBanner fresh={fresh} secondary onImport={() => setImporting(true)} />
      {!servers ? <Loading /> : servers.length === 0 ? (
        <div className="card">
          <Empty title="No servers yet">
            <p>Bring in the servers you already use in Claude Code, Claude Desktop, Cursor, VS Code and others, or add one by hand.</p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn primary" onClick={() => setImporting(true)}>Import from your apps</button>
              <button className="btn" onClick={() => setAdding(true)}><Icon.plus /> Add server</button>
            </div>
          </Empty>
        </div>
      ) : (
        <div className="grid g3">
          {servers.map((s) => (
            <div key={s.name} className="card server-card">
              <div className="row between">
                <div className="row" style={{ minWidth: 0, gap: 10 }}>
                  <Avatar name={s.name} />
                  <div style={{ minWidth: 0 }}>
                    <div className="name ellipsis">{s.name}</div>
                    <div className="row fs-xs" style={{ gap: 6 }}>
                      <span className={`dot ${s.status}`} />
                      <span className="faint">{{ online: "Online", connecting: "Connecting", auth: "Needs sign-in", error: "Error", offline: "Offline" }[s.status]}</span>
                    </div>
                  </div>
                </div>
                <span className="pill mono">{s.transport}</span>
              </div>
              {s.description && <div className="muted fs-sm">{s.description}</div>}
              <div className="target">{s.url ?? [s.command, ...s.args].join(" ")}</div>
              {s.status === "error" && <div className="note err">{s.error}</div>}
              {s.status === "auth" && (
                <div className="note warn row between">
                  <span>This server needs you to sign in.</span>
                  <button className="btn sm" onClick={() => signIn(s.name)}>Sign in</button>
                </div>
              )}
              <div className="counts">
                <span><b>{s.counts.tools}</b>{fmt.plural(s.counts.tools, "tool")}</span>
                <span><b>{s.counts.prompts}</b>{fmt.plural(s.counts.prompts, "prompt")}</span>
                <span><b>{s.counts.resources}</b>{fmt.plural(s.counts.resources, "resource")}</span>
              </div>
              <div className="row between" style={{ marginTop: "auto" }}>
                <span className="faint fs-xs">
                  {s.serverInfo ? `${s.serverInfo.name} ${s.serverInfo.version}` : s.status === "auth" ? "waiting for sign-in" : s.status}
                </span>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" disabled={busy === s.name} onClick={() => act(s.name, () => api("POST", `/servers/${s.name}/reconnect`), `Reconnected ${s.name}`)}>
                    <Icon.refresh /> Reconnect
                  </button>
                  <button
                    className="btn sm danger"
                    disabled={busy === s.name}
                    onClick={() => confirm(`Remove ${s.name}?`) && act(s.name, () => api("DELETE", `/servers/${s.name}`), `Removed ${s.name}`)}
                  >
                    <Icon.trash />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {adding && <AddServer onClose={() => setAdding(false)} onDone={(online) => (setAdding(false), reload(), online && backToSetup())} />}
      {importing && <ImportLocal onClose={() => setImporting(false)} onDone={(online) => (setImporting(false), reload(), online && backToSetup())} />}
    </>
  );
}

/** `onDone` gets whether any added server came online: if none did, the errors on this page matter more. */
function AddServer({ onClose, onDone }: { onClose: () => void; onDone: (online: boolean) => void }) {
  const toast = useToast();
  const [tab, setTab] = useState<"http" | "stdio" | "import">("http");
  const [f, setF] = useState({ name: "", url: "", sse: false, bearer: "", command: "", args: "", env: "", description: "" });
  const [json, setJson] = useState(`{\n  "mcpServers": {\n    "context7": { "url": "https://mcp.context7.com/mcp" }\n  }\n}`);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    let online: boolean;
    try {
      if (tab === "import") {
        const res = await api<Server[]>("POST", "/import", JSON.parse(json));
        online = res.some((s) => s.status === "online");
        toast(`Imported ${res.length} server${res.length === 1 ? "" : "s"}`);
      } else {
        const env = Object.fromEntries(
          f.env.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
        );
        const s = await api<Server>("POST", "/servers", {
          name: f.name,
          description: f.description,
          ...(tab === "http"
            ? { transport: f.sse ? "sse" : "http", url: f.url, bearerToken: f.bearer || undefined }
            : { transport: "stdio", command: f.command, args: splitArgs(f.args), env }),
        });
        online = s.status === "online";
        if (s.status === "error") toast(`Saved, but connecting failed: ${s.error}`, true);
        else toast(`${s.name} is online with ${s.counts.tools} ${fmt.plural(s.counts.tools, "tool")}`);
      }
      onDone(online);
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add server" onClose={onClose}>
      <div className="tabs">
        <button className={tab === "http" ? "on" : ""} onClick={() => setTab("http")}>Remote (HTTP)</button>
        <button className={tab === "stdio" ? "on" : ""} onClick={() => setTab("stdio")}>Local (stdio)</button>
        <button className={tab === "import" ? "on" : ""} onClick={() => setTab("import")}>Paste config</button>
      </div>
      <form onSubmit={submit}>
        {tab !== "import" && (
          <label className="field">
            <span>Name</span>
            <input className="input" value={f.name} onChange={set("name")} placeholder="github" pattern="[a-z0-9][a-z0-9\-]*" required autoFocus />
            <div className="hint">Tools appear as <code>{f.name || "name"}__tool_name</code>.</div>
          </label>
        )}
        {tab === "http" && (
          <>
            <label className="field"><span>URL</span><input className="input" value={f.url} onChange={set("url")} placeholder="https://example.com/mcp" required type="url" /></label>
            <label className="field"><span>Bearer token (optional)</span><input className="input" value={f.bearer} onChange={set("bearer")} type="password" /></label>
            <label className="row fs-sm" style={{ marginBottom: 14 }}><input type="checkbox" checked={f.sse} onChange={set("sse")} /> Legacy SSE transport</label>
          </>
        )}
        {tab === "stdio" && (
          <>
            <label className="field"><span>Command</span><input className="input mono" value={f.command} onChange={set("command")} placeholder="npx" required /></label>
            <label className="field"><span>Arguments</span><input className="input mono" value={f.args} onChange={set("args")} placeholder="-y @modelcontextprotocol/server-filesystem /tmp" /></label>
            <label className="field"><span>Environment (KEY=value per line)</span><textarea className="input" rows={3} value={f.env} onChange={set("env")} placeholder="GITHUB_TOKEN=..." /></label>
          </>
        )}
        {tab !== "import" && (
          <label className="field"><span>Description (optional)</span><input className="input" value={f.description} onChange={set("description")} /></label>
        )}
        {tab === "import" && (
          <label className="field">
            <span>Paste an <code>mcpServers</code> block from Claude Desktop, Cursor or VS Code</span>
            <textarea className="input" rows={12} value={json} onChange={(e) => setJson(e.target.value)} />
          </label>
        )}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Connecting…" : tab === "import" ? "Import" : "Add & connect"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Servers in local apps that are not imported yet. Reloads when the number of servers here changes. */
function useFreshLocal(serverCount?: number) {
  const { data } = useData(() => api<LocalServer[]>("GET", "/discover/local"), [serverCount], 15000);
  return (data ?? []).filter((f) => !f.imported);
}

function ImportBanner({ fresh, onImport, secondary }: { fresh: LocalServer[]; onImport: () => void; secondary?: boolean }) {
  if (fresh.length === 0) return null;
  const apps = new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format([...new Set(fresh.map((f) => f.client))]);
  return (
    <div className="card banner">
      <div className="stat-icon tint-accent"><Icon.plus /></div>
      <div className="grow">
        <b>
          {fresh.length} server{fresh.length === 1 ? "" : "s"} in {apps} {fresh.length === 1 ? "isn't" : "aren't"} in mcp-orbit yet
        </b>
        <div className="muted ellipsis fs-xs">{fresh.map((f) => f.name).join(", ")}</div>
      </div>
      <button className={secondary ? "btn" : "btn primary"} onClick={onImport}>Review and import</button>
    </div>
  );
}

interface LocalServer {
  id: string;
  client: string;
  scope: string;
  file: string;
  name: string;
  transport: string;
  target: string;
  envKeys: string[];
  headerKeys: string[];
  imported: string | null;
  suggestedName: string;
}

/** A connector added on claude.ai. Only `available` ones have a known address and can be added here. */
interface ClaudeConnector {
  id: string;
  name: string;
  status: "available" | "claude-only" | "unknown";
  url: string | null;
  transport: "http" | "sse" | null;
  imported: string | null;
  suggestedName: string;
}

function ImportLocal({ onClose, onDone }: { onClose: () => void; onDone: (online: boolean) => void }) {
  const toast = useToast();
  const { data: found, error } = useData(() => api<LocalServer[]>("GET", "/discover/local"));
  // Older gateways don't have this route, so a failure here just means no connectors.
  const { data: conns } = useData(() => api<ClaudeConnector[]>("GET", "/discover/connectors").then((c) => (Array.isArray(c) ? c : []), () => [] as ClaudeConnector[]));
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [cpicked, setCpicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const fresh = (found ?? []).filter((f) => !f.imported);
  const sel = picked ?? new Set(fresh.map((f) => f.id));
  const available = (conns ?? []).filter((c) => c.status === "available");
  const unknown = (conns ?? []).filter((c) => c.status === "unknown");
  const claudeOnly = (conns ?? []).filter((c) => c.status === "claude-only");
  const total = sel.size + cpicked.size;
  const byClient = useMemo(() => {
    const m = new Map<string, LocalServer[]>();
    for (const f of found ?? []) m.set(f.client, [...(m.get(f.client) ?? []), f]);
    return [...m.entries()];
  }, [found]);
  const flip = (id: string) => {
    const n = new Set(sel);
    n.has(id) ? n.delete(id) : n.add(id);
    setPicked(n);
  };
  const cflip = (id: string) => {
    const n = new Set(cpicked);
    n.has(id) ? n.delete(id) : n.add(id);
    setCpicked(n);
  };
  const run = async () => {
    setBusy(true);
    const res: Server[] = [];
    const errs: string[] = [];
    const post = (path: string, ids: Set<string>) =>
      ids.size === 0 ? null : api<Server[]>("POST", path, { ids: [...ids] }).then((r) => res.push(...r)).catch((e) => errs.push((e as Error).message));
    await post("/discover/local/import", sel);
    await post("/discover/connectors/import", cpicked);
    const needAuth = res.filter((s) => s.status === "auth").length;
    const done = res.length ? `Imported ${res.length} server${res.length === 1 ? "" : "s"}${needAuth ? `, ${needAuth} ${fmt.plural(needAuth, "needs", "need")} sign-in` : ""}` : "";
    // One toast at a time, so a partial failure reports both what went in and what failed.
    if (errs.length) toast([done, ...errs].filter(Boolean).join(". "), true);
    else toast(done || "Nothing was imported", !done);
    setBusy(false);
    if (res.length) onDone(res.some((s) => s.status === "online"));
  };
  return (
    <Modal title="Import from your apps" onClose={onClose} wide>
      <p className="muted" style={{ marginTop: 0 }}>
        MCP servers found in the config files of apps on this machine, and connectors from your Claude account. Secrets
        in env and headers are copied into the gateway; servers that use OAuth will ask you to sign in once.
      </p>
      {error && <div className="note err">{error.message}</div>}
      {(!found && !error) || (!found?.length && !conns) ? (!error && <div className="faint">Scanning…</div>) : !found?.length && !conns?.length ? (
        !error && <Empty title="Nothing found">No MCP servers in Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI, Codex or Zed configs, and no Claude connectors.</Empty>
      ) : (
        <div className={`checklist ${error ? "mt" : ""}`}>
          {byClient.map(([client, list]) => (
            <div key={client}>
              <div className="group-head">{client}</div>
              {list.map((f) => (
                <label key={f.id} style={{ opacity: f.imported ? 0.55 : 1 }}>
                  <input type="checkbox" disabled={!!f.imported} checked={!f.imported && sel.has(f.id)} onChange={() => flip(f.id)} />
                  <div className="grow">
                    <div className="row" style={{ gap: 8 }}>
                      <b>{f.name}</b>
                      <span className="pill">{f.transport}</span>
                      {f.scope !== "user" && <span className="faint ellipsis fs-xs">{f.scope}</span>}
                    </div>
                    <div className="mono faint ellipsis fs-xs">{f.target}</div>
                  </div>
                  {f.imported ? <span className="pill green">added as {f.imported}</span> : f.suggestedName !== f.name && <span className="pill">as {f.suggestedName}</span>}
                </label>
              ))}
            </div>
          ))}
          {!!conns?.length && (
            <div>
              <div className="group-head">
                Claude connectors
                <div className="muted fs-xs">
                  Connectors added on claude.ai are stored in your Claude account, so their sign-in is not copied. You sign in once here after adding.
                </div>
              </div>
              {available.map((c) => (
                <label key={c.id} style={{ opacity: c.imported ? 0.55 : 1 }}>
                  <input type="checkbox" disabled={!!c.imported} checked={!c.imported && cpicked.has(c.id)} onChange={() => cflip(c.id)} />
                  <div className="grow">
                    <div className="row" style={{ gap: 8 }}>
                      <b>{c.name}</b>
                      {c.transport && <span className="pill">{c.transport}</span>}
                    </div>
                    <div className="mono faint ellipsis fs-xs">{c.url}</div>
                  </div>
                  {c.imported ? <span className="pill green">added as {c.imported}</span> : c.suggestedName.endsWith("-claude") && <span className="pill">as {c.suggestedName}</span>}
                </label>
              ))}
              {unknown.length > 0 && (
                <div className="conn-rest">
                  <div className="muted fs-xs">No known address. Add {fmt.plural(unknown.length, "it", "these")} by hand on the Servers page.</div>
                  <div className="row wrap">{unknown.map((c) => <span key={c.id} className="pill">{c.name}</span>)}</div>
                </div>
              )}
              {claudeOnly.length > 0 && (
                <div className="conn-rest dim">
                  <div className="muted fs-xs">{fmt.plural(claudeOnly.length, "Stays", "Stay")} in Claude. Hosted by Anthropic, so {fmt.plural(claudeOnly.length, "it", "they")} cannot be moved to a gateway.</div>
                  <div className="row wrap">{claudeOnly.map((c) => <span key={c.id} className="pill">{c.name}</span>)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="row mt" style={{ justifyContent: "flex-end" }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={busy || total === 0} onClick={run}>
          {busy ? "Importing…" : `Import ${total} server${total === 1 ? "" : "s"}`}
        </button>
      </div>
    </Modal>
  );
}

function splitArgs(s: string): string[] {
  return (s.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((a) => a.replace(/^["']|["']$/g, ""));
}

// =================================================================== Tools
export function ToolsPage() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [server, setServer] = useState("all");
  const { data: tools, reload } = useData(() => api<ToolInfo[]>("GET", `/tools${q ? `?q=${encodeURIComponent(q)}` : ""}`), [q]);
  const [open, setOpen] = useState<ToolInfo | null>(null);
  const servers = useMemo(() => [...new Set((tools ?? []).map((t) => t.server))].sort(), [tools]);
  const shown = (tools ?? []).filter((t) => server === "all" || t.server === server);

  const toggle = async (t: ToolInfo, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api("PATCH", `/tools/${t.name}`, { enabled: !t.enabled });
      reload();
    } catch (err) {
      toast((err as Error).message, true);
    }
  };

  return (
    <>
      <Head title="Tools" sub={tools ? `${tools.filter((t) => t.enabled).length} of ${tools.length} enabled` : ""} />
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <div className="search grow" style={{ minWidth: 260 }}>
          <Icon.search />
          <input className="input" placeholder="Search tools the way an agent would — e.g. “convert units”" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" style={{ width: 180, height: 40 }} value={server} onChange={(e) => setServer(e.target.value)}>
          <option value="all">All servers</option>
          {servers.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="card">
        {!tools ? <Loading /> : shown.length === 0 ? <Empty title={q ? "No matches" : "No tools yet"}>{q ? "Try other words." : "Add a server to see its tools."}</Empty> : (
          shown.map((t) => (
            <div key={t.name} className={`tool-row ${t.enabled ? "" : "off"}`} onClick={() => setOpen(t)}>
              <button className={`switch ${t.enabled ? "on" : ""}`} onClick={(e) => toggle(t, e)} aria-label={t.enabled ? "Disable" : "Enable"} />
              <div style={{ minWidth: 0 }}>
                <ToolName name={t.name} />
                <div className="tool-desc ellipsis">{t.description.split("\n")[0] || <i>No description</i>}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {t.annotations?.readOnlyHint && <span className="pill">read-only</span>}
                <span className="pill">{t.server}</span>
                {t.annotations?.destructiveHint && <span className="pill red">destructive</span>}
                {t.score !== null && <span className="pill accent">{t.score.toFixed(1)}</span>}
              </div>
              <span className="faint mono fs-xs">{t.tokens} tok</span>
            </div>
          ))
        )}
      </div>
      {open && <ToolDrawer tool={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function skeleton(schema: any): any {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries<any>(schema?.properties ?? {})) {
    out[k] = v.default ?? (v.enum ? v.enum[0] : v.type === "number" || v.type === "integer" ? 0 : v.type === "boolean" ? false : v.type === "array" ? [] : v.type === "object" ? {} : "");
  }
  return out;
}

function ToolDrawer({ tool, onClose }: { tool: ToolInfo; onClose: () => void }) {
  const [args, setArgs] = useState(() => JSON.stringify(skeleton(tool.inputSchema), null, 2));
  const [res, setRes] = useState<{ durationMs: number; result: any } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      setRes(await api("POST", `/tools/${tool.name}/invoke`, { arguments: JSON.parse(args) }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={<ToolName name={tool.name} />} sub={tool.title ?? `from ${tool.server} · ${tool.tokens} ${fmt.plural(tool.tokens, "token")} in context`} onClose={onClose}>
      <p className="muted" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{tool.description || "No description."}</p>
      <h4 className="fs-sm" style={{ margin: "18px 0 8px" }}>Playground</h4>
      <textarea className="input" rows={8} value={args} onChange={(e) => setArgs(e.target.value)} spellCheck={false} />
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary" onClick={run} disabled={busy || !tool.enabled}><Icon.play /> {busy ? "Running…" : "Run tool"}</button>
        {!tool.enabled && <span className="faint">Enable the tool to run it.</span>}
        {res && <span className={`pill ${res.result.isError ? "red" : "green"}`}>{res.result.isError ? "error" : "ok"} · {res.durationMs}ms</span>}
      </div>
      {err && <div className="note err mt">{err}</div>}
      {res && (
        <div className="mt">
          {(res.result.content ?? []).map((c: any, i: number) => (
            <pre key={i} className="code" style={{ marginBottom: 8, whiteSpace: "pre-wrap" }}>{c.type === "text" ? c.text : JSON.stringify(c, null, 2)}</pre>
          ))}
        </div>
      )}
      <h4 className="fs-sm" style={{ margin: "22px 0 8px" }}>Input schema</h4>
      <pre className="code">{JSON.stringify(tool.inputSchema, null, 2)}</pre>
    </Drawer>
  );
}

// =================================================================== Groups
export function GroupsPage() {
  const toast = useToast();
  const { data: groups, reload } = useData(() => api<Group[]>("GET", "/groups"));
  const [creating, setCreating] = useState(false);
  return (
    <>
      <Head title="Groups" sub="Give each agent its own endpoint with only the tools it should see.">
        <button className="btn primary" onClick={() => setCreating(true)}><Icon.plus /> New group</button>
      </Head>
      {!groups ? <Loading /> : groups.length === 0 ? (
        <div className="card"><Empty title="No groups yet">Groups get their own URL, like <code>/groups/support/mcp</code>.</Empty></div>
      ) : (
        <div className="grid g3">
          {groups.map((g) => (
            <div key={g.name} className="card server-card">
              <div className="row between">
                <span className="name">{g.name}</span>
                <button className="btn sm danger" onClick={async () => {
                  if (!confirm(`Delete group ${g.name}?`)) return;
                  await api("DELETE", `/groups/${g.name}`).catch((e) => toast(e.message, true));
                  reload();
                }}><Icon.trash /></button>
              </div>
              {g.description && <div className="muted">{g.description}</div>}
              <div className="counts">
                <span><b>{g.toolCount}</b>{fmt.plural(g.toolCount, "tool")}</span>
                <span><b>{fmt.n(g.tokens)}</b>{fmt.plural(g.tokens, "token")}</span>
              </div>
              <div className="row wrap" style={{ gap: 6 }}>
                {g.servers.map((s) => <span key={s} className="pill">{s}/*</span>)}
                {g.tools.slice(0, 6).map((t) => <span key={t} className="pill">{t}</span>)}
                {g.tools.length > 6 && <span className="pill">+{g.tools.length - 6}</span>}
              </div>
              <div className="target">{origin}/groups/{g.name}/mcp</div>
            </div>
          ))}
        </div>
      )}
      {creating && <CreateGroup onClose={() => setCreating(false)} onDone={() => (setCreating(false), reload())} />}
    </>
  );
}

function CreateGroup({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: tools } = useData(() => api<ToolInfo[]>("GET", "/tools"));
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [servers, setServers] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const allServers = [...new Set((tools ?? []).map((t) => t.server))].sort();
  const flip = (set: Set<string>, v: string, upd: (s: Set<string>) => void) => {
    const n = new Set(set);
    n.has(v) ? n.delete(v) : n.add(v);
    upd(n);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("POST", "/groups", { name, description, servers: [...servers], tools: [...picked] });
      toast(`Created group ${name}`);
      onDone();
    } catch (err) {
      toast((err as Error).message, true);
    }
  };
  return (
    <Modal title="New group" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} pattern="[a-z0-9][a-z0-9\-]*" required autoFocus placeholder="support-agent" /></label>
        <label className="field"><span>Description</span><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="field">
          <span>Include whole servers</span>
          <div className="row wrap" style={{ gap: 6 }}>
            {allServers.map((s) => (
              <button type="button" key={s} className={`pill ${servers.has(s) ? "accent" : ""}`} style={{ cursor: "pointer" }} onClick={() => flip(servers, s, setServers)}>{s}</button>
            ))}
          </div>
        </label>
        <label className="field">
          <span>…or pick individual tools ({picked.size})</span>
          <input className="input" placeholder="filter" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginBottom: 8 }} />
          <div className="checklist">
            {(tools ?? []).filter((t) => !servers.has(t.server) && t.name.includes(filter)).map((t) => (
              <label key={t.name}><input type="checkbox" checked={picked.has(t.name)} onChange={() => flip(picked, t.name, setPicked)} />{t.name}</label>
            ))}
          </div>
        </label>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary">Create group</button>
        </div>
      </form>
    </Modal>
  );
}

// =================================================================== Tokens
export function TokensPage({ authEnabled }: { authEnabled: boolean }) {
  const toast = useToast();
  const { data: tokens, reload } = useData(() => api<Token[]>("GET", "/tokens"));
  const { data: groups } = useData(() => api<Group[]>("GET", "/groups"));
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [ttl, setTtl] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api<{ token: string }>("POST", "/tokens", { name, group: group || null, ttl: ttl || null });
      setFresh(r.token);
      setName("");
      reload();
    } catch (err) {
      toast((err as Error).message, true);
    }
  };

  return (
    <>
      <Head title="Access tokens" sub="One token per client or agent. Pin a token to a group to limit what it can reach." />
      {!authEnabled && (
        <div className="card card-pad warn" style={{ marginBottom: 16 }}>
          <b style={{ color: "var(--amber)" }}>Auth is off.</b> <span className="muted">Anyone who can reach this port can use every tool. Start with <code>ORBIT_ADMIN_TOKEN=…</code> to require tokens.</span>
        </div>
      )}
      <form className="card card-pad row wrap" onSubmit={create} style={{ marginBottom: 16, alignItems: "flex-end" }}>
        <label className="field grow" style={{ margin: 0, minWidth: 200 }}><span>Client name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="cursor-laptop" required /></label>
        <label className="field" style={{ margin: 0, width: 220 }}>
          <span>Limit to group</span>
          <select className="input" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All tools</option>
            {(groups ?? []).map((g) => <option key={g.name}>{g.name}</option>)}
          </select>
        </label>
        <label className="field" style={{ margin: 0, width: 170 }}>
          <span>Expires</span>
          <select className="input" value={ttl} onChange={(e) => setTtl(e.target.value)}>
            <option value="">Never</option>
            <option value="1h">After 1 hour</option>
            <option value="8h">After 8 hours</option>
            <option value="24h">After 24 hours</option>
            <option value="7d">After 7 days</option>
            <option value="30d">After 30 days</option>
          </select>
        </label>
        <button className="btn primary"><Icon.plus /> Create token</button>
      </form>
      {fresh && (
        <div className="card card-pad ok" style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 8 }}><b>Copy this token now.</b> <span className="muted">It won't be shown again.</span></div>
          <Code>{fresh}</Code>
        </div>
      )}
      <div className="card">
        {!tokens ? <Loading /> : tokens.length === 0 ? <Empty title="No tokens yet" /> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Scope</th><th>Token</th><th>Expires</th><th>Last used</th><th /></tr></thead>
            <tbody>
              {tokens.map((t) => (
                <tr key={t.id}>
                  <td><b>{t.name}</b></td>
                  <td>{t.group ? <span className="pill">{t.group}</span> : <span className="pill">all tools</span>}</td>
                  <td className="mono faint">{t.prefix}…</td>
                  <td>{t.expired ? <span className="pill red">expired</span> : t.expiresAt ? <span className="muted" title={new Date(t.expiresAt).toLocaleString()}>{fmt.until(t.expiresAt)}</span> : <span className="faint">never</span>}</td>
                  <td className="muted">{fmt.ago(t.lastUsedAt)}</td>
                  <td style={{ textAlign: "right" }}>
                    <button className="btn sm danger" onClick={async () => {
                      if (!confirm(`Revoke ${t.name}?`)) return;
                      await api("DELETE", `/tokens/${t.id}`);
                      reload();
                    }}>Revoke</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

// =================================================================== Activity
export function ActivityPage() {
  const { data: calls } = useData(() => api<Call[]>("GET", "/calls?limit=300"), [], 3000);
  const [only, setOnly] = useState<"all" | "errors">("all");
  const shown = (calls ?? []).filter((c) => only === "all" || !c.ok);
  return (
    <>
      <Head title="Activity" sub="Every tool, prompt and resource call routed through the gateway.">
        <div className="seg">
          <button className={only === "all" ? "on" : ""} onClick={() => setOnly("all")}>All</button>
          <button className={only === "errors" ? "on" : ""} onClick={() => setOnly("errors")}>Errors</button>
          <a className="btn ghost sm" href="/api/calls/export?format=csv" download>Export CSV</a>
          <a className="btn ghost sm" href="/api/calls/export?format=json" download>Export JSON</a>
        </div>
      </Head>
      <div className="card">{!calls ? <Loading /> : <CallTable calls={shown} />}</div>
    </>
  );
}

function CallTable({ calls }: { calls: Call[] }) {
  if (calls.length === 0) return <Empty title="Quiet in orbit">Calls show up here as soon as a client uses a tool.</Empty>;
  return (
    <table className="table">
      <thead><tr><th>Time</th><th>Status</th><th>Target</th><th>Client</th><th style={{ textAlign: "right" }}>Latency</th></tr></thead>
      <tbody>
        {calls.map((c) => (
          <tr key={c.id} title={c.error ?? ""}>
            <td className="mono faint">{fmt.time(c.ts)}</td>
            <td>{c.ok ? <span className="pill green">ok</span> : <span className="pill red">error</span>}</td>
            <td style={{ maxWidth: 420 }}>
              <div className="ellipsis">{c.kind === "tool" ? <ToolName name={c.target} /> : <span className="mono">{c.target}</span>}</div>
              {c.error && <div className="ellipsis fs-xs" style={{ color: "#fca5a5" }}>{c.error}</div>}
            </td>
            <td className="muted ellipsis" style={{ maxWidth: 180 }}>{c.client ?? "—"}</td>
            <td className="mono" style={{ textAlign: "right" }}>{c.durationMs}ms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// =================================================================== Connect
export function ConnectPage({ defaultMode, authEnabled }: { defaultMode: "full" | "discover"; authEnabled: boolean }) {
  const [mode, setMode] = useState<"discover" | "full">("discover");
  const [client, setClient] = useState<"claude-code" | "claude-desktop" | "cursor" | "vscode">("claude-code");
  const { data: groups } = useData(() => api<Group[]>("GET", "/groups"));
  const [group, setGroup] = useState("");
  const path = (group ? `/groups/${group}/mcp` : "/mcp") + (mode === defaultMode && !group ? "" : `/${mode}`);
  const url = origin + path;
  const auth = authEnabled ? { Authorization: "Bearer <token>" } : undefined;

  const snippet = {
    "claude-code": `claude mcp add -s user --transport http orbit ${url}` + (authEnabled ? ` \\\n  --header "Authorization: Bearer <token>"` : "") + " ; claude",
    "claude-desktop": JSON.stringify({ mcpServers: { orbit: { command: "npx", args: ["-y", "mcp-remote", url, ...(authEnabled ? ["--header", "Authorization: Bearer <token>"] : [])] } } }, null, 2),
    cursor: JSON.stringify({ mcpServers: { orbit: { url, ...(auth ? { headers: auth } : {}) } } }, null, 2),
    vscode: JSON.stringify({ servers: { orbit: { type: "http", url, ...(auth ? { headers: auth } : {}) } } }, null, 2),
  }[client];
  const where = {
    "claude-code": "Run this in a terminal. It adds orbit to Claude Code and opens a new session.",
    "claude-desktop": "Add this to claude_desktop_config.json (Settings → Developer → Edit config), then restart Claude Desktop.",
    cursor: "Add this to ~/.cursor/mcp.json, then reload Cursor.",
    vscode: "Add this to .vscode/mcp.json in your project (or your user mcp.json).",
  }[client];

  return (
    <>
      <Head title="Connect a client" sub="Three steps. Point every MCP client you use at this one endpoint." />
      <div className="steps">
        <section className="card card-pad step">
          <div className="step-num">1</div>
          <div className="step-body">
            <h3>Pick a mode</h3>
            <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <ModeCard on={mode === "discover"} onClick={() => setMode("discover")} title="Discovery" badge="recommended">
                3 meta-tools. The agent searches for what it needs. Context stays small no matter how many servers you add.
              </ModeCard>
              <ModeCard on={mode === "full"} onClick={() => setMode("full")} title="Full">
                Every enabled tool, listed directly. Best when you only have a few tools.
              </ModeCard>
            </div>
          </div>
        </section>
        <section className="card card-pad step">
          <div className="step-num">2</div>
          <div className="step-body">
            <h3>Choose what it can reach</h3>
            <select className="input" value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">All tools</option>
              {(groups ?? []).map((g) => <option key={g.name} value={g.name}>Group: {g.name}</option>)}
            </select>
            <div className="mt"><Code>{url}</Code></div>
          </div>
        </section>
        <section className="card card-pad step">
          <div className="step-num">3</div>
          <div className="step-body">
            <h3>Add it to your client</h3>
            <div className="seg" style={{ marginBottom: 14 }}>
              {(["claude-code", "claude-desktop", "cursor", "vscode"] as const).map((c) => (
                <button key={c} className={client === c ? "on" : ""} onClick={() => setClient(c)}>
                  {{ "claude-code": "Claude Code", "claude-desktop": "Claude Desktop", cursor: "Cursor", vscode: "VS Code" }[c]}
                </button>
              ))}
            </div>
            <Code>{snippet}</Code>
            <div className="hint mt">
              {where}{" "}
              {authEnabled
                ? <>Replace <code>&lt;token&gt;</code> with a token from the <a href="#/tokens">Tokens</a> page.</>
                : <>Auth is off, so no token is needed.</>}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function ModeCard({ on, onClick, title, badge, children }: { on: boolean; onClick: () => void; title: string; badge?: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="card"
      style={{ textAlign: "left", padding: 14, cursor: "pointer", borderColor: on ? "var(--accent)" : undefined, background: on ? "var(--accent-soft)" : undefined }}
    >
      <div className="row between" style={{ marginBottom: 6 }}>
        <b>{title}</b>
        {badge && <span className="pill accent">{badge}</span>}
      </div>
      <div className="muted fs-xs">{children}</div>
    </button>
  );
}

// =================================================================== shared
function Head({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, sub, icon: I, tint }: { label: string; value: string; sub: string; icon: () => React.ReactElement; tint: string }) {
  return (
    <div className="card stat">
      <div>
        <div className="label">{label}</div>
        <div className="value">{value}</div>
        <div className="sub">{sub}</div>
      </div>
      <div className={`stat-icon tint-${tint}`}><I /></div>
    </div>
  );
}

const HUES = ["blue", "violet", "green", "amber"];
export function Avatar({ name }: { name: string }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return <div className={`avatar tint-${HUES[h % HUES.length]}`}>{name.slice(0, 2)}</div>;
}

function Loading() {
  return <div className="empty faint">Loading…</div>;
}
