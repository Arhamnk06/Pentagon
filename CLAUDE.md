# Pentagon: voice control tower for AI agents

Hackathon: **Terminal X26**, Sat Nov 28 2026. Building ends **4:00 PM Toronto time**.
Challenge: build a web app that integrates **VoiceOS** (voice OS in the Mac notch). VoiceOS integrations are MCP servers plus a `voiceos.integration.json` manifest; every declared tool becomes voice-callable and its result shows as a notch card. Docs: https://docs.voiceos.com/integrations

Rubric: Technical 30 · Impact 25 · Innovation 20 · Design 15 · Pitch 10.

## The idea

A voice control tower for **real** AI agents, shown as a virtual office.

- 2–3 real agent loops (Claude API) run on the backend. Each tracks real tokens and real cost.
- When an agent wants to do something risky (e.g. run a shell command), it **pauses** and puts a request in an approval queue.
- A VoiceOS notch card pops up. The user says "approve" or "deny, do X instead". The agent continues with that answer.
- The web app is an office: one desk per agent, showing status (working / idle / waiting / paused), current task, tokens and cost, all live.

Demo story: "I'm managing three AI agents with my voice, without touching the keyboard."

## Architecture

```
VoiceOS (Mac notch)
   │  MCP tools
   ▼
/mcp  (MCP server) ──REST──▶  /server (Node/TS, port 8787)  ◀──REST + WebSocket──  /web (office UI)
                              runs agent loops on Claude API
```

`/server` is the single source of truth. `/mcp` and `/web` never talk to each other, only to `/server`.
**The contract between them is [API.md](./API.md).** Read it before writing any code that calls the server. Why we chose each piece is in [DECISIONS.md](./DECISIONS.md).

## Status (updated 2:55 PM)

- **Server is live on Railway with real Claude agents (Haiku 5.5):** `https://pentagon-production.up.railway.app`, websocket `wss://pentagon-production.up.railway.app/live`. Always on, no Codespace needed. Railway does NOT auto-deploy on push (repo is Arham's, deploy is from Nafay's account): after server changes, Nafay clicks Check for updates → Redeploy.
- Web: `VITE_SERVER_URL=https://pentagon-production.up.railway.app` makes the office talk to it directly (used for the Vercel deploy); locally `PROXY_TARGET=` works too.
- Agents work through queued demo tasks. `POST /demo/reset` starts over; `{"preset":"site"}` switches to the build-a-website demo (result at `/site/`).
- Rubric coverage and open items: [RUBRIC.md](./RUBRIC.md). Video plan: agents build a website by voice.
- **Voice is live (Arham, 1:35 PM):** VoiceOS on Arham's Mac → `/mcp` (`bun server.ts --http`, `localhost:8790/mcp`) → Railway server. Tested end to end: voice approvals show on the Vercel office instantly. 9 tools: office status, what's waiting, approve/deny with a note, approve and always allow, allow always, cost, budgets, pause/resume, assign task (queues on busy agents), reset demo incl. "build a website for X" and **"make an escape room"** (starts the escape preset; works with any number of agents). Confirm cards off: the spoken command alone approves. VoiceOS Pro claimed (code WESTERN). Demo script (escape room flow, 2:58 PM): [mcp/DEMO.md](./mcp/DEMO.md). Details: [mcp/README.md](./mcp/README.md).
- **Website demo verified with real Haiku (Nafay, 1:37 PM):** agents built the Bean There site for under a cent; denying Pixel's style.css with "dark mode with gold accents" worked; the order form's thank-you works. Ready to record once Railway is redeployed.
- **Web (Afeef, 2:55 PM):** merged to `main`, live on Vercel after a redeploy (`https://pentagon-office.vercel.app`). Default view is a **3D floating-island village** (three.js): Pentagon HQ in the middle, each agent's house on its own plot evenly spaced around it, humanoid robots, map-style camera (drag, right-drag to turn, scroll to zoom, click an agent to fly to it, N = next waiting, Orbit). **Every approval adds the next step to that agent's house** (frame, walls, roof, door, windows, chimney + fence, flag = done): the robot walks over, hammers, scaffolding + progress bar, pop. Approval cards float above each robot; **Approve all** in the red banner when 2+ are waiting. **Live preview panel** (iframe of `/site/`, half the screen) appears automatically for the `site` / `escape` presets, with Codes (714 · 305 · 926), Reload, Open, Hide. Still there: always-allow rules strip, budgets, queued tasks, pause/resume, two-click Reset demo, model badge, activity feed, toasts. `?view=classic` = the 2D light office, `?theme=dark` = the old dark one. Locally: `cd web && npm install && npm run dev` (talks to Railway by default; `PROXY_TARGET=http://localhost:8787` for a local server). Vercel builds `main` with `VITE_SERVER_URL`. Also pushed: antique gold `server/seed-escape/style.css` (needs a Railway redeploy).

## Roles and folders

| Who | Owns | What |
|---|---|---|
| **Nafay** | `/server`, `API.md`, `/fixtures` | Express + WebSocket API, agent loops on the Claude API, approval queue, token/cost tracking |
| **Afeef** | `/web` | Office UI: desks per agent, live status via `/live`, approve/deny buttons as a fallback to voice |
| **Arham** | `/mcp` | VoiceOS MCP server + `voiceos.integration.json` (he has VoiceOS on his Mac), plus the demo script |

Voice tools (Arham), in priority order:
1. `approve_pending` (the key demo moment: approve or deny with a note)
2. `office_status` (who's doing what)
3. `agent_cost` (tokens and dollars, per agent or total)
4. `pause_agent` / resume
5. `assign_task` (cut this first if time runs short)

## Rules for every Claude working in this repo

1. **Stay in your owner's folder.** Don't edit another person's folder. If you need something from them, tell your human and they'll ask.
2. **Changing the API?** Only Nafay edits `API.md` and `/fixtures`. Ask before relying on anything not in `API.md`.
3. **Build against fake data until the real API is up.** `/web` and `/mcp` should run off `fixtures/agents.json` (or a tiny mock) with a flag/env var to switch to the real server (`SERVER_URL=http://localhost:8787`).
4. **Own branch, merge often.** Work on a branch named after your area (`server`, `web`, `mcp`), merge to `main` at least every hour, small commits. Pull `main` before you start and before you merge.
5. **Never commit secrets.** `ANTHROPIC_API_KEY` goes in `server/.env` (gitignored).
6. **Demo over polish.** If something isn't on the demo path, skip it. Prefer working and boring to clever and broken.
7. Keep READMEs in your folder current with how to run your part (one command if possible).
8. **Log decisions.** When you make a notable tech choice (new library, protocol, data shape, model, a cut or tradeoff), append an entry to [DECISIONS.md](./DECISIONS.md): what you picked, why, what else you considered, in 3 short bullets. It feeds the pitch.

## Stack defaults

- Node 20+, TypeScript, npm. Each folder is its own package (no monorepo tooling).
- `/server`: Express + `ws`, `@anthropic-ai/sdk`. Port **8787**. CORS open.
- `/web`: Vite + React + TypeScript. Port **5173**.
- `/mcp`: `@modelcontextprotocol/sdk` (TypeScript), calls `/server` over HTTP.
- Agent model: `claude-haiku-5-5` by default (env `AGENT_MODEL`, e.g. `claude-opus-5-5`). Cost is tracked with the right price per model (Haiku 5.5: $0.10 / 1M input, $0.50 / 1M output).

## Timeline (Toronto time)

| Time | Milestone |
|---|---|
| 11:15 AM | Kickoff, this file is live |
| **12:00 PM** | One MCP tool working in the notch (against fake data is fine) |
| **2:00 PM** | Backend real: agents running, approvals working, `/live` broadcasting |
| **3:15 PM** | UI done, everything wired to the real server. **Feature freeze.** |
| 3:15–4:00 PM | Rehearse the demo, record a backup video, fix only demo-breaking bugs |
| 4:00 PM | Building ends |
