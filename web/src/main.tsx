import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { api, TOKEN_KEY, Unauthorized, type Overview } from "./api";
import { Icon, Logo } from "./icons";
import { ToastProvider, useData, useToast } from "./ui";
import { confetti } from "./confetti";
import { ActivityPage, ConnectPage, GroupsPage, OverviewPage, ServersPage, TokensPage, ToolsPage } from "./pages";

const PAGES = [
  { id: "overview", label: "Overview", icon: Icon.overview },
  { id: "servers", label: "Servers", icon: Icon.servers },
  { id: "tools", label: "Tools", icon: Icon.tools },
  { id: "groups", label: "Groups", icon: Icon.groups },
  { id: "tokens", label: "Tokens", icon: Icon.tokens },
  { id: "activity", label: "Activity", icon: Icon.activity },
  { id: "connect", label: "Connect", icon: Icon.connect },
] as const;

function useHashRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, "").split("/")[0] || "overview";
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const h = () => setRoute(get());
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  return [route, (r: string) => (window.location.hash = `/${r}`)] as const;
}

const CELEBRATED_KEY = "orbit.celebrated";
const MILESTONE_KEY = "orbit.milestone";
const MILESTONES: [number, string][] = [
  [1000, "1,000 tool calls 🎉"],
  [100, "100 tool calls 🎉"],
  [1, "First tool call from your AI app 🎉"],
];
const THEME_KEY = "orbit.theme";
document.documentElement.dataset.theme = localStorage.getItem(THEME_KEY) ?? "light";

function App() {
  const [route, go] = useHashRoute();
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? "light");
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };
  const [authKey, setAuthKey] = useState(0);
  // Check often until the first server connects, so the confetti follows right after.
  const waiting = !localStorage.getItem(CELEBRATED_KEY);
  const { data: o, error } = useData(() => api<Overview>("GET", "/overview"), [authKey, waiting], waiting ? 1000 : 5000);

  // Celebrate the first connected server, once per browser. A hidden tab waits until someone is looking.
  const toast = useToast();
  const online = o?.servers.online ?? 0;
  useEffect(() => {
    if (online === 0 || document.hidden || localStorage.getItem(CELEBRATED_KEY)) return;
    localStorage.setItem(CELEBRATED_KEY, "1");
    confetti();
    toast("You're in orbit 🚀");
  }, [o, online, toast]);

  // Then the first, 100th and 1,000th call. A browser new to this gateway notes where it is without a party.
  const appCalls = o?.appCalls;
  useEffect(() => {
    if (appCalls === undefined || document.hidden) return;
    const [reached, message] = MILESTONES.find(([n]) => appCalls >= n) ?? [0, ""];
    const seen = localStorage.getItem(MILESTONE_KEY);
    if (seen !== null && reached <= Number(seen)) return;
    localStorage.setItem(MILESTONE_KEY, String(reached));
    if (seen === null) return;
    confetti();
    toast(message);
  }, [o, appCalls, toast]);

  if (error instanceof Unauthorized) return <Login onDone={() => setAuthKey((k) => k + 1)} />;

  return (
    <div className="shell">
      <nav className="side">
        <div className="brand">
          <span className="brand-mark"><Logo size={20} /></span>
          <span>mcp-orbit</span>
          <small>{o ? `v${o.version}` : ""}</small>
        </div>
        {PAGES.map((p) => (
          <a key={p.id} href={`#/${p.id}`} className={`nav-link ${route === p.id ? "active" : ""}`}>
            <p.icon />
            {p.label}
            {p.id === "servers" && o && <span className="count">{o.servers.total}</span>}
            {p.id === "tools" && o && <span className="count">{o.tools.enabled}</span>}
          </a>
        ))}
        <div className="side-foot">
          <div className="row" style={{ gap: 8 }}>
            <span className={`dot ${o ? "online" : "error"}`} />
            {o ? "Gateway running" : "Connecting…"}
          </div>
          <div>Auth {o?.authEnabled ? "on" : "off"} · default mode {o?.defaultMode ?? "—"}</div>
          <button className="btn ghost sm theme-toggle" onClick={toggleTheme}>
            {theme === "dark" ? "☀ Light mode" : "☾ Dark mode"}
          </button>
          {o?.authEnabled && (
            <button className="btn ghost sm" style={{ marginTop: 8, paddingLeft: 0 }} onClick={() => (localStorage.removeItem(TOKEN_KEY), setAuthKey((k) => k + 1))}>
              Sign out
            </button>
          )}
        </div>
      </nav>
      <main className="main" key={route}>
        {route === "overview" && <OverviewPage go={go} />}
        {route === "servers" && <ServersPage />}
        {route === "tools" && <ToolsPage />}
        {route === "groups" && <GroupsPage />}
        {route === "tokens" && <TokensPage authEnabled={!!o?.authEnabled} />}
        {route === "activity" && <ActivityPage />}
        {route === "connect" && <ConnectPage defaultMode={o?.defaultMode ?? "full"} authEnabled={!!o?.authEnabled} />}
      </main>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [token, setToken] = useState("");
  const [err, setErr] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(TOKEN_KEY, token);
    try {
      await api("GET", "/health");
      onDone();
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      setErr(true);
    }
  };
  return (
    <div style={{ display: "grid", placeItems: "center", minHeight: "100%", position: "relative", zIndex: 1 }}>
      <form className="card card-pad" style={{ width: 380 }} onSubmit={submit}>
        <div className="row" style={{ marginBottom: 18 }}><span className="brand-mark"><Logo size={20} /></span><b style={{ fontSize: 17 }}>mcp-orbit</b></div>
        <label className="field">
          <span>Admin token</span>
          <input className="input mono" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoFocus />
          {err && <div className="hint" style={{ color: "var(--red)" }}>That token didn't work.</div>}
        </label>
        <button className="btn primary" style={{ width: "100%", justifyContent: "center" }}>Sign in</button>
      </form>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
);
