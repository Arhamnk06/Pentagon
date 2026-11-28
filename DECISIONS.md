# Decisions log

Why we built it this way. Used for the pitch and judges' questions ("why X?").
**Every teammate's Claude appends an entry here when it makes a notable tech choice** (new library, protocol, data shape, model, big tradeoff or cut). Newest at the bottom. Keep each to 3 bullets.

Format:
```
## <Choice> (<who>, <time Toronto>)
- **Picked:** what
- **Why:** the reason that matters for the demo/rubric
- **Considered:** alternatives and why not
```

---

## Product: voice control tower for real AI agents (team, 11:10 AM)
- **Picked:** a virtual office of 2–3 real Claude agents you supervise by voice; risky actions pause for spoken approval.
- **Why:** human-in-the-loop approval is a real problem with agents today (Impact), and voice in the notch makes approving hands-free (Innovation). Real tokens and cost make it technical, not a mockup.
- **Considered:** a voice to-do app or a voice dashboard of static data. Too common and nothing to show off technically.

## Split into three parts: /server, /web, /mcp (team, 11:15 AM)
- **Picked:** one backend as the source of truth; web UI and VoiceOS MCP server both talk only to it.
- **Why:** three people can build in parallel with no merge conflicts, and voice and screen always show the same state.
- **Considered:** MCP server running the agents itself. Simpler, but the web UI would then depend on Arham's laptop process.

## Written API contract + fake data first (Nafay, 11:15 AM)
- **Picked:** API.md plus `fixtures/agents.json`, frontends build against fakes until the server is live.
- **Why:** nobody waits on the backend; swapping to the real server is one env var.
- **Considered:** building the backend first. Would block web and voice until ~2 PM.

## TypeScript / Node everywhere (Nafay, 11:15 AM)
- **Picked:** Node 20 + TypeScript in all three folders.
- **Why:** one language for the team; official SDKs exist for both Claude (`@anthropic-ai/sdk`) and MCP (`@modelcontextprotocol/sdk`); shared types for the Agent object.
- **Considered:** Python (FastAPI). Fine for the server, but the web is JS anyway and two languages costs time.

## Express for REST (Nafay, 11:15 AM)
- **Picked:** Express.
- **Why:** everyone knows it, zero setup, tons of examples. A hackathon is the wrong place to learn a framework.
- **Considered:** Fastify (faster, but speed doesn't matter at 3 agents), Next.js API routes (would tie server to web).

## WebSocket `/live` with `ws` (Nafay, 11:15 AM)
- **Picked:** push updates over a plain WebSocket using the `ws` library, snapshot on connect then per-agent updates.
- **Why:** the office has to feel alive: token counters ticking and a desk lighting up the instant an approval is needed. Polling looks laggy on stage.
- **Considered:** polling (laggy), Server-Sent Events (would work, but WS is what everyone already knows), Socket.IO (extra weight we don't need).

## Vite + React for the web app (Afeef, 11:15 AM)
- **Picked:** Vite + React + TypeScript.
- **Why:** instant dev server and hot reload; React makes "a desk per agent that re-renders on update" trivial. Design is 15 points, so fast iteration on UI matters.
- **Considered:** Next.js (server rendering and routing we don't need), plain HTML/JS (state handling gets messy fast).

## VoiceOS integration as an MCP server (Arham, 11:15 AM)
- **Picked:** MCP server + `voiceos.integration.json`, tools are thin wrappers over the REST API.
- **Why:** it's how VoiceOS integrations work: declared tools become voice-callable with results as notch cards. Thin wrappers keep all logic in one place.
- **Considered:** none, this is the challenge requirement.

## Voice tools and priority (team, 11:15 AM)
- **Picked:** `approve_pending` > `office_status` > `agent_cost` > `pause_agent` > `assign_task`.
- **Why:** approving by voice is the demo's key moment, so it ships first. `assign_task` is first to cut.
- **Considered:** starting with `assign_task`. More impressive on paper, but the approval loop is the unique part.

## `POST /approvals/next/approve|deny` shortcut (Nafay, 11:15 AM)
- **Picked:** acts on the oldest pending approval.
- **Why:** the user can just say "approve" without naming an agent, which is how people actually talk.
- **Considered:** always requiring an agent name. More precise, worse voice UX.

## Agents addressable by name (Nafay, 11:15 AM)
- **Picked:** `:id` accepts the id or the name, case-insensitive.
- **Why:** speech-to-text returns "Atlas", not `atlas-01`. Fewer failed voice commands on stage.
- **Considered:** ids only, with the MCP server mapping names. Duplicates logic.

## Manual agent loop with an approval gate (Nafay, 11:15 AM)
- **Picked:** our own tool-use loop on the Claude Messages API; risky tools (`run_command`, `write_file`) pause on a promise until approve/deny.
- **Why:** we need to stop *before* a tool runs and inject the human's answer ("deny, do X instead"). Owning the loop makes that easy, and we read real `usage` tokens each turn.
- **Considered:** SDK tool runner or a hosted agent service. Less code, but harder to pause mid-loop exactly where we want for the demo.

## Model: Claude Opus 5.5 (Nafay, 11:15 AM)
- **Picked:** `claude-opus-5-5` (env `AGENT_MODEL` to override). Cost = $4 / 1M input + $20 / 1M output tokens.
- **Why:** current default Claude model, strong at agentic tool use; real per-token pricing makes the cost tracking honest.
- **Considered:** Claude Haiku 5.5 ($0.10 / $0.50, much cheaper and faster). Good fallback if demo latency or budget becomes a problem.

## Ports 8787 (server) and 5173 (web) (Nafay, 11:15 AM)
- **Picked:** 8787 for the server, Vite's default 5173 for web.
- **Why:** avoids clashing with the usual 3000/8080 that other tools grab; fixed ports mean the MCP server and web app can hardcode a default.
- **Considered:** 3000. Too often already in use.

## Sandbox for agent commands (Nafay, 11:15 AM)
- **Picked:** agents run commands only in a scratch directory with a whitelist, and only after approval.
- **Why:** real agents running real commands on a laptop on stage must not break anything. Also a good pitch point on safety.
- **Considered:** fake commands. Safer but loses "real agents", which is the technical story.

## Mock mode in the server first (Nafay, 11:25 AM)
- **Picked:** the server boots in mock mode, loading the fixture and simulating agents (token ticks, approval requests every few seconds) over the real routes and websocket.
- **Why:** web and voice can hit the real URLs by noon instead of 2 PM; swapping in real Claude loops later changes nothing for them.
- **Considered:** each frontend mocking on its own. Duplicate work and the mocks drift from the real API.

## One in-memory store with approval promises (Nafay, 11:25 AM)
- **Picked:** a single store object; an agent calls `await requestApproval()` and the `/approve` or `/deny` route resolves that promise.
- **Why:** pausing a real agent mid-loop becomes one line, and every change automatically broadcasts on `/live`.
- **Considered:** a database or queue (Redis). Overkill for one process and a 5-hour build.

## Real agents: own loop, sandbox folder, allowlist (Nafay, 11:55 AM)
- **Picked:** a manual tool loop with 4 tools (`list_files`, `read_file`, `write_file`, `run_command`); the last two pause for approval and the tool asks Claude for a one-line `reason` that becomes the notch card text. Each agent works in its own copy of a tiny signup project with 2 failing tests.
- **Why:** the approval is spoken, so the reason has to come from the agent in plain English. Per-agent sandboxes plus a command allowlist (`npm test`, `node`, `git status`…) and path checks mean nothing can touch the real laptop, on Windows or Mac.
- **Considered:** letting agents work on our actual repo (risky on stage), and fake tasks (not "real agents").

## Effort low + server-side fallback (Nafay, 11:55 AM)
- **Picked:** `claude-opus-5-5` at effort `low`, with the API's `fallbacks: "default"` so a rare refusal falls back instead of failing.
- **Why:** short tasks don't need deep thinking; low effort keeps each step fast on stage and cheap. Fallback keeps the demo from stalling.
- **Considered:** Haiku 5.5 for cost. Kept Opus for reliable tool use; switch with `AGENT_MODEL` if latency hurts.

## Auto mode switch on API key (Nafay, 11:55 AM)
- **Picked:** real agents if `ANTHROPIC_API_KEY` is set, mock otherwise (`MOCK=1` forces mock).
- **Why:** teammates without a key still get a working server; nobody has to remember a flag.
- **Considered:** a required `MOCK` flag. Easy to forget and confusing.

## Haiku 5.5 as the budget switch (Nafay, 11:50 AM)
- **Picked:** `AGENT_MODEL=claude-haiku-5-5` supported, with cost tracking that picks the right price per model.
- **Why:** Haiku is ~40x cheaper than Opus ($0.10 / $0.50 per 1M tokens), so a whole day of runs and rehearsals costs under a dollar. The task is small enough for Haiku.
- **Considered:** free local models (Ollama): a different API, slow on laptops, and a rewrite of the loop with 4 hours left. Mock-only: free, but loses "real agents".
## bun for the VoiceOS integration (Arham, 11:50 AM)
- **Picked:** `/mcp` runs on bun (`bun server.ts`), not npm/node like the rest.
- **Why:** VoiceOS's own scaffold and docs launch integrations with bun, and bun runs TypeScript directly with no build step.
- **Considered:** node + tsx to match the other folders. Works, but off the documented path and one more thing to break on stage.

## Extra read tool `pending_approvals` + VoiceOS confirm cards (Arham, 11:50 AM)
- **Picked:** a read-only "what's waiting on me?" tool, and VoiceOS confirmation cards on every acting tool (approve/deny, pause, assign).
- **Why:** VoiceOS only shows a card when you call a tool, so asking "anything pending?" is how the approval surfaces in the notch. Confirm cards are required by VoiceOS for actions, and they double as a safety step (pitch point).
- **Considered:** pushing the card automatically when an approval appears. Not supported by tool calls; the web office lighting up red covers that moment.

## Mock mode in /mcp with in-memory state (Arham, 11:50 AM)
- **Picked:** `api.ts` serves `fixtures/agents.json` and fakes approve/deny/pause/tasks in memory; `config.json` `server_url` switches to the real server.
- **Why:** the notch works before the backend is up, and it's the fallback if the server dies mid demo.
- **Considered:** a separate mock HTTP server. More moving parts for no gain.

## Haiku 5.5 is now the default model (team, 11:50 AM)
- **Picked:** agents default to `claude-haiku-5-5`; Opus 5.5 is one env var away.
- **Why:** the event has no Anthropic credits; Haiku keeps the whole day's runs under $1 on a $5 top-up, and it's fast, which helps live on stage.
- **Considered:** Opus by default (~40x the cost for a task this small).

## HTTP MCP mode for VoiceOS (Arham, 12:05 PM)
- **Picked:** `bun server.ts --http` serves the same tools over Streamable HTTP at `localhost:8790/mcp`; stdio stays the default.
- **Why:** the VoiceOS build at the event has no "Install from folder"; its Create screen takes an MCP server URL. Same code, two transports.
- **Considered:** rebuilding the tools in Integration Studio by prompt. Would lose our cards and API logic.

## Web talks to the live mock server, no local fixtures (Afeef, 12:00 PM)
- **Picked:** `/web` always uses `GET /agents` + `/live` from the server, through Vite's dev proxy (`/api/*` and `/live` on the page's own origin, `PROXY_TARGET` picks the server, default `http://localhost:8787`).
- **Why:** one code path from now to demo day, tested against the real routes all afternoon. Same-origin calls also mean no CORS or blocked cross-origin requests (the desktop browser blocked them), and a codespace URL works as a target.
- **Considered:** loading `fixtures/agents.json` and faking updates in the browser. Duplicate mock that would drift from the server.

## Plain CSS, no UI library (Afeef, 12:00 PM)
- **Picked:** one hand-written stylesheet with CSS variables; red pulsing desk for approvals, grey for paused, ticking counters, a chime on new approvals.
- **Why:** full control over the look (Design is 15 points) and nothing new to learn or install mid-hackathon. The red desk is what the audience sees when the notch can't pop a card by itself.
- **Considered:** Tailwind / shadcn or generating the UI in Lovable. Faster for generic screens, but more setup and harder to merge into `/web`.
## Demo reset endpoint (Nafay, 12:15 PM)
- **Picked:** `POST /demo/reset` cancels every agent loop (an epoch counter makes old loops exit), restores each sandbox from the seed project, zeroes tokens/cost and restarts the demo tasks.
- **Why:** every rehearsal and the live demo start from the identical state, without restarting the server or the Codespace link.
- **Considered:** restarting the server: slower, and Codespaces can flip the port back to private.

## Denials with a note steer the agent's next step (Nafay, 12:15 PM)
- **Picked:** a denied tool returns "The human DENIED X. Their instruction: '…'. Your very next step must follow that instruction", and the system prompt says the same.
- **Why:** "deny, only run the signup tests" is the most impressive voice moment; the agent has to visibly change course on stage, not just retry.
- **Considered:** a plain "denied" result: agents tend to retry or give up.

## Lovable as a design studio, not the codebase (Afeef, 12:25 PM)
- **Picked:** generated a static mockup of the office in Lovable, then ported its best ideas (three desks in one row, bigger type, solid red alert strip and pill, Space Grotesk, teal accent) into our plain CSS.
- **Why:** fast second opinion on the look (Design is 15 points) without replacing working, tested code that's already wired to the live server.
- **Considered:** moving `/web` to the Lovable project. Its own repo, Tailwind and TanStack stack, and no live data; porting back would cost more than it saves.

## Task queue per agent (Nafay, 12:30 PM)
- **Picked:** each agent has 3 demo tasks; the next starts 4 s after the previous finishes. Reset restarts the queues.
- **Why:** after one task the office went idle within a minute. A queue keeps desks moving and approvals coming for the whole 3-minute demo.
- **Considered:** random canned tasks (less coherent story), or assigning tasks by voice live (riskier on stage).

## "Always allow" rules (Nafay, 12:45 PM)
- **Picked:** approve with `always: true` (or `POST /rules`) creates a rule; later approvals whose action contains the rule's text are auto-approved and logged as "Auto-approved by rule". Reset clears rules.
- **Why:** answers the obvious judge question, "won't I still be approving all day?". Trust grows over time, like with a new employee, and you set it by voice.
- **Considered:** an AI risk score deciding what to auto-approve (opaque, harder to explain on stage), and a settings page (not voice).

## Voice-assigned tasks jump the queue (Nafay, 12:55 PM)
- **Picked:** `POST /tasks` on a busy agent puts the task first in its `queued_tasks` instead of refusing; it starts as soon as the current task ends.
- **Why:** on stage every agent is always busy, so "Atlas, add a logout function" must work anyway, and the desk can show "Up next".
- **Considered:** interrupting the current task (messy half-done work), or refusing with "busy" (kills the voice moment).

## Per-agent budgets (Nafay, 12:55 PM)
- **Picked:** `budget_usd` per agent; at the cap the agent auto-pauses and `/live` sends `budget_hit`; raising the cap resumes it.
- **Why:** cost control is the business pitch: you can't let AI agents spend without limits. Voice makes it "give Nova one more cent".
- **Considered:** a single team-wide budget only (less visual), or hard-stopping the task (loses work).

## Voice tools for rules and budgets (Arham, 1:05 PM)
- **Picked:** `approve_pending` gets `always`; new `allow_always` (POST /rules) and `set_budget` (budget routes); `assign_task` shows "Queued for Atlas" when the agent is busy. Costs under a cent are shown and spoken in cents.
- **Why:** "approve and always allow that" and "give Pixel a fifth of a cent" are natural spoken commands and make the trust and cost story visible live.
- **Considered:** leaving them web-only. Weaker demo: the whole point is hands-free control.

## Video demo: agents build a real website (team, 1:10 PM)
- **Picked:** a "site" preset where all three agents build one small website together (HTML/CSS/JS, no frameworks), served live at `/site/`; the user directs them by voice and the video ends by opening the finished site.
- **Why:** judges see a tangible result built by voice in minutes, not just approvals of invisible test runs. The recorded video lets us retake bad moments.
- **Considered:** keeping the signup demo (less visual), or letting agents use React/npm installs (slow, more can break, needs network in the sandbox).

## Host the server on Railway, not Vercel (Nafay, 1:05 PM)
- **Picked:** deploy `/server` to Railway from GitHub (root directory `server`, auto-deploy on every push to `main`).
- **Why:** the server is long-running and stateful: agent loops wait minutes for a voice approval, state lives in memory, and `/live` is a WebSocket. Railway runs it as a normal always-on Node process with a public HTTPS URL. Codespaces kept sleeping and needed manual restarts.
- **Considered:** Vercel (serverless functions time out, no WebSocket server, no shared memory between requests, so it needs a rewrite), Render free tier (sleeps after 15 min idle), the Hetzner credit (a VPS to set up by hand).

## Light "agent office" look with robot characters (Afeef, 1:10 PM)
- **Picked:** light, airy theme with an original SVG robot per agent (gold Atlas, blue Nova, red Pixel) that reacts to state: bobs when working, raises a hand when it needs approval, closes its eyes when paused. Desks float on an angled floor joined by a teal glow line. `?theme=dark` keeps the old dashboard.
- **Why:** Design is 15 points and the agents read as characters, which makes "they ask, you answer" land on stage. A light screen also projects better in a lit room.
- **Considered:** 3D rendered robots (no time, heavy assets) and keeping the dark dashboard (solid but generic).

## "Build a website for X" by voice (Arham, 1:30 PM)
- **Picked:** `reset_demo` takes `preset` and `theme`, so "Pentagon, build a website for a bakery called Crumbs" restarts the agents on the site preset with that theme.
- **Why:** one spoken sentence kicks off three agents building a real site the judges can open at `/site/`. Strong visual for the video.
- **Considered:** a separate `build_website` tool. Same route underneath, and one tool keeps VoiceOS's choice simpler.

## 3D colony view with three.js (Afeef, 1:40 PM)
- **Picked:** the office as a toy colony in three.js: a hex tile per agent with a mech robot, copper domes, pods and walking bots on a desert, tile outline glowing by state (red = waiting, yellow-green = working). Compact approval cards float above each agent, re-projected every frame; `?view=classic` keeps the 2D desks.
- **Why:** Design (15) and Innovation (20): the agents read as a living world, and a red-glowing tile is impossible to miss on stage. three.js is one dependency, no asset files, everything is built from primitives.
- **Considered:** CSS-only isometric (looked flat), a game engine or GLB models (too heavy and slow to make in 2 hours).

## Demo project: agents build a playable escape room (team, 2:05 PM)
- **Picked:** an "escape" preset: same shared-folder mechanism as the website demo, but the agents build "The Locked Study" (story, clues, 3 code locks). `/site/` refreshes itself whenever an agent saves a file, so the presenter never touches the keyboard. The demo ends by playing the game.
- **Why:** a fun, concrete thing the agents build is a better payoff than a coffee shop page, and it keeps the pitch on "agents build real projects while you supervise by voice" (we rejected playing the game *with* the agents, which blurred that).
- **Considered:** a scripted "trap" challenge, playing the escape room by voice, keeping the coffee shop. Codes are fixed in the task text so Pixel's clues and Atlas's logic always match.

## Agents wait idle until the voice command (Arham, applied for Nafay, 3:06 PM)
- **Picked:** with `AUTOSTART=0` the server boots with every agent idle; "Pentagon, make an escape room" (`POST /demo/reset`) always starts them. Railway: `AUTOSTART=0`, `DEMO_PRESET=escape`.
- **Why:** the live demo opens on a quiet office and the build visibly starts from the voice command.
- **Considered:** auto-starting on boot (old behaviour). After a redeploy the agents were already busy on the wrong project.
