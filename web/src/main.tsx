import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { api, TOKEN_KEY, Unauthorized, type Overview } from "./api";
import { Icon, Logo } from "./icons";
import { ToastProvider, useData } from "./ui";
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
  const get = () => window.location.hash.replace(/^#\/?/, "") || "overview";
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const h = () => setRoute(get());
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  return [route, (r: string) => (window.location.hash = `/${r}`)] as const;
}

function App() {
  const [route, go] = useHashRoute();
  const [authKey, setAuthKey] = useState(0);
  const { data: o, error } = useData(() => api<Overview>("GET", "/overview"), [authKey], 5000);

  if (error instanceof Unauthorized) return <Login onDone={() => setAuthKey((k) => k + 1)} />;

  return (
    <div className="shell">
      <nav className="side">
        <div className="brand">
          <Logo />
          <div>mcp-orbit<small>v{o?.version ?? "…"}</small></div>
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
            {o ? "Gateway online" : "Connecting…"}
          </div>
          <div style={{ marginTop: 4 }}>{o?.authEnabled ? "🔒 auth on" : "auth off"} · default {o?.defaultMode ?? "—"}</div>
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
        {route === "connect" && <ConnectPage defaultMode={o?.defaultMode ?? "full"} />}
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
        <div className="row" style={{ marginBottom: 18 }}><Logo size={36} /><b style={{ fontSize: 18 }}>mcp-orbit</b></div>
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
