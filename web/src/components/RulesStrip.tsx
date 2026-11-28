import type { CSSProperties } from "react";
import { agentHue } from "../format";
import type { Agent, Rule } from "../types";
import { agentInk } from "./Robot";

/** "Always allowed: npm test (Nova) · used 3×". Click × to remove a rule. */
export function RulesStrip({ rules, agents, onRemove }: { rules: Rule[]; agents: Agent[]; onRemove: (id: string) => void }) {
  if (rules.length === 0) return null;
  const name = (id: string | null) => (id ? agents.find((a) => a.id === id)?.name ?? id : "everyone");
  return (
    <div className="rules">
      <span className="rules__label">Always allowed</span>
      {rules.map((r) => (
        <span key={r.id} className="rule" style={{ "--hue": r.agent_id ? agentHue(r.agent_id) : 170, "--ink": r.agent_id ? agentInk(r.agent_id, agentHue(r.agent_id)) : "#0d9488" } as CSSProperties}>
          <span className="mono">{r.match}</span>
          <span className="rule__who">{name(r.agent_id)}</span>
          {r.uses > 0 && <span className="rule__uses">used {r.uses}×</span>}
          <button className="rule__x" onClick={() => onRemove(r.id)} aria-label={`Remove rule ${r.match}`}>
            ×
          </button>
        </span>
      ))}
    </div>
  );
}
