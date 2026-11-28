// Data layer for the Pentagon voice tools.
// Real mode: talks to /server over REST (see ../API.md).
// Mock mode: serves ../fixtures/agents.json from memory and fakes the same behaviour,
// so the notch works before the server is up.
//
// Switch: set SERVER_URL in the environment, or "server_url" in config.json next to this file.
// Empty / missing = mock mode.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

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

export interface Summary {
  agents: number;
  working: number;
  waiting: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
}

export interface ApprovalItem {
  agent_id: string;
  agent_name: string;
  approval: PendingApproval;
}

const DIR = import.meta.dir;

function readConfig(): { server_url?: string } {
  const p = join(DIR, "config.json");
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return {};
  }
}

export const SERVER_URL = (process.env.SERVER_URL || readConfig().server_url || "").replace(/\/$/, "");
export const MODE: "real" | "mock" = SERVER_URL ? "real" : "mock";

// ---------- real server ----------

async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(SERVER_URL + path, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Can't reach the Pentagon server at ${SERVER_URL}. Is it running?`);
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not json */
  }
  if (!res.ok) throw new Error(data?.error || `Server returned ${res.status} for ${method} ${path}`);
  return data as T;
}

// ---------- mock ----------

let mockAgents: Agent[] | null = null;

function mock(): Agent[] {
  if (!mockAgents) {
    const p = join(DIR, "..", "fixtures", "agents.json");
    mockAgents = JSON.parse(readFileSync(p, "utf8")) as Agent[];
  }
  return mockAgents;
}

function find(idOrName: string): Agent {
  const key = idOrName.trim().toLowerCase();
  const a = mock().find((x) => x.id === key || x.name.toLowerCase() === key);
  if (!a) throw new Error(`No agent called "${idOrName}". Agents: ${mock().map((x) => x.name).join(", ")}.`);
  return a;
}

function touch(a: Agent, last: string) {
  a.last_action = last;
  a.updated_at = new Date().toISOString();
}

function mockDecide(a: Agent, decision: "approve" | "deny", note?: string): Agent {
  const p = a.pending_approval;
  if (!p) throw new Error(`${a.name} has nothing waiting for approval.`);
  a.pending_approval = null;
  a.status = "working";
  touch(a, decision === "approve" ? `Approved: ${p.action}` : `Denied: ${p.action}${note ? ` (${note})` : ""}`);
  return a;
}

// ---------- public API (mirrors API.md) ----------

export async function getAgents(): Promise<Agent[]> {
  if (MODE === "real") return http("GET", "/agents");
  return mock();
}

export async function getAgent(id: string): Promise<Agent> {
  if (MODE === "real") return http("GET", `/agents/${encodeURIComponent(id)}`);
  return find(id);
}

export async function getSummary(): Promise<Summary> {
  if (MODE === "real") return http("GET", "/summary");
  const a = mock();
  return {
    agents: a.length,
    working: a.filter((x) => x.status === "working").length,
    waiting: a.filter((x) => x.status === "waiting").length,
    tokens_in: a.reduce((s, x) => s + x.tokens_in, 0),
    tokens_out: a.reduce((s, x) => s + x.tokens_out, 0),
    cost_usd: a.reduce((s, x) => s + x.cost_usd, 0),
  };
}

export async function getApprovals(): Promise<ApprovalItem[]> {
  if (MODE === "real") return http("GET", "/approvals");
  return mock()
    .filter((x) => x.pending_approval)
    .map((x) => ({ agent_id: x.id, agent_name: x.name, approval: x.pending_approval! }))
    .sort((a, b) => a.approval.created_at.localeCompare(b.approval.created_at));
}

export async function decide(decision: "approve" | "deny", agent?: string, note?: string): Promise<Agent> {
  const body = note ? { note } : {};
  if (MODE === "real") {
    const path = agent ? `/agents/${encodeURIComponent(agent)}/${decision}` : `/approvals/next/${decision}`;
    return http("POST", path, body);
  }
  if (agent) return mockDecide(find(agent), decision, note);
  const next = (await getApprovals())[0];
  if (!next) throw new Error("Nothing is waiting for approval right now.");
  return mockDecide(find(next.agent_id), decision, note);
}

export async function setPaused(agent: string, paused: boolean): Promise<Agent> {
  if (MODE === "real") return http("POST", `/agents/${encodeURIComponent(agent)}/${paused ? "pause" : "resume"}`);
  const a = find(agent);
  if (paused) {
    if (a.status === "paused") throw new Error(`${a.name} is already paused.`);
    a.status = "paused";
    touch(a, "Paused by you");
  } else {
    if (a.status !== "paused") throw new Error(`${a.name} isn't paused.`);
    a.status = a.pending_approval ? "waiting" : a.current_task ? "working" : "idle";
    touch(a, "Resumed by you");
  }
  return a;
}

export async function resetDemo(): Promise<Agent[]> {
  if (MODE === "real") return http("POST", "/demo/reset");
  mockAgents = null;
  return mock();
}

export async function assignTask(prompt: string, agent?: string): Promise<Agent> {
  if (MODE === "real") return http("POST", "/tasks", agent ? { agent_id: agent, prompt } : { prompt });
  const a = agent ? find(agent) : mock().find((x) => x.status === "idle");
  if (!a) throw new Error("Nobody is idle right now. Name an agent to give it to.");
  a.current_task = prompt;
  a.status = "working";
  touch(a, `Started: ${prompt}`);
  return a;
}
