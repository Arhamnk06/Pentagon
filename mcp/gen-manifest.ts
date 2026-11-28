// Builds voiceos.integration.json. Run: bun gen-manifest.ts
const footer = (confirm: string) => [{ type: "actions", items: [{ label: "Cancel", role: "cancel" }, { label: confirm, role: "confirm", color: "accent" }] }];
const card = (title: string, children: any[], confirm: string) => ({ schemaVersion: 1, root: { type: "card", title, children, footer: footer(confirm) } });
const tf = (bind: string, label: string, extra: any = {}) => ({ type: "textField", bind: `{{${bind}}}`, label, ...extra });

const manifest = {
  schemaVersion: 1,
  id: "com.pentagon.control-tower",
  version: "1.0.0",
  name: "Pentagon",
  summary: "Voice control tower for your AI agents: approve, check status, track cost, pause.",
  description: "Pentagon runs a virtual office of real Claude agents. When an agent wants to do something risky it pauses and waits for you. Approve or deny by voice, check who's doing what, and see what it's costing, without touching the keyboard.",
  repository: "https://github.com/Arhamnk06/Pentagon",
  categories: ["developer-tools", "productivity"],
  publisher: { id: "pub_pentagon", name: "Pentagon team" },
  runtime: { kind: "local-mcp", command: "/Users/arhamnauman/.bun/bin/bun", args: ["server.ts"] },
  permissions: { network: true },
  asr: { vocabulary: ["Pentagon", "Atlas", "Nova", "Pixel", "approve", "deny"] },
  tools: [
    {
      name: "approve_pending",
      title: "Approve or deny an agent",
      description: "Approve or deny ONE pending request from an AI agent in the Pentagon office. Use when the user says approve, deny, yes go ahead, no, or 'deny, do X instead'. Put any instruction like 'do X instead' in note. Leave agent empty to act on the oldest pending request. Call it once per user command; only call it again for other agents if the user says 'approve all' or names them.",
      inputSchema: {
        type: "object",
        properties: {
          decision: { type: "string", enum: ["approve", "deny"], description: "approve or deny" },
          note: { type: "string", description: "Optional instruction passed to the agent, e.g. 'use npm run test:unit instead'" },
          agent: { type: "string", description: "Agent name, e.g. Nova. Empty = oldest pending request" },
        },
        required: ["decision"],
      },
      confirmation: card("Pentagon: {{decision}}", [
        tf("decision", "Decision (approve or deny)", { required: true }),
        tf("agent", "Agent (empty = oldest request)"),
        tf("note", "Note to the agent", { multiline: true }),
      ], "Send"),
    },
    {
      name: "pending_approvals",
      title: "Pending approvals",
      description: "List what the AI agents in the Pentagon office are waiting for the user to approve. Use when the user asks what's pending, what needs approval, or 'anything for me?'.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "office_status",
      title: "Office status",
      description: "Show what every AI agent in the Pentagon office is doing right now: status, current task, and anything waiting for approval. Use when the user asks how the office or team is doing, who's working, or what's going on.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "agent_cost",
      title: "Agent cost",
      description: "Report tokens used and dollars spent by the Pentagon AI agents, for one agent or the whole office. Use when the user asks how much an agent or the team has cost or how many tokens were used.",
      inputSchema: { type: "object", properties: { agent: { type: "string", description: "Agent name, e.g. Atlas. Empty = whole office" } } },
    },
    {
      name: "pause_agent",
      title: "Pause or resume an agent",
      description: "Pause an AI agent in the Pentagon office, or resume it. Use when the user says pause, stop, hold, resume, or continue an agent. Set resume to true to resume.",
      inputSchema: {
        type: "object",
        properties: {
          agent: { type: "string", description: "Agent name, e.g. Atlas" },
          resume: { type: "boolean", description: "true = resume, false or empty = pause" },
        },
        required: ["agent"],
      },
      confirmation: card("Pause or resume {{agent}}", [
        tf("agent", "Agent", { required: true }),
        { type: "toggle", bind: "{{resume}}", label: "Resume instead of pause" },
      ], "Do it"),
    },
    {
      name: "assign_task",
      title: "Give an agent a task",
      description: "Give a new task to an AI agent in the Pentagon office. Use when the user asks an agent to do something. Leave agent empty to give it to the first idle agent.",
      inputSchema: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "The task, in the user's words" },
          agent: { type: "string", description: "Agent name, e.g. Pixel. Empty = first idle agent" },
        },
        required: ["prompt"],
      },
      confirmation: card("New task", [
        tf("agent", "Agent (empty = first idle)"),
        tf("prompt", "Task", { multiline: true, required: true }),
      ], "Assign"),
    },
    {
      name: "reset_demo",
      title: "Reset the demo",
      description: "Reset the Pentagon office demo: stops every agent, restores their projects, zeroes tokens and cost, and restarts their demo tasks. Use only when the user says reset the demo or start over.",
      inputSchema: { type: "object", properties: {} },
      confirmation: card("Reset the Pentagon demo?", [], "Reset"),
    },
  ],
};
await Bun.write(new URL("./voiceos.integration.json", import.meta.url), JSON.stringify(manifest, null, 2) + "\n");
console.log("wrote voiceos.integration.json");
