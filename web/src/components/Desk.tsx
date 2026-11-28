import { useEffect, useState, type CSSProperties } from "react";
import { agentHue, fmtAgo, fmtCost, fmtTokens, plain, useAnimatedNumber } from "../format";
import type { OfficeActions } from "../useOffice";
import { Robot } from "./Robot";
import type { Agent, AgentStatus } from "../types";

const STATUS_LABEL: Record<AgentStatus, string> = {
  working: "Working",
  idle: "Idle",
  waiting: "Needs approval",
  paused: "Paused",
};

interface Props {
  agent: Agent;
  now: number;
  actions: OfficeActions;
  /** Compact card that floats above a robot in the 3D office. */
  floating?: boolean;
}

export function Desk({ agent, now, actions, floating = false }: Props) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = agent.pending_approval;
  const paused = agent.status === "paused";
  const budget = agent.budget_usd ?? null;
  const budgetHit = budget !== null && paused && agent.cost_usd >= budget;
  const upNext = agent.queued_tasks ?? [];

  // Fresh request, fresh note box.
  useEffect(() => {
    setNote("");
    setError(null);
  }, [pending?.id]);

  const tokensIn = useAnimatedNumber(agent.tokens_in);
  const tokensOut = useAnimatedNumber(agent.tokens_out);
  const cost = useAnimatedNumber(agent.cost_usd);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`desk desk--${agent.status}${budgetHit ? " desk--budget" : ""}${floating ? " desk--floating" : ""}`} style={{ "--hue": agentHue(agent.id) } as CSSProperties}>
      {budgetHit ? <div className="desk__flag desk__flag--budget">Out of budget</div> : pending && <div className="desk__flag">Waiting on you</div>}

      <header className="desk__head">
        <div className="avatar" aria-hidden>
          <span className="avatar__letter">{agent.name.charAt(0)}</span>
          <Robot id={agent.id} hue={agentHue(agent.id)} status={agent.status} budgetHit={budgetHit} />
          <span className="avatar__light" />
        </div>
        <div className="desk__who">
          <h2>{agent.name}</h2>
          <p>{agent.role}</p>
        </div>
        <span className="pill">
          {budgetHit ? "Budget hit" : STATUS_LABEL[agent.status]}
          {agent.status === "working" && <span className="typing" aria-hidden><i /><i /><i /></span>}
        </span>
      </header>

      <section className="desk__block">
        <label>Task</label>
        <p className={agent.current_task ? "desk__task" : "desk__task desk__task--none"} title={agent.current_task ?? undefined}>
          {agent.current_task ? plain(agent.current_task) : "No task. Free for work."}
        </p>
        {upNext.length > 0 && (
          <p className="desk__next" title={upNext.map(plain).join("\n")}>
            <b>Up next{upNext.length > 1 ? ` (${upNext.length})` : ""}:</b> {plain(upNext[0])}
          </p>
        )}
      </section>

      {pending ? (
        <section className="approval">
          <div className="approval__top">
            <label>Wants to</label>
            <span className="approval__age">waiting {fmtAgo(pending.created_at, now)}</span>
          </div>
          <p className="approval__action mono">{pending.action}</p>
          <p className="approval__reason">{plain(pending.reason)}</p>
          <input
            className="approval__note"
            placeholder="Note for the agent (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
          />
          <div className="approval__buttons">
            <button className="btn btn--approve" disabled={busy} onClick={() => run(() => actions.approve(agent.id, note))}>
              Approve
            </button>
            <button className="btn btn--deny" disabled={busy} onClick={() => run(() => actions.deny(agent.id, note))}>
              Deny
            </button>
          </div>
          <button className="approval__always" disabled={busy} onClick={() => run(() => actions.approveAlways(agent.id, note))}>
            Approve and always allow this
          </button>
        </section>
      ) : (
        <section className="desk__block">
          <label>Last action</label>
          <p className="desk__last mono">{agent.last_action ? plain(agent.last_action) : "Nothing yet"}</p>
        </section>
      )}

      {error && <p className="desk__error">{error}</p>}

      {budget !== null && (
        <div className={budgetHit ? "budget budget--hit" : "budget"}>
          <div className="budget__label">
            <span>Budget</span>
            <span className="mono">
              {fmtCost(agent.cost_usd)} / {fmtCost(budget)}
            </span>
          </div>
          <div className="budget__track">
            <div className="budget__fill" style={{ width: `${Math.min(100, budget > 0 ? (agent.cost_usd / budget) * 100 : 100)}%` }} />
          </div>
        </div>
      )}

      <footer className="desk__foot">
        <div className="stat">
          <label>In</label>
          <span className="mono">{fmtTokens(tokensIn)}</span>
        </div>
        <div className="stat">
          <label>Out</label>
          <span className="mono">{fmtTokens(tokensOut)}</span>
        </div>
        <div className="stat stat--cost">
          <label>Cost</label>
          <span className="mono">{fmtCost(cost)}</span>
        </div>
        <button
          className="btn btn--ghost"
          disabled={busy}
          onClick={() => run(() => (paused ? actions.resume(agent.id) : actions.pause(agent.id)))}
        >
          {paused ? "Resume" : "Pause"}
        </button>
      </footer>
    </article>
  );
}
