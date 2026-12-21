import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";

// ---- polling data hook ----
export function useData<T>(load: () => Promise<T>, deps: unknown[] = [], intervalMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const reload = useCallback(async () => {
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (e) {
      setError(e as Error);
    }
  }, []);
  useEffect(() => {
    reload();
    if (!intervalMs) return;
    const t = setInterval(reload, intervalMs);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, reload };
}

// ---- toasts ----
const ToastCtx = createContext<(msg: string, err?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; err: boolean; id: number } | null>(null);
  const show = useCallback((msg: string, err = false) => {
    const id = Date.now();
    setT({ msg, err, id });
    setTimeout(() => setT((cur) => (cur?.id === id ? null : cur)), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && <div className={`toast ${t.err ? "err" : ""}`}>{t.msg}</div>}
    </ToastCtx.Provider>
  );
}

// ---- overlays ----
export function Drawer({ title, sub, onClose, children }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEsc(onClose);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <div className="grow">
            <h2>{title}</h2>
            {sub && <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>{sub}</div>}
          </div>
          <button className="btn ghost sm" onClick={onClose} aria-label="Close"><Icon.close /></button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEsc(onClose);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <h2>{title}</h2>
          <button className="btn ghost sm" onClick={onClose} aria-label="Close"><Icon.close /></button>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </>
  );
}

function useEsc(fn: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && fn();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [fn]);
}

// ---- small pieces ----
export function Code({ children }: { children: string }) {
  const toast = useToast();
  return (
    <div className="code-wrap">
      <pre className="code">{children}</pre>
      <button
        className="btn sm"
        onClick={() => navigator.clipboard.writeText(children).then(() => toast("Copied to clipboard"))}
      >
        <Icon.copy /> Copy
      </button>
    </div>
  );
}

export function ToolName({ name }: { name: string }) {
  const i = name.indexOf("__");
  if (i < 0) return <span className="tool-name">{name}</span>;
  return (
    <span className="tool-name">
      <span className="ns">{name.slice(0, i)}__</span>
      {name.slice(i + 2)}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none">
        <ellipse cx="28" cy="28" rx="24" ry="10" stroke="#a78bfa" strokeOpacity=".5" transform="rotate(-25 28 28)" />
        <circle cx="28" cy="28" r="7" stroke="#22d3ee" strokeOpacity=".7" />
      </svg>
      <h4>{title}</h4>
      {children}
    </div>
  );
}

export const fmt = {
  n: (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(1)}k` : n.toLocaleString()),
  ago(iso: string | null) {
    if (!iso) return "never";
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    return `${Math.round(s / 86400)}d ago`;
  },
  time: (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
};
