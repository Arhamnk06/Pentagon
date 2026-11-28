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
}

export type Decision = { decision: "approve" | "deny"; note?: string };

export type LiveMessage =
  | { type: "snapshot"; agents: Agent[] }
  | { type: "agent_update"; agent: Agent }
  | { type: "approval_requested"; agent_id: string; approval: PendingApproval }
  | { type: "log"; agent_id: string; text: string; ts: string };
