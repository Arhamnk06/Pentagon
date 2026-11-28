// Mirrors API.md (owned by Nafay). Keep in sync, don't extend.
export type AgentStatus = "working" | "idle" | "waiting" | "paused";

export interface PendingApproval {
  id: string;
  action: string;
  reason: string;
  created_at: string;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  status: AgentStatus;
  current_task: string | null;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  pending_approval: PendingApproval | null;
  last_action: string | null;
  updated_at: string;
  /** Spending cap; the agent auto-pauses at it. Optional so older servers still work. */
  budget_usd?: number | null;
  /** Tasks waiting for this agent, next first. */
  queued_tasks?: string[];
}

export interface Rule {
  id: string;
  agent_id: string | null;
  match: string;
  created_at: string;
  uses: number;
}

export type LiveMessage =
  | { type: "snapshot"; agents: Agent[] }
  | { type: "agent_update"; agent: Agent }
  | { type: "approval_requested"; agent_id: string; approval: PendingApproval }
  | { type: "log"; agent_id: string; text: string; ts: string }
  | { type: "rules"; rules: Rule[] }
  | { type: "auto_approved"; agent_id: string; action: string; rule: Rule }
  | { type: "budget_hit"; agent_id: string; budget_usd: number; cost_usd: number };
