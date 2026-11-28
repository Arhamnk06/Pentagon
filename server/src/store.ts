import { EventEmitter } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { DEFAULT_AGENTS } from "./defaultAgents.js";
import { fileURLToPath } from "node:url";
import type { Agent, Decision, LiveMessage, PendingApproval, Rule } from "./types.js";

// $ per 1M tokens, picked from AGENT_MODEL (override with PRICE_IN / PRICE_OUT).
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
const [defIn, defOut] = PRICES[process.env.AGENT_MODEL ?? "claude-haiku-5-5"] ?? [0.1, 0.5];
export const PRICE_IN = Number(process.env.PRICE_IN ?? defIn);
export const PRICE_OUT = Number(process.env.PRICE_OUT ?? defOut);

const fixturePath = fileURLToPath(new URL("../../fixtures/agents.json", import.meta.url));
const now = () => new Date().toISOString();

/** In-memory source of truth. Routes, the mock simulator and (later) real agent loops all go through here. */
class Store extends EventEmitter {
  agents = new Map<string, Agent>();
  private waiters = new Map<string, (d: Decision) => void>();
  private resumeWaiters = new Map<string, () => void>();
  private approvalSeq = 100; // fixture uses low ids
  /** Bumped by reset; running loops compare against it and quit when it changes. */
  epoch = 0;
  rules: Rule[] = [];
  private budgetPaused = new Set<string>();
  private ruleSeq = 1;

  load() {
    // The repo fixture when it exists (local dev), else the bundled copy (deployed with only /server).
    const list: Agent[] = existsSync(fixturePath) ? JSON.parse(readFileSync(fixturePath, "utf8")) : structuredClone(DEFAULT_AGENTS);
    for (const a of list) this.agents.set(a.id, { ...a, budget_usd: a.budget_usd ?? null, queued_tasks: a.queued_tasks ?? [], updated_at: now() });
    // Fixture approvals have no waiting loop; that's fine, resolve just clears them.
  }

  list() {
    return [...this.agents.values()];
  }

  /** Accepts id or name, case-insensitive. */
  find(idOrName: string): Agent | undefined {
    const k = idOrName.trim().toLowerCase();
    return this.agents.get(k) ?? this.list().find((a) => a.name.toLowerCase() === k);
  }

  private emitLive(msg: LiveMessage) {
    this.emit("live", msg);
  }

  update(id: string, patch: Partial<Agent>): Agent {
    const a = this.agents.get(id);
    if (!a) throw new Error(`unknown agent ${id}`);
    Object.assign(a, patch, { updated_at: now() });
    this.emitLive({ type: "agent_update", agent: a });
    return a;
  }

  log(agentId: string, text: string) {
    this.update(agentId, { last_action: text });
    this.emitLive({ type: "log", agent_id: agentId, text, ts: now() });
  }

  addUsage(id: string, tokensIn: number, tokensOut: number) {
    const a = this.agents.get(id)!;
    const tIn = a.tokens_in + tokensIn;
    const tOut = a.tokens_out + tokensOut;
    // 8 decimals so tiny Haiku costs still add up; displays round further.
    const cost = Math.round(((tIn / 1e6) * PRICE_IN + (tOut / 1e6) * PRICE_OUT) * 1e8) / 1e8;
    const updated = this.update(id, { tokens_in: tIn, tokens_out: tOut, cost_usd: cost });
    this.checkBudget(id);
    return updated;
  }

  /** Set (or clear with null) an agent's spending cap. Pauses at once if it's already over. */
  setBudget(id: string, usd: number | null) {
    const a = this.update(id, { budget_usd: usd });
    this.log(id, usd === null ? "Budget removed" : `Budget set to $${usd}`);
    // Paused by its old budget and now under the new one: carry on.
    if (this.budgetPaused.has(id) && a.status === "paused" && (usd === null || a.cost_usd < usd)) {
      this.budgetPaused.delete(id);
      this.resume(id);
    }
    this.checkBudget(id);
    return a;
  }

  private checkBudget(id: string) {
    const a = this.agents.get(id)!;
    if (a.budget_usd === null || a.cost_usd < a.budget_usd || a.status === "paused") return;
    this.update(id, { status: "paused" });
    this.budgetPaused.add(id);
    this.log(id, `Hit its $${a.budget_usd} budget, paused. Raise the budget to continue.`);
    this.emitLive({ type: "budget_hit", agent_id: id, budget_usd: a.budget_usd, cost_usd: a.cost_usd });
  }

  addRule(match: string, agentId: string | null): Rule {
    const rule: Rule = { id: `rule_${this.ruleSeq++}`, agent_id: agentId, match: match.trim(), created_at: now(), uses: 0 };
    this.rules.push(rule);
    this.emitLive({ type: "rules", rules: this.rules });
    return rule;
  }

  removeRule(id: string): boolean {
    const before = this.rules.length;
    this.rules = this.rules.filter((r) => r.id !== id);
    if (this.rules.length !== before) this.emitLive({ type: "rules", rules: this.rules });
    return this.rules.length !== before;
  }

  clearRules() {
    this.rules = [];
    this.emitLive({ type: "rules", rules: this.rules });
  }

  private matchingRule(agentId: string, action: string) {
    const a = action.toLowerCase();
    return this.rules.find((r) => (!r.agent_id || r.agent_id === agentId) && a.includes(r.match.toLowerCase()));
  }

  /** Agent loops call this and await the human's answer. Matching "always allow" rules answer at once. */
  requestApproval(id: string, action: string, reason: string): Promise<Decision> {
    const rule = this.matchingRule(id, action);
    if (rule) {
      rule.uses++;
      this.log(id, `Auto-approved by rule: ${action}`);
      this.emitLive({ type: "auto_approved", agent_id: id, action, rule });
      this.emitLive({ type: "rules", rules: this.rules });
      return Promise.resolve({ decision: "approve" });
    }
    const approval: PendingApproval = { id: `apr_${this.approvalSeq++}`, action, reason, created_at: now() };
    this.update(id, { status: "waiting", pending_approval: approval });
    this.emitLive({ type: "approval_requested", agent_id: id, approval });
    return this.waitFor(id);
  }

  /** Await the decision on an approval that's already pending (e.g. one loaded from the fixture). */
  waitFor(id: string): Promise<Decision> {
    return new Promise((resolve) => this.waiters.set(id, resolve));
  }

  /** Called by /approve and /deny. Returns false if nothing is pending. */
  resolveApproval(id: string, d: Decision): boolean {
    const a = this.agents.get(id);
    if (!a?.pending_approval) return false;
    const { action } = a.pending_approval;
    this.update(id, { status: "working", pending_approval: null });
    this.log(id, `${d.decision === "approve" ? "Approved" : "Denied"}: ${action}${d.note ? ` (${d.note})` : ""}`);
    this.waiters.get(id)?.(d);
    this.waiters.delete(id);
    return true;
  }

  /** Stop every loop: bump the epoch and release anything awaiting an approval or a resume. */
  cancelAll() {
    this.epoch++;
    this.budgetPaused.clear();
    for (const [, w] of this.waiters) w({ decision: "deny", note: "reset" });
    for (const [, r] of this.resumeWaiters) r();
    this.waiters.clear();
    this.resumeWaiters.clear();
  }

  oldestPending(): Agent | undefined {
    return this.list()
      .filter((a) => a.pending_approval)
      .sort((x, y) => x.pending_approval!.created_at.localeCompare(y.pending_approval!.created_at))[0];
  }

  pause(id: string) {
    return this.update(id, { status: "paused" });
  }

  resume(id: string) {
    const a = this.agents.get(id)!;
    const status = a.pending_approval ? "waiting" : a.current_task ? "working" : "idle";
    this.update(id, { status });
    this.resumeWaiters.get(id)?.();
    this.resumeWaiters.delete(id);
    this.emit("resumed", id);
    return a;
  }

  /** Agent loops await this between steps; resolves at once unless paused. */
  untilResumed(id: string): Promise<void> {
    if (this.agents.get(id)?.status !== "paused") return Promise.resolve();
    return new Promise((r) => this.resumeWaiters.set(id, r));
  }

  assignTask(id: string, prompt: string) {
    const a = this.update(id, { current_task: prompt, status: "working" });
    this.emit("task", id, prompt);
    this.log(id, `New task: ${prompt}`);
    return a;
  }

  summary() {
    const l = this.list();
    const sum = (f: (a: Agent) => number) => l.reduce((s, a) => s + f(a), 0);
    return {
      agents: l.length,
      working: l.filter((a) => a.status === "working").length,
      waiting: l.filter((a) => a.status === "waiting").length,
      tokens_in: sum((a) => a.tokens_in),
      tokens_out: sum((a) => a.tokens_out),
      cost_usd: Math.round(sum((a) => a.cost_usd) * 1e8) / 1e8,
    };
  }
}

export const store = new Store();
