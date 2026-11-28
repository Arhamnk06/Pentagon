import { fmtCost, fmtTokens, useAnimatedNumber } from "../format";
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
}

export function TopBar({ agents, connection, sound, onSound }: Props) {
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
