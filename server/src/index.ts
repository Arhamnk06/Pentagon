import "./env.js";
import express, { type Request, type Response } from "express";
import cors from "cors";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { store } from "./store.js";
import { startMock, resetMock } from "./mock.js";
import { startAgents, resetAgents, enqueueTask, MODEL, lastServedModel, preset, siteTheme, roomTheme, SITE_DIR } from "./agents.js";
import type { LiveMessage } from "./types.js";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const PORT = Number(process.env.PORT ?? 8787);
// Real Claude agents when a key is set, unless MOCK=1 forces the simulator.
const MOCK = process.env.MOCK === "1" || !process.env.ANTHROPIC_API_KEY;

store.load();
const app = express();
app.use(cors());
app.use(express.json());

const agentOr404 = (req: Request, res: Response) => {
  const a = store.find(String(req.params.id));
  if (!a) res.status(404).json({ error: `No agent called "${req.params.id}"` });
  return a;
};
const note = (req: Request) => (typeof req.body?.note === "string" && req.body.note.trim() ? req.body.note.trim() : undefined);

app.get("/", (_req, res) =>
  res.json({ ok: true, mock: MOCK, model: MOCK ? null : MODEL, last_served_model: MOCK ? null : lastServedModel, preset, site_theme: preset === "signup" ? null : preset === "escape" ? (roomTheme().includes("The Locked Study") ? "The Locked Study" : roomTheme()) : siteTheme, docs: "see API.md" }),
);
app.get("/agents", (_req, res) => res.json(store.list()));
app.get("/agents/:id", (req, res) => {
  const a = agentOr404(req, res);
  if (a) res.json(a);
});
app.get("/summary", (_req, res) => res.json(store.summary()));
app.get("/approvals", (_req, res) =>
  res.json(
    store
      .list()
      .filter((a) => a.pending_approval)
      .sort((x, y) => x.pending_approval!.created_at.localeCompare(y.pending_approval!.created_at))
      .map((a) => ({ agent_id: a.id, agent_name: a.name, approval: a.pending_approval })),
  ),
);

// `always: true` on approve also creates a rule for this exact action (this agent only, or any agent with `for_all: true`).
const approveOrDeny = (decision: "approve" | "deny", agentId: string, req: Request) => {
  const a = store.agents.get(agentId)!;
  const action = a.pending_approval?.action;
  if (decision === "approve" && req.body?.always === true && action) store.addRule(action, req.body?.for_all === true ? null : a.id);
  store.resolveApproval(a.id, { decision, note: note(req) });
};

for (const decision of ["approve", "deny"] as const) {
  app.post(`/agents/:id/${decision}`, (req, res) => {
    const a = agentOr404(req, res);
    if (!a) return;
    if (!a.pending_approval) return res.status(409).json({ error: `${a.name} has nothing waiting for approval` });
    approveOrDeny(decision, a.id, req);
    res.json(store.agents.get(a.id));
  });
  app.post(`/approvals/next/${decision}`, (req, res) => {
    const a = store.oldestPending();
    if (!a) return res.status(409).json({ error: "Nothing is waiting for approval" });
    approveOrDeny(decision, a.id, req);
    res.json(store.agents.get(a.id));
  });
}

// "Always allow" rules.
app.get("/rules", (_req, res) => res.json(store.rules));
app.post("/rules", (req, res) => {
  const match = typeof req.body?.match === "string" ? req.body.match.trim() : "";
  if (!match) return res.status(400).json({ error: 'match is required, e.g. "npm test"' });
  let agentId: string | null = null;
  if (req.body.agent_id) {
    const a = store.find(String(req.body.agent_id));
    if (!a) return res.status(404).json({ error: `No agent called "${req.body.agent_id}"` });
    agentId = a.id;
  }
  const rule = store.addRule(match, agentId);
  // Also release anything already waiting that this rule covers.
  for (const a of store.list())
    if (a.pending_approval && (!agentId || a.id === agentId) && a.pending_approval.action.toLowerCase().includes(match.toLowerCase())) {
      rule.uses++;
      store.resolveApproval(a.id, { decision: "approve", note: "auto-approved by your new rule" });
    }
  res.json(rule);
});
app.delete("/rules/:id", (req, res) => {
  if (!store.removeRule(String(req.params.id))) return res.status(404).json({ error: "No such rule" });
  res.json(store.rules);
});

app.post("/agents/:id/pause", (req, res) => {
  const a = agentOr404(req, res);
  if (a) res.json(store.pause(a.id));
});
app.post("/agents/:id/resume", (req, res) => {
  const a = agentOr404(req, res);
  if (!a) return;
  if (a.status !== "paused") return res.status(409).json({ error: `${a.name} is not paused` });
  res.json(store.resume(a.id));
});

// Assign a task. Idle agent: starts now. Busy agent (real mode): queued as its next task.
// No agent_id: first idle agent, else the agent with the shortest queue.
app.post("/tasks", (req, res) => {
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!prompt) return res.status(400).json({ error: "prompt is required" });
  let a;
  if (req.body.agent_id) {
    a = store.find(String(req.body.agent_id));
    if (!a) return res.status(404).json({ error: `No agent called "${req.body.agent_id}"` });
  } else {
    a = store.list().find((x) => x.status === "idle") ?? [...store.list()].sort((x, y) => x.queued_tasks.length - y.queued_tasks.length)[0];
  }
  if (a.status === "idle") return res.json(store.assignTask(a.id, prompt));
  if (MOCK) return res.status(409).json({ error: `${a.name} is busy (${a.status})` });
  res.json(enqueueTask(a.id, prompt));
});

// Budgets: auto-pause an agent when its cost reaches the cap.
const budgetValue = (req: Request): number | null | undefined => {
  const v = req.body?.usd;
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
app.post("/agents/:id/budget", (req, res) => {
  const a = agentOr404(req, res);
  if (!a) return;
  const usd = budgetValue(req);
  if (usd === undefined) return res.status(400).json({ error: "usd must be a positive number, or null to remove the budget" });
  res.json(store.setBudget(a.id, usd));
});
app.post("/budget", (req, res) => {
  const usd = budgetValue(req);
  if (usd === undefined) return res.status(400).json({ error: "usd must be a positive number, or null to remove the budget" });
  res.json(store.list().map((a) => store.setBudget(a.id, usd)));
});

// Demo helper: stop all agents, restore their projects, zero the counters, start the demo tasks again.
// Body (optional): { preset: "signup" | "site", theme: "a bakery called Crumbs" }. Both stick for later resets.
app.post("/demo/reset", (req, res) => {
  const p = req.body?.preset;
  if (p !== undefined && p !== "signup" && p !== "site" && p !== "escape") return res.status(400).json({ error: 'preset must be "signup", "site" or "escape"' });
  const theme = typeof req.body?.theme === "string" && req.body.theme.trim() ? req.body.theme.trim() : undefined;
  store.clearRules();
  if (MOCK) resetMock();
  // A plain reset (the office's Reset button sends {}) leaves the agents idle. Naming a project
  // ("make an escape room" sends a preset) starts the build. { start: true|false } overrides either way.
  else resetAgents({ preset: p, theme, start: typeof req.body?.start === "boolean" ? req.body.start : p !== undefined || theme !== undefined });
  res.json(store.list());
});

// The website the agents are building (preset "site"). No caching, so a refresh shows their latest edit.
// "/site" without the slash would load the page but break its relative style.css/app.js links.
app.use("/site", (req, res, next) => (req.originalUrl === "/site" ? res.redirect(301, "/site/") : next()));
// The page refreshes itself when an agent saves a file, so nobody touches the keyboard during the demo.
// The version the page was served at is baked in, so a save that lands before the first poll still triggers a reload.
const siteVersion = () => {
  let v = 0;
  try { for (const f of readdirSync(SITE_DIR)) v = Math.max(v, statSync(path.join(SITE_DIR, f)).mtimeMs); } catch {}
  return String(v);
};
const autoReload = () => `<script>(()=>{let v=${JSON.stringify(siteVersion())};setInterval(async()=>{try{const n=await (await fetch("/site-version",{cache:"no-store"})).text();if(n!==v)location.reload()}catch{}},1000)})()</script>`;
app.get("/site-version", (_req, res) => res.set("Cache-Control", "no-store").type("text").send(siteVersion()));
app.get(["/site/", "/site/index.html"], (_req, res, next) => {
  const file = path.join(SITE_DIR, "index.html");
  if (!existsSync(file)) return next();
  const html = readFileSync(file, "utf8");
  res.set("Cache-Control", "no-store").type("html").send(/<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${autoReload()}</body>`) : html + autoReload());
});
app.use("/site", express.static(SITE_DIR, { etag: false, lastModified: false, setHeaders: (r) => r.setHeader("Cache-Control", "no-store") }));
// Agents sometimes link "/style.css" or "/app.js" (absolute). Serve those from the site too.
app.get(["/style.css", "/app.js"], (req, res, next) => (preset !== "signup" ? res.sendFile(req.path.slice(1), { root: SITE_DIR, headers: { "Cache-Control": "no-store" } }, (e) => e && next()) : next()));

const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/live" });
wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "snapshot", agents: store.list() } satisfies LiveMessage));
  ws.send(JSON.stringify({ type: "rules", rules: store.rules } satisfies LiveMessage));
});
store.on("live", (msg: LiveMessage) => {
  const data = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(data);
});

if (MOCK) startMock();
else startAgents();
server.listen(PORT, () => console.log(`server on http://localhost:${PORT} (${MOCK ? "MOCK agents" : "REAL Claude agents"}), live at ws://localhost:${PORT}/live`));
