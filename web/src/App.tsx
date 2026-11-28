import { Desk } from "./components/Desk";
import { OfficeScene } from "./components/OfficeScene";
import { LivePreview, hasPreview, usePreset } from "./components/LivePreview";
import { Feed } from "./components/Feed";
import { RulesStrip } from "./components/RulesStrip";
import { Toasts } from "./components/Toasts";
import { TopBar } from "./components/TopBar";
import { SERVER_URL } from "./api";
import { joinNames, useNow } from "./format";
import { useState } from "react";
import { useOffice } from "./useOffice";

export default function App() {
  const { agents, feed, toasts, rules, connection, sound, setSound, dismissToast, actions } = useOffice();
  const now = useNow();
  const preset = usePreset();
  const [previewHidden, setPreviewHidden] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  // Live preview panel removed for the demo (it stayed blank on stage). Flip to hasPreview(preset?.preset) to bring it back.
  const showPreview = false && hasPreview(preset?.preset);
  const waiting = agents.filter((a) => a.pending_approval);
  const view = new URLSearchParams(location.search).get("view") === "classic" || document.documentElement.dataset.theme === "dark" ? "classic" : "3d";
  document.documentElement.dataset.view = view;
  const classicDesks = (
    <section className="desks">
      {agents.map((a) => (
        <Desk key={a.id} agent={a} now={now} actions={actions} />
      ))}
    </section>
  );

  return (
    <div className="app">
      <TopBar agents={agents} connection={connection} sound={sound} onSound={setSound} onReset={actions.resetDemo} />

      <div className={waiting.length ? "alert alert--on" : "alert"} role="status">
        {waiting.length > 0 && (
          <>
            <span className="alert__dot" />
            <b>{joinNames(waiting.map((a) => a.name))}</b>
            {waiting.length === 1 ? " is" : " are"} waiting on you. Say “approve” or “deny, do this instead”.
            {waiting.length > 1 && (
              <button
                className="alert__all"
                disabled={approvingAll}
                onClick={async () => {
                  setApprovingAll(true);
                  try {
                    await actions.approveAll(waiting.map((a) => a.id));
                  } catch {
                    /* the ones that failed stay red and can be approved one by one */
                  } finally {
                    setApprovingAll(false);
                  }
                }}
              >
                {approvingAll ? "Approving…" : `Approve all (${waiting.length})`}
              </button>
            )}
          </>
        )}
      </div>

      <RulesStrip rules={rules} agents={agents} onRemove={(id) => void actions.removeRule(id).catch(() => {})} />

      <main className={showPreview && !previewHidden ? "floor floor--preview" : "floor"}>
        {agents.length === 0 ? (
          <div className="empty">
            {connection === "offline" ? (
              <>
                <h2>Can't reach the server</h2>
                <p>
                  Looking for it at <code>{SERVER_URL}</code>. If it's the local server, start it with <code>cd server &amp;&amp; npm run dev</code>. If it's Nafay's codespace, ask him to restart it and set port 8787 to Public. This page reconnects on its own.
                </p>
              </>
            ) : (
              <h2>Opening the office…</h2>
            )}
          </div>
        ) : (
          view === "classic" ? (
          <section className="desks">
              <div className="office-head">
                <span className="office-head__eyebrow">Live office</span>
                <h2>
                  They ask. <b>You answer.</b>
                </h2>
              </div>
              {agents.map((a) => (
                <Desk key={a.id} agent={a} now={now} actions={actions} />
              ))}
            </section>
          ) : (
            <OfficeScene
              agents={agents}
              renderCard={(a) => <Desk agent={a} now={now} actions={actions} floating />}
              fallback={classicDesks}
            />
          )
        )}
        {showPreview && preset && (
          <LivePreview preset={preset.preset} theme={preset.theme} collapsed={previewHidden} onToggle={() => setPreviewHidden((v) => !v)} />
        )}
        <Feed items={feed} />
      </main>

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
