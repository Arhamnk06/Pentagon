// Mirrors API.md. Keep in sync.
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
  budget_usd: number | null; // auto-pause when cost_usd reaches this; null = no limit
  queued_tasks: string[]; // tasks waiting for this agent, next first
}

export type Decision = { decision: "approve" | "deny"; note?: string };

/** "Always allow": future approvals whose action contains `match` (case-insensitive) are auto-approved. */
export interface Rule {
  id: string;
  agent_id: string | null; // null = any agent
  match: string; // e.g. "Run command: npm test"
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
  | { type: "budget_hit"; agent_id: string; budget_usd: number; cost_usd: number }
  | { type: "challenge"; state: "off" | "running" | "escaped" | "alarm" | "too_cautious"; text: string };
