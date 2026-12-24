import { useEffect, useState, type ReactNode } from "react";
import type { Overview } from "./api";
import { Icon } from "./icons";
import { Code } from "./ui";

// "started" once shown with steps left, "folded" while the steps are hidden, "finished" when all are done, and "closed"
// once dismissed, which is only possible after finishing.
const SETUP_KEY = "orbit.guide";

interface Step {
  title: string;
  done: boolean;
  body: ReactNode;
}

function Waiting({ children }: { children: string }) {
  return <div className="setup-wait fs-sm" role="status"><span className="dot" />{children}</div>;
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
export function Setup({ o }: { o: Overview }) {
  const [state, setState] = useState(() => localStorage.getItem(SETUP_KEY));
  const save = (s: string) => (localStorage.setItem(SETUP_KEY, s), setState(s));

  const steps: Step[] = [
    { title: "Start the gateway", done: true, body: null },
    {
      title: "Add your first MCP server",
      done: o.setup.server,
      body: (
        <>
          <p>Bring in the servers you already use in Claude Code, Cursor and other apps, or add one by hand.</p>
          <a className="btn primary" href="#/servers/import">Import from your apps</a>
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
          <p><b>1.</b> Run this once in a terminal. <a href="#/connect">Not using Claude Code?</a></p>
          <Code>{`claude mcp add -s user --transport http orbit ${window.location.origin}/mcp/discover`}</Code>
          <p className="setup-second"><b>2.</b> Then start a <b>new</b> Claude session. Ones already open won't connect.</p>
          <Code>claude</Code>
          <Waiting>Waiting for your AI app to connect. This ticks by itself.</Waiting>
        </>
      ),
    },
    {
      title: "Make your first tool call",
      done: o.setup.call,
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
      {!folded && !complete && o.servers.auth > 0 && (
        <div className="note warn row between setup-auth">
          <span>{o.servers.auth === 1 ? "1 server needs" : `${o.servers.auth} servers need`} you to sign in before {o.servers.auth === 1 ? "its" : "their"} tools work.</span>
          <a className="btn sm" href="#/servers">Sign in</a>
        </div>
      )}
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
                <li key={s.title} className={i === 0 ? "setup-now" : "setup-later"}>
                  <span className="setup-tick" />
                  <div className="grow"><b>{s.title}</b>{i === 0 && s.body}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>}
    </section>
  );
}
