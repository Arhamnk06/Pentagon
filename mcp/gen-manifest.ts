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
  asr: { vocabulary: ["Pentagon", "Atlas", "Nova", "Pixel", "approve", "deny", "escape room"] },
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
          always: { type: "boolean", description: "true when the user says 'and always allow that': future identical requests auto-approve" },
          for_all_agents: { type: "boolean", description: "With always: apply the rule to every agent, not just this one" },
        },
        required: ["decision"],
      },
      confirmation: card("Pentagon: {{decision}}", [
        tf("decision", "Decision (approve or deny)", { required: true }),
        tf("agent", "Agent (empty = oldest request)"),
        tf("note", "Note to the agent", { multiline: true }),
        { type: "toggle", bind: "{{always}}", label: "Always allow this" },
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
      description: "Give one small extra task to one AI agent in the Pentagon office, e.g. 'Atlas, add a hint button'. An idle agent starts now; a busy one gets it as its next task. Not for starting a whole new project: 'make an escape room' or 'build a website' use reset_demo instead.",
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
      name: "allow_always",
      title: "Always allow an action",
      description: "Create an 'always allow' rule so matching agent requests auto-approve without asking, e.g. 'always let Nova run npm test'. Also releases anything already waiting that matches. Use when the user says always allow, stop asking about, or trust an agent with something.",
      inputSchema: {
        type: "object",
        properties: {
          match: { type: "string", description: "Text the action must contain, e.g. 'npm test' or 'README.md'" },
          agent: { type: "string", description: "Agent name, e.g. Nova. Empty = every agent" },
        },
        required: ["match"],
      },
      confirmation: card("Always allow", [
        tf("match", "Action contains", { required: true }),
        tf("agent", "Agent (empty = every agent)"),
      ], "Allow"),
    },
    {
      name: "set_budget",
      title: "Set an agent budget",
      description: "Set a spending cap in US dollars for one agent or every agent. At the cap the agent pauses; raising it resumes the agent. Convert cents to dollars: 'one cent' = 0.01, 'a fifth of a cent' = 0.002. Use usd 0 to remove the budget. Use when the user says give X a budget, cap spending, or give X more money.",
      inputSchema: {
        type: "object",
        properties: {
          usd: { type: "number", description: "Budget in US dollars, e.g. 0.002. 0 = remove the budget" },
          agent: { type: "string", description: "Agent name, e.g. Pixel. Empty = every agent" },
        },
        required: ["usd"],
      },
      confirmation: card("Set budget", [
        tf("agent", "Agent (empty = every agent)"),
        tf("usd", "Budget in dollars", { required: true }),
      ], "Set"),
    },
    {
      name: "reset_demo",
      title: "Reset the demo",
      description: "Start a team build in the Pentagon office: all the agents restart and build one project together while asking you for approvals. Use when the user says make, build or start an escape room, a website, a game or a site for something, or says reset the demo or start over. For an escape room set preset 'escape' (theme optional, e.g. 'a pirate ship escape room'). For a website set preset 'site' and theme to what it is for, e.g. 'a bakery called Crumbs'. Leave both empty to restart whatever is running.",
      inputSchema: {
        type: "object",
        properties: {
          preset: { type: "string", enum: ["signup", "site", "escape"], description: "'escape' = agents build a playable escape room; 'site' = a website; 'signup' = coding demo. Empty = keep current" },
          theme: { type: "string", description: "Only a short name or setting, e.g. 'a bakery called Crumbs' or 'a pirate ship escape room'. Never instructions. Usually leave empty for an escape room" },
        },
      },
      confirmation: card("Reset the Pentagon demo?", [
        tf("preset", "Demo (site or signup, empty = current)"),
        tf("theme", "Website for (site demo only)"),
      ], "Reset"),
    },
  ],
};
await Bun.write(new URL("./voiceos.integration.json", import.meta.url), JSON.stringify(manifest, null, 2) + "\n");
console.log("wrote voiceos.integration.json");
