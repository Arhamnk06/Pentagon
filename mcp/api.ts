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
  budget_usd?: number | null;
  queued_tasks?: string[];
}

export interface Rule {
  id: string;
  agent_id: string | null;
  match: string;
  created_at: string;
  uses: number;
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
  if (data === null)
    throw new Error(
      `The Pentagon server sent back something that isn't data for ${path}. Nafay's Codespace may be asleep, restarting, or its port 8787 set to private.`,
    );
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

let mockRules: Rule[] = [];
let ruleSeq = 1;
function newRule(match: string, agent_id: string | null): Rule {
  return { id: `rule_${ruleSeq++}`, agent_id, match, created_at: new Date().toISOString(), uses: 0 };
}

function find(idOrName: string): Agent {
  if (idOrName === "_none_") throw new Error("Nothing is waiting for approval right now.");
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

function summarize(a: Agent[]): Summary {
  return {
    agents: a.length,
    working: a.filter((x) => x.status === "working").length,
    waiting: a.filter((x) => x.status === "waiting").length,
    tokens_in: a.reduce((s, x) => s + x.tokens_in, 0),
    tokens_out: a.reduce((s, x) => s + x.tokens_out, 0),
    cost_usd: a.reduce((s, x) => s + x.cost_usd, 0),
  };
}

export async function getSummary(): Promise<Summary> {
  // Worked out from the agent list, so it always matches it and needs one less route.
  if (MODE === "real") return summarize(await http<Agent[]>("GET", "/agents"));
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

export async function decide(
  decision: "approve" | "deny",
  agent?: string,
  note?: string,
  always?: { forAll?: boolean },
): Promise<Agent> {
  const body: Record<string, unknown> = note ? { note } : {};
  if (decision === "approve" && always) {
    body.always = true;
    if (always.forAll) body.for_all = true;
  }
  if (MODE === "real") {
    const path = agent ? `/agents/${encodeURIComponent(agent)}/${decision}` : `/approvals/next/${decision}`;
    return http("POST", path, body);
  }
  const target = agent ? find(agent) : find(((await getApprovals())[0] ?? { agent_id: "" }).agent_id || "_none_");
  const action = target.pending_approval?.action;
  const a = mockDecide(target, decision, note);
  if (decision === "approve" && always && action) mockRules.push(newRule(action, always.forAll ? null : a.id));
  return a;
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

export async function getHealth(): Promise<{ preset?: string; site_theme?: string | null }> {
  if (MODE === "real") return http("GET", "/");
  return { preset: "signup", site_theme: null };
}

export async function resetDemo(opts: { preset?: "signup" | "site" | "escape"; theme?: string } = {}): Promise<Agent[]> {
  const body: Record<string, string> = {};
  if (opts.preset) body.preset = opts.preset;
  if (opts.theme) body.theme = opts.theme;
  if (MODE === "real") return http("POST", "/demo/reset", body);
  mockAgents = null;
  mockRules = [];
  return mock();
}

export async function assignTask(prompt: string, agent?: string): Promise<Agent> {
  if (MODE === "real") return http("POST", "/tasks", agent ? { agent_id: agent, prompt } : { prompt });
  const a = agent
    ? find(agent)
    : mock().find((x) => x.status === "idle") ?? [...mock()].sort((x, y) => (x.queued_tasks?.length ?? 0) - (y.queued_tasks?.length ?? 0))[0];
  if (a.status === "idle") {
    a.current_task = prompt;
    a.status = "working";
    touch(a, `Started: ${prompt}`);
  } else {
    a.queued_tasks = [...(a.queued_tasks ?? []), prompt];
    touch(a, `Queued: ${prompt}`);
  }
  return a;
}

export async function setBudget(usd: number | null, agent?: string): Promise<Agent[]> {
  if (MODE === "real") {
    if (agent) return [await http<Agent>("POST", `/agents/${encodeURIComponent(agent)}/budget`, { usd })];
    return http("POST", "/budget", { usd });
  }
  const list = agent ? [find(agent)] : mock();
  for (const a of list) {
    a.budget_usd = usd;
    touch(a, usd === null ? "Budget removed" : `Budget set to $${usd}`);
  }
  return list;
}

export async function addRule(match: string, agent?: string): Promise<Rule> {
  if (MODE === "real") return http("POST", "/rules", agent ? { match, agent_id: agent } : { match });
  const agentId = agent ? find(agent).id : null;
  const rule = newRule(match, agentId);
  mockRules.push(rule);
  for (const a of mock()) {
    const p = a.pending_approval;
    if (p && (!agentId || a.id === agentId) && p.action.toLowerCase().includes(match.toLowerCase())) {
      mockDecide(a, "approve");
      rule.uses++;
    }
  }
  return rule;
}
