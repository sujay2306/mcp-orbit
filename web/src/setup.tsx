import { useEffect, useState, type ReactNode } from "react";
import { api, type Overview, type Server } from "./api";
import { Icon } from "./icons";
import { useSignIn } from "./signin";
import { Code, useData } from "./ui";

// "started" once shown with steps left, "folded" while the steps are hidden, "finished" when all are done, and "closed"
// once dismissed, which is only possible after finishing.
const SETUP_KEY = "orbit.guide";

interface Step {
  title: string;
  done: boolean;
  body: ReactNode;
  /** Shows the body even when an earlier step is still open. */
  open?: boolean;
}

function Waiting({ children }: { children: string }) {
  return <div className="setup-wait fs-sm" role="status"><span className="dot" />{children}</div>;
}

/** The servers waiting for a sign-in, each with its own button, so setup never leaves the page. */
function SignIns({ count }: { count: number }) {
  const { data: servers, reload } = useData(() => api<Server[]>("GET", "/servers"), [count], 2000);
  const signIn = useSignIn(reload);
  const waiting = (servers ?? []).filter((s) => s.status === "auth");
  return (
    <div className="note warn setup-auth">
      <div>{count === 1 ? "1 server needs" : `${count} servers need`} you to sign in before {count === 1 ? "its" : "their"} tools work. Each opens in a new tab.</div>
      <div className="setup-signins">
        {waiting.map((s) => <button key={s.name} className="btn sm" onClick={() => signIn(s.name)}>Sign in to {s.name}</button>)}
      </div>
    </div>
  );
}

/** After finishing a step on another page, go back to the checklist if it is still in progress. */
export function backToSetup() {
  if (localStorage.getItem(SETUP_KEY) === "started") window.location.hash = "/overview";
}

/** On other pages: how far along setup is and what comes next, so nobody gets stranded there. */
export function SetupBar({ o }: { o: Overview }) {
  const { server, client, call } = o.setup;
  const next = !server ? "Add your first MCP server" : !client ? "Connect your AI app" : !call ? "Make your first tool call" : null;
  if (!next || localStorage.getItem(SETUP_KEY) !== "started") return null;
  const done = 1 + [server, client, call].filter(Boolean).length;
  return (
    <div className="card setup-bar">
      <span className="faint fs-sm">{done} of 4 done</span>
      <span className="grow">Next: <b>{next}</b></span>
      <a className="btn sm" href="#/overview">Back to setup</a>
    </div>
  );
}

/** The getting-started checklist. A gateway that was already set up before this browser saw it never shows it. */
export function Setup({ o, onImport }: { o: Overview; onImport: () => void }) {
  const [state, setState] = useState(() => localStorage.getItem(SETUP_KEY));
  const save = (s: string) => (localStorage.setItem(SETUP_KEY, s), setState(s));

  const steps: Step[] = [
    { title: "Start the gateway", done: true, body: null },
    {
      title: "Add your first MCP server",
      done: o.setup.server,
      body: o.servers.auth > 0 ? (
        <p>Your servers are added. Sign in to one of them above to finish this step.</p>
      ) : o.servers.error > 0 ? (
        <>
          <p>Your servers are added, but none could connect yet.</p>
          <a className="btn primary" href="#/servers">See what went wrong</a>
        </>
      ) : (
        <>
          <p>Bring in the servers you already use in Claude Code, Cursor and other apps, or <a href="#/servers">add one by hand</a>.</p>
          <button className="btn primary" onClick={onImport}>Import from your apps</button>
        </>
      ),
    },
    {
      title: "Connect your AI app",
      done: o.setup.client,
      body: o.authEnabled ? (
        <>
          <p>Auth is on, so your app needs a token along with the address.</p>
          <a className="btn primary" href="#/connect">Show me how</a>
        </>
      ) : (
        <>
          <p>Run this in a terminal. It adds orbit to Claude Code and opens a new session. <a href="#/connect">Not using Claude Code?</a></p>
          <Code>{`claude mcp add -s user --transport http orbit ${window.location.origin}/mcp/discover ; claude`}</Code>
          <Waiting>Waiting for your AI app to connect. This ticks by itself.</Waiting>
        </>
      ),
    },
    {
      title: "Make your first tool call",
      done: o.setup.call,
      // A call proves the app is connected, so this never waits for the step before it to tick.
      open: o.setup.server,
      body: (
        <>
          <p>Ask your AI app something like this. The call shows up here within seconds.</p>
          <Code>Use orbit to find a simple read-only tool and try it</Code>
          <Waiting>Waiting for the first call. Nothing yet? Start a new session in your AI app and ask again.</Waiting>
        </>
      ),
    },
  ];
  const done = steps.filter((s) => s.done);
  const next = steps.filter((s) => !s.done);
  const complete = next.length === 0;

  useEffect(() => {
    if (!complete && state === null) save("started");
    if (complete && (state === "started" || state === "folded")) save("finished");
  }, [complete, state]);

  const folded = state === "folded" && !complete;

  if (state === "closed" || (complete && state === null)) return null;

  return (
    <section className="card card-pad setup" aria-label="Getting started">
      <div className="row between">
        <h3>{complete ? "You're in orbit 🚀" : "Get your gateway into orbit"}</h3>
        <div className="row" style={{ gap: 8 }}>
          <span className="faint fs-sm">{done.length} of {steps.length} done</span>
          {complete ? (
            <button className="btn ghost sm" onClick={() => save("closed")} aria-label="Close getting started"><Icon.close /></button>
          ) : (
            <button className="btn ghost sm" aria-expanded={!folded} onClick={() => save(folded ? "started" : "folded")}>{folded ? "Show steps" : "Hide steps"}</button>
          )}
        </div>
      </div>
      <div className={`meter ${folded ? "last" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done.length}>
        <div style={{ width: `${(done.length / steps.length) * 100}%` }} />
      </div>
      {!folded && !complete && o.servers.auth > 0 && <SignIns count={o.servers.auth} />}
      {!folded && <div className="setup-cols">
        <div>
          <h4>Completed</h4>
          <ul>
            {done.map((s) => <li key={s.title} className="setup-done"><span className="setup-tick">✓</span>{s.title}</li>)}
          </ul>
        </div>
        <div>
          <h4>What's next</h4>
          {complete ? <p className="muted">Everything is set up. Your calls appear below as they happen.</p> : (
            <ul>
              {next.map((s, i) => (
                <li key={s.title} className={i === 0 || s.open ? "setup-now" : "setup-later"}>
                  <span className="setup-tick" />
                  <div className="grow"><b>{s.title}</b>{(i === 0 || s.open) && s.body}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>}
    </section>
  );
}
