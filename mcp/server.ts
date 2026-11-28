// Pentagon VoiceOS integration: an MCP server over stdio.
// Every tool returns JSON the VoiceOS agent narrates from, plus `_voiceos_glance`
// blocks that render as the notch card. Facts on the card are always in the JSON too.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as api from "./api.ts";
import type { Agent } from "./api.ts";

// ---------- helpers ----------

type Block = Record<string, unknown>;

// Same shape as the SDK's glanceResult(): spread into the result JSON.
function glanceResult(blocks: Block[]) {
  return { _voiceos_glance: { blocks: blocks.slice(0, 3) } };
}

function reply(data: Record<string, unknown>, blocks: Block[]) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify({ ...data, ...glanceResult(blocks) }) }],
  };
}

const usd = (n: number) => (n >= 1 ? `$${n.toFixed(2)}` : n >= 0.01 ? `$${n.toFixed(3)}` : `${(n * 100).toFixed(2)}¢`);
const usdSpoken = (n: number) => (n >= 0.01 ? `$${n.toFixed(n >= 1 ? 2 : 3)}` : `${(n * 100).toFixed(2)} cents`);
const tok = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const STATUS: Record<string, string> = {
  working: "Working",
  idle: "Idle",
  waiting: "Needs you",
  paused: "Paused",
};

function agentLine(a: Agent): string {
  if (a.status === "waiting" && a.pending_approval) return `${a.name} is waiting on you: ${a.pending_approval.action}.`;
  if (a.status === "working") return `${a.name} is working on ${a.current_task ?? "a task"}.`;
  if (a.status === "paused") return `${a.name} is paused.`;
  return `${a.name} is idle.`;
}

function clean(s?: string | null): string | undefined {
  const t = (s ?? "").trim();
  return t ? t : undefined;
}

// ---------- server ----------

function buildServer(): McpServer {
const server = new McpServer({ name: "pentagon", version: "1.0.0" });

// 1. approve_pending (key demo moment)
server.registerTool(
  "approve_pending",
  {
    title: "Approve or deny an agent",
    description:
      "Approve or deny ONE pending request from an AI agent in the Pentagon office. Use when the user says approve, deny, yes go ahead, no, or 'deny, do X instead'. Put any instruction like 'do X instead' in note. Leave agent empty to act on the oldest pending request. Call it once per user command; only call it again for other agents if the user says 'approve all' or names them.",
    inputSchema: {
      decision: z.enum(["approve", "deny"]).describe("approve or deny"),
      note: z.string().optional().describe("Optional instruction passed to the agent, e.g. 'use npm run test:unit instead'"),
      agent: z.string().optional().describe("Agent name, e.g. Nova. Empty = oldest pending request"),
      always: z.boolean().optional().describe("true when the user says 'and always allow that': future identical requests auto-approve"),
      for_all_agents: z.boolean().optional().describe("With always: apply the rule to every agent, not just this one"),
    },
  },
  async ({ decision, note, agent, always, for_all_agents }) => {
    const d = String(decision).trim().toLowerCase();
    if (d !== "approve" && d !== "deny") throw new Error(`Decision must be approve or deny, got "${decision}".`);
    const before = await api.getApprovals();
    const target = clean(agent);
    const item = target
      ? before.find((x) => x.agent_id === target.toLowerCase() || x.agent_name.toLowerCase() === target.toLowerCase())
      : before[0];
    const ruleOn = d === "approve" && !!always;
    const a = await api.decide(d, target, clean(note), ruleOn ? { forAll: !!for_all_agents } : undefined);
    const action = item?.approval.action ?? "the request";
    const left = before.length - 1;
    const summary =
      `${d === "approve" ? "Approved" : "Denied"} ${a.name}: ${action}.` +
      (note ? ` Told it: ${note}.` : "") +
      (ruleOn ? ` ${for_all_agents ? "Every agent" : a.name} can now do that without asking.` : "") +
      (left > 0 ? ` ${left} more waiting.` : " Nothing else waiting.");
    return reply(
      { summary, decision: d, agent: a.name, action, note: clean(note) ?? null, always_allowed: ruleOn, still_waiting: Math.max(left, 0), agent_state: a },
      [
        { type: "header", icon: d === "approve" ? "checkmark.circle" : "xmark.circle", title: `${d === "approve" ? "Approved" : "Denied"} · ${a.name}`, trailing: STATUS[a.status] },
        { type: "list", rows: [{ title: action, subtitle: note ? `Note: ${note}` : a.role, trailing: d === "approve" ? "Go" : "Stop" }] },
        { type: "badges", items: [{ label: left > 0 ? `${left} more waiting` : "Queue clear" }, ...(ruleOn ? [{ label: "Always allowed" }] : [])] },
      ],
    );
  },
);

// 1b. pending_approvals (read: what needs me?)
server.registerTool(
  "pending_approvals",
  {
    title: "Pending approvals",
    description:
      "List what the AI agents in the Pentagon office are waiting for the user to approve. Use when the user asks what's pending, what needs approval, or 'anything for me?'.",
    inputSchema: {},
  },
  async () => {
    const items = await api.getApprovals();
    const summary =
      items.length === 0
        ? "Nothing is waiting for approval."
        : items.map((x) => `${x.agent_name} wants to ${x.approval.action.toLowerCase()}, because ${x.approval.reason.toLowerCase()}.`).join(" ");
    return reply(
      { summary, pending: items },
      [
        { type: "header", icon: "hand.raised", title: "Waiting on you", trailing: String(items.length) },
        items.length
          ? { type: "list", rows: items.slice(0, 6).map((x) => ({ title: `${x.agent_name}: ${x.approval.action}`, subtitle: x.approval.reason, trailing: "Approve?" })) }
          : { type: "badges", items: [{ label: "All clear" }] },
      ],
    );
  },
);

// 2. office_status
server.registerTool(
  "office_status",
  {
    title: "Office status",
    description:
      "Show what every AI agent in the Pentagon office is doing right now: status, current task, and anything waiting for approval. Use when the user asks how the office or team is doing, who's working, or what's going on.",
    inputSchema: {},
  },
  async () => {
    const [agents, s] = await Promise.all([api.getAgents(), api.getSummary()]);
    const summary = `${s.working} of ${s.agents} agents working, ${s.waiting} waiting on you. ` + agents.map(agentLine).join(" ");
    return reply(
      { summary, totals: s, agents: agents.map((a) => ({ name: a.name, role: a.role, status: a.status, current_task: a.current_task, last_action: a.last_action, pending_approval: a.pending_approval })) },
      [
        { type: "header", icon: "building.2", title: "Pentagon office", trailing: `${s.agents} agents` },
        { type: "stats", items: [
          { label: "Working", value: String(s.working) },
          { label: "Need you", value: String(s.waiting), tone: s.waiting ? "warning" : "neutral" },
          { label: "Spent", value: usd(s.cost_usd) },
        ] },
        { type: "list", rows: agents.slice(0, 6).map((a) => ({
          title: a.name,
          subtitle: a.pending_approval ? a.pending_approval.action : a.current_task ?? a.last_action ?? a.role,
          trailing: STATUS[a.status] ?? a.status,
        })) },
      ],
    );
  },
);

// 3. agent_cost
server.registerTool(
  "agent_cost",
  {
    title: "Agent cost",
    description:
      "Report tokens used and dollars spent by the Pentagon AI agents, for one agent or the whole office. Use when the user asks how much an agent or the team has cost or how many tokens were used.",
    inputSchema: {
      agent: z.string().optional().describe("Agent name, e.g. Atlas. Empty = whole office"),
    },
  },
  async ({ agent }) => {
    const target = clean(agent);
    if (target) {
      const a = await api.getAgent(target);
      const summary = `${a.name} has used ${a.tokens_in.toLocaleString()} input and ${a.tokens_out.toLocaleString()} output tokens, about ${usdSpoken(a.cost_usd)}.`;
      return reply(
        { summary, agent: a.name, tokens_in: a.tokens_in, tokens_out: a.tokens_out, cost_usd: a.cost_usd },
        [
          { type: "header", icon: "dollarsign.circle", title: `${a.name} · cost`, trailing: a.role },
          { type: "stats", items: [
            { label: "Spent", value: usd(a.cost_usd) },
            { label: "Tokens in", value: tok(a.tokens_in) },
            { label: "Tokens out", value: tok(a.tokens_out) },
          ] },
        ],
      );
    }
    const [agents, s] = await Promise.all([api.getAgents(), api.getSummary()]);
    const summary = `The office has spent about ${usdSpoken(s.cost_usd)} so far: ` + agents.map((a) => `${a.name} ${usdSpoken(a.cost_usd)}`).join(", ") + ".";
    return reply(
      { summary, totals: s, per_agent: agents.map((a) => ({ name: a.name, cost_usd: a.cost_usd, tokens_in: a.tokens_in, tokens_out: a.tokens_out })) },
      [
        { type: "header", icon: "dollarsign.circle", title: "Office spend", trailing: usd(s.cost_usd) },
        { type: "stats", items: [
          { label: "Total", value: usd(s.cost_usd) },
          { label: "Tokens in", value: tok(s.tokens_in) },
          { label: "Tokens out", value: tok(s.tokens_out) },
        ] },
        agents.length >= 2
          ? { type: "bars", labels: agents.slice(0, 7).map((a) => a.name), values: agents.slice(0, 7).map((a) => Number(a.cost_usd.toFixed(8))) }
          : { type: "divider" },
      ],
    );
  },
);

// 4. pause_agent / resume
server.registerTool(
  "pause_agent",
  {
    title: "Pause or resume an agent",
    description:
      "Pause an AI agent in the Pentagon office, or resume it. Use when the user says pause, stop, hold, resume, or continue an agent. Set resume to true to resume.",
    inputSchema: {
      agent: z.string().describe("Agent name, e.g. Atlas"),
      resume: z.boolean().optional().describe("true = resume, false or empty = pause"),
    },
  },
  async ({ agent, resume }) => {
    const target = clean(agent);
    if (!target) throw new Error("Say which agent to pause or resume.");
    const a = await api.setPaused(target, !resume);
    const summary = resume ? `${a.name} is back to ${STATUS[a.status].toLowerCase()}.` : `${a.name} is paused.`;
    return reply(
      { summary, agent: a.name, status: a.status, current_task: a.current_task },
      [
        { type: "header", icon: resume ? "play.circle" : "pause.circle", title: `${a.name} ${resume ? "resumed" : "paused"}`, trailing: STATUS[a.status] },
        { type: "list", rows: [{ title: a.current_task ?? "No task", subtitle: a.role, trailing: STATUS[a.status] }] },
      ],
    );
  },
);

// 5. assign_task (cut first if short on time)
server.registerTool(
  "assign_task",
  {
    title: "Give an agent a task",
    description:
      "Give one small extra task to one AI agent in the Pentagon office, e.g. 'Atlas, add a hint button'. An idle agent starts now; a busy one gets it as its next task. Not for starting a whole new project: 'make an escape room' or 'build a website' use reset_demo instead.",
    inputSchema: {
      prompt: z.string().describe("The task, in the user's words"),
      agent: z.string().optional().describe("Agent name, e.g. Pixel. Empty = first idle agent"),
    },
  },
  async ({ prompt, agent }) => {
    const p = clean(prompt);
    if (!p) throw new Error("Say what the task is.");
    const a = await api.assignTask(p, clean(agent));
    const queued = (a.queued_tasks ?? []).includes(p) && a.current_task !== p;
    const pos = queued ? (a.queued_tasks ?? []).indexOf(p) + 1 : 0;
    const summary = queued ? `Queued for ${a.name}: ${p}. It's up ${pos === 1 ? "next" : `number ${pos}`}.` : `${a.name} is on it: ${p}.`;
    return reply(
      { summary, agent: a.name, task: p, status: a.status, queued, queue_position: pos || null },
      [
        { type: "header", icon: "paperplane", title: queued ? `Queued for ${a.name}` : `Task to ${a.name}`, trailing: STATUS[a.status] },
        { type: "list", rows: [{ title: p, subtitle: a.role, trailing: queued ? (pos === 1 ? "Up next" : `#${pos}`) : "Started" }] },
      ],
    );
  },
);

// 7. allow_always
server.registerTool(
  "allow_always",
  {
    title: "Always allow an action",
    description:
      "Create an 'always allow' rule so matching agent requests auto-approve without asking, e.g. 'always let Nova run npm test'. Also releases anything already waiting that matches. Use when the user says always allow, stop asking about, or trust an agent with something.",
    inputSchema: {
      match: z.string().describe("Text the action must contain, e.g. 'npm test' or 'README.md'"),
      agent: z.string().optional().describe("Agent name, e.g. Nova. Empty = every agent"),
    },
  },
  async ({ match, agent }) => {
    const m = clean(match);
    if (!m) throw new Error("Say what to always allow, like 'npm test'.");
    const target = clean(agent);
    const rule = await api.addRule(m, target);
    const who = target ? target.charAt(0).toUpperCase() + target.slice(1) : "Every agent";
    const summary = `${who} won't ask about "${m}" anymore.` + (rule.uses ? ` Released ${rule.uses} waiting request${rule.uses > 1 ? "s" : ""}.` : "");
    return reply(
      { summary, rule },
      [
        { type: "header", icon: "checkmark.shield", title: "Always allowed", trailing: who },
        { type: "list", rows: [{ title: m, subtitle: target ? `Only ${who}` : "All agents", trailing: rule.uses ? `Used ${rule.uses}×` : "New rule" }] },
      ],
    );
  },
);

// 8. set_budget
server.registerTool(
  "set_budget",
  {
    title: "Set an agent budget",
    description:
      "Set a spending cap in US dollars for one agent or every agent. At the cap the agent pauses; raising it resumes the agent. Convert cents to dollars: 'one cent' = 0.01, 'a fifth of a cent' = 0.002. Use usd 0 to remove the budget. Use when the user says give X a budget, cap spending, or give X more money.",
    inputSchema: {
      usd: z.number().describe("Budget in US dollars, e.g. 0.002. 0 = remove the budget"),
      agent: z.string().optional().describe("Agent name, e.g. Pixel. Empty = every agent"),
    },
  },
  async ({ usd: amount, agent }) => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 0) throw new Error("Budget must be a dollar amount like 0.01.");
    const cap = n === 0 ? null : n;
    const target = clean(agent);
    const agents = await api.setBudget(cap, target);
    const names = target ? agents.map((a) => a.name).join(", ") : "Every agent";
    const summary = cap === null ? `Removed the budget for ${names}.` : `${names} now has a budget of ${usdSpoken(cap)}.`;
    return reply(
      { summary, budget_usd: cap, agents: agents.map((a) => ({ name: a.name, status: a.status, cost_usd: a.cost_usd, budget_usd: a.budget_usd ?? cap })) },
      [
        { type: "header", icon: "gauge", title: cap === null ? "Budget removed" : `Budget ${usd(cap)}`, trailing: names },
        { type: "list", rows: agents.slice(0, 6).map((a) => ({ title: a.name, subtitle: `Spent ${usd(a.cost_usd)}${cap ? ` of ${usd(cap)}` : ""}`, trailing: STATUS[a.status] ?? a.status })) },
      ],
    );
  },
);

const DEFAULT_ROOM = "an escape room called The Locked Study, set in a dusty Victorian study";

// 6. reset_demo
server.registerTool(
  "reset_demo",
  {
    title: "Reset the demo",
    description:
      "Start a team build in the Pentagon office: all the agents restart and build one project together while asking you for approvals. Use when the user says make, build or start an escape room, a website, a game or a site for something, or says reset the demo or start over. For an escape room set preset 'escape' (theme optional, e.g. 'a pirate ship escape room'). For a website set preset 'site' and theme to what it is for, e.g. 'a bakery called Crumbs'. Leave both empty to restart whatever is running.",
    inputSchema: {
      preset: z.enum(["signup", "site", "escape"]).optional().describe("'escape' = agents build a playable escape room; 'site' = a website; 'signup' = coding demo. Empty = keep current"),
      theme: z.string().optional().describe("Only a short name or setting, e.g. 'a bakery called Crumbs' or 'a pirate ship escape room'. Never instructions. Usually leave empty for an escape room"),
    },
  },
  async ({ preset, theme }) => {
    // Only pass a short "what is it" description. VoiceOS sometimes adds instructions
    // ("don't ask for approvals...") that would end up in the agents' prompts.
    let t0 = clean(theme);
    if (t0 && (t0.length > 70 || /approv|allow|permission|do not|don't|automatic|ignore|skip|instruction/i.test(t0))) t0 = undefined;
    let p = preset === "site" || preset === "signup" || preset === "escape" ? preset : t0 ? (/escape/i.test(t0) ? "escape" : "site") : undefined;
    if (!p && /escape/i.test(String(theme ?? ""))) p = "escape";
    // An escape room without its own clear setting gets the tested default room (fixed text, fixed style).
    if (p === "escape" && (!t0 || /^\s*(an? )?(playable |simple |fun |small )*escape room\W*$/i.test(t0))) t0 = DEFAULT_ROOM;
    // A plain "reset the demo": keep whatever is running, but never carry over a theme with instructions in it.
    if (!p && !t0) {
      try {
        const h = await api.getHealth();
        if (h.preset === "escape" && h.site_theme && (h.site_theme.length > 90 || /approv|allow|permission|do not|don't|automatic/i.test(h.site_theme))) { p = "escape"; t0 = DEFAULT_ROOM; }
      } catch { /* health is optional */ }
    }
    theme = t0;
    const t = clean(theme);
    const agents = await api.resetDemo({ preset: p, theme: t });
    const room = t?.match(/called ([^,]+)/i)?.[1]?.trim() ?? t ?? "an escape room";
    const summary =
      p === "escape"
        ? `Starting fresh: ${agents.map((a) => a.name).join(", ")} are building the escape room ${/escape/i.test(room) ? "" : `"${room}" `}together. Watch for their approval requests.`.replace("room an escape room", "room")
        : p === "site"
        ? `Starting fresh: ${agents.map((a) => a.name).join(", ")} are building a website${t ? ` for ${t}` : ""}. You'll see it at /site on the server.`
        : `Demo reset. ${agents.map((a) => a.name).join(", ")} are starting fresh, cost back to zero.`;
    return reply(
      { summary, agents: agents.map((a) => ({ name: a.name, status: a.status, current_task: a.current_task })) },
      [
        { type: "header", icon: "arrow.counterclockwise", title: p === "escape" ? "Building an escape room" : p === "site" ? "Building a website" : "Demo reset", trailing: p === "escape" ? room : t ?? `${agents.length} agents` },
        { type: "list", rows: agents.slice(0, 6).map((a) => ({ title: a.name, subtitle: a.current_task ?? a.role, trailing: STATUS[a.status] ?? a.status })) },
      ],
    );
  },
);

return server;
}

// ---------- transports ----------
// Default: stdio (VoiceOS local-mcp / manifest install).
// `bun server.ts --http` (or MCP_HTTP_PORT): Streamable HTTP at http://localhost:8790/mcp,
// for VoiceOS builds that connect to an MCP server URL.

const modeNote = `${api.MODE} mode${api.MODE === "real" ? ` against ${api.SERVER_URL}` : " (fixtures)"}`;
const httpPort = process.argv.includes("--http") ? Number(process.env.MCP_HTTP_PORT || 8790) : Number(process.env.MCP_HTTP_PORT || 0);

if (httpPort) {
  const { createServer } = await import("node:http");
  const { StreamableHTTPServerTransport } = await import("@modelcontextprotocol/sdk/server/streamableHttp.js");
  createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const path = (req.url || "").split("?")[0];
    if (path !== "/mcp" && path !== "/") return res.writeHead(404).end("Use /mcp");
    if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body: unknown;
    try { body = raw ? JSON.parse(raw) : undefined; } catch { return res.writeHead(400).end("Bad JSON"); }
    // Stateless: a fresh server + transport per request.
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  }).listen(httpPort, () => console.error(`[pentagon-mcp] HTTP MCP on http://localhost:${httpPort}/mcp, ${modeNote}`));
} else {
  await buildServer().connect(new StdioServerTransport());
  console.error(`[pentagon-mcp] stdio, ${modeNote}`);
}
