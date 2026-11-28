import { useEffect, useState } from "react";
import { fmtCost, fmtTokens, useAnimatedNumber } from "../format";
import { ModelBadge } from "./ModelBadge";
import type { Connection } from "../useOffice";
import type { Agent } from "../types";

const CONNECTION_LABEL: Record<Connection, string> = {
  connecting: "Connecting",
  live: "Live",
  offline: "Reconnecting",
};

interface Props {
  agents: Agent[];
  connection: Connection;
  sound: boolean;
  onSound: (on: boolean) => void;
  onReset: () => Promise<void>;
}

/** Two clicks to reset, so a stray click on stage can't wipe the run. */
function ResetButton({ onReset }: { onReset: () => Promise<void> }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(t);
  }, [armed]);

  const click = async () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    setBusy(true);
    setFailed(false);
    try {
      await onReset();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button className={armed ? "btn btn--ghost btn--small btn--armed" : "btn btn--ghost btn--small"} onClick={click} disabled={busy}>
      {busy ? "Resetting…" : armed ? "Click again to reset" : failed ? "Reset failed, retry" : "Reset demo"}
    </button>
  );
}

export function TopBar({ agents, connection, sound, onSound, onReset }: Props) {
  const working = agents.filter((a) => a.status === "working").length;
  const waiting = agents.filter((a) => a.pending_approval).length;
  const tokens = useAnimatedNumber(agents.reduce((s, a) => s + a.tokens_in + a.tokens_out, 0));
  const cost = useAnimatedNumber(agents.reduce((s, a) => s + a.cost_usd, 0));

  return (
    <header className="topbar">
      <div className="brand">
        <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden>
          <path d="M16 2 30 12.2 24.6 28.6H7.4L2 12.2Z" />
        </svg>
        <div>
          <h1>Pentagon</h1>
          <p>Agent control tower</p>
          <ModelBadge />
        </div>
      </div>

      <div className="stats">
        <div className="kpi">
          <span className="kpi__value">
            {working}
            <small>/{agents.length}</small>
          </span>
          <span className="kpi__label">Working</span>
        </div>
        <div className={waiting ? "kpi kpi--alert" : "kpi"}>
          <span className="kpi__value">{waiting}</span>
          <span className="kpi__label">Waiting on you</span>
        </div>
        <div className="kpi">
          <span className="kpi__value mono">{fmtTokens(tokens)}</span>
          <span className="kpi__label">Tokens</span>
        </div>
        <div className="kpi">
          <span className="kpi__value mono">{fmtCost(cost)}</span>
          <span className="kpi__label">Total cost</span>
        </div>
      </div>

      <div className="topbar__right">
        <ResetButton onReset={onReset} />
        <button className="btn btn--ghost btn--small" onClick={() => onSound(!sound)} title="Chime on new approvals">
          Sound {sound ? "on" : "off"}
        </button>
        <span className={`conn conn--${connection}`}>
          <span className="conn__dot" />
          {CONNECTION_LABEL[connection]}
        </span>
      </div>
    </header>
  );
}
