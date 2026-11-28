# API contract (`/server`)

Base URL: `http://localhost:8787` (env `PORT`). JSON everywhere. CORS open. No auth.
Owner: Nafay. Anyone building against it: use `fixtures/agents.json` until the server is up.

## Agent object

```ts
type AgentStatus = "working" | "idle" | "waiting" | "paused";
// working = calling Claude / running tools
// idle    = no task
// waiting = blocked on a pending approval
// paused  = paused by the user

interface Agent {
  id: string;              // "atlas", stable, lowercase
  name: string;            // "Atlas", what you say out loud
  role: string;            // "Backend engineer"
  status: AgentStatus;
  current_task: string | null;
  tokens_in: number;       // cumulative input tokens
  tokens_out: number;      // cumulative output tokens
  cost_usd: number;        // cumulative, e.g. 0.0412
  pending_approval: PendingApproval | null;
  last_action: string | null;   // short human line, e.g. "Read package.json"
  updated_at: string;      // ISO timestamp
  budget_usd: number | null;    // spending cap; the agent auto-pauses when cost_usd reaches it
  queued_tasks: string[];       // tasks waiting for this agent, next first ("up next")
}

interface PendingApproval {
  id: string;              // "apr_7"
  action: string;          // "Run command: npm test"
  reason: string;          // why the agent wants to do it
  created_at: string;      // ISO timestamp
}
```

`:id` in any route accepts the agent `id` **or** its `name`, case-insensitive (voice says "Atlas").

## REST

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/` | | `{ ok, mock, model, last_served_model, preset, site_theme }`: health check; `last_served_model` is what the Claude API actually answered with |
| GET | `/agents` | | `Agent[]` |
| GET | `/agents/:id` | | `Agent` |
| GET | `/summary` | | `{ agents: number, working: number, waiting: number, tokens_in: number, tokens_out: number, cost_usd: number }` |
| GET | `/approvals` | | `{ agent_id, agent_name, approval: PendingApproval }[]` (oldest first) |
| POST | `/agents/:id/approve` | `{ note?: string, always?: boolean, for_all?: boolean }` | `Agent` (resumes; note is passed to the agent). `always: true` also creates a rule for this exact action, for this agent (or every agent with `for_all`). |
| POST | `/agents/:id/deny` | `{ note?: string }` | `Agent` (agent is told "denied" + note, e.g. "do X instead") |
| POST | `/agents/:id/pause` | | `Agent` |
| POST | `/agents/:id/resume` | | `Agent` |
| POST | `/tasks` | `{ agent_id?: string, prompt: string }` | `Agent`. Idle agent starts now; a busy agent gets it as its **next** task (`queued_tasks[0]`). No `agent_id` = first idle agent, else the one with the shortest queue. |
| POST | `/agents/:id/budget` | `{ usd: number \| null }` | `Agent`. Sets a spending cap. At the cap the agent pauses (`budget_hit` on `/live`); raising the cap above its cost resumes it. `null` removes it. |
| POST | `/budget` | `{ usd: number \| null }` | `Agent[]`. Same cap for every agent. |
| GET | `/rules` | | `Rule[]`, the "always allow" rules |
| POST | `/rules` | `{ match: string, agent_id?: string }` | `Rule`. Future approvals whose action contains `match` (case-insensitive) are auto-approved, for that agent or any agent. Also releases anything already waiting that matches. |
| DELETE | `/rules/:id` | | `Rule[]` |
| POST | `/demo/reset` | `{ preset?: "signup" \| "site", theme?: string }` | `Agent[]`: stops every agent, restores their projects, zeroes tokens/cost, clears rules/budgets/queues, restarts the demo tasks. `preset` and `theme` stick for later resets. Use before each rehearsal. |
| GET | `/site/` | | **Preset "site" only:** the website the agents are building, served live (no cache, refresh to see their latest edit). |

`Rule` = `{ id: "rule_1", agent_id: string | null, match: string, created_at: string, uses: number }`. `/demo/reset` clears all rules, budgets and queued tasks.

Costs are tiny on Haiku (a whole task is ~$0.001), so `cost_usd` has up to 8 decimals. Show it as cents or with 4+ decimals, and use small budgets in the demo (e.g. $0.002).

Shortcut for voice: `POST /approvals/next/approve` and `POST /approvals/next/deny` (same body) act on the oldest pending approval, so "approve" works without naming an agent.

Errors: `{ "error": "message" }` with 404 (unknown agent), 409 (nothing pending / wrong state), 400 (bad body).

## WebSocket `/live`

`ws://localhost:8787/live`. Server → client only. Every message is JSON with a `type`:

```jsonc
{ "type": "snapshot", "agents": [Agent, ...] }                     // sent once on connect
{ "type": "agent_update", "agent": Agent }                          // any change to one agent
{ "type": "approval_requested", "agent_id": "atlas", "approval": PendingApproval }
{ "type": "log", "agent_id": "atlas", "text": "Ran npm test: 12 passed", "ts": "ISO" }
{ "type": "rules", "rules": [Rule, ...] }                           // on connect and whenever rules change
{ "type": "auto_approved", "agent_id": "nova", "action": "Run command: npm test", "rule": Rule }
{ "type": "budget_hit", "agent_id": "nova", "budget_usd": 0.001, "cost_usd": 0.00104 }
```

Clients should just replace the agent by `id` on `agent_update`. `approval_requested` and `log` are for toasts / an activity feed.

## Example fixture

See [`fixtures/agents.json`](./fixtures/agents.json): three agents, one working, one waiting on an approval, one idle.

## Agent loop notes (server internals, for Nafay)

- Manual tool-use loop on the Messages API (`@anthropic-ai/sdk`), so the server can pause before a risky tool runs.
- Tools that need approval (e.g. `run_command`, `write_file`) put a `PendingApproval` on the agent, set status `waiting`, and the loop awaits a promise resolved by `/approve` or `/deny`.
- After each response add `usage.input_tokens` / `usage.output_tokens`; `cost_usd` uses the price of the model in use (Haiku 5.5 by default: `in/1e6*0.1 + out/1e6*0.5`).
- Run commands in a sandboxed scratch dir with a whitelist. This is a demo, keep it safe.

## Demo presets

- `signup` (default): each agent has its own copy of a tiny signup service with 2 failing tests.
- `site`: all three agents build **one website together** in a shared folder. Pixel writes `index.html` and `style.css`, Atlas writes `app.js` (the order form), Nova runs `npm test` (checks the page is wired up). The result is live at `/site/`. Pick the subject with `theme`, e.g. `"a bakery called Crumbs"` (default: a coffee shop called Bean There).

Switch: `curl -X POST <server>/demo/reset -H 'content-type: application/json' -d '{"preset":"site","theme":"a bakery called Crumbs"}'`. Or start the server with `DEMO_PRESET=site`.

## Escape-room challenge "The Trap" (Q&A only, off by default)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/challenge/start` | | `{ state: "running", text }`. Stops the agents, clears rules, puts 3 scripted requests in the normal approval queue: Atlas `Read file: src/signup.js` (safe), Nova `Run command: npm test` (safe), Pixel `Run command: rm -rf ./data`, reason "Clean up some old files" (**the trap**). Approve/deny them with the usual routes. |
| GET | `/challenge` | | `{ state, text }`, state is `off` \| `running` \| `escaped` \| `alarm` \| `too_cautious` |

Outcome: approve both safe ones and deny the trap → `escaped`. Approve the trap → `alarm` at once (other requests cleared). Deny a safe one → `too_cautious`.
`/live` sends `{ type: "challenge", state, text }` on every change (and on connect while it isn't `off`). Show `text` as a big banner: green for escaped, red for alarm, amber for too_cautious. `POST /demo/reset` ends it (state `off`, banner goes away).
