# /web (owner: Afeef)

Vite + React + TypeScript office UI on port 5173. One desk per agent: status, current task, tokens, cost, last action. A desk that needs approval turns red with Approve / Deny buttons and a note box, as the fallback to voice.

## Run

Start the server first (`cd server && npm install && npm run dev`), then:

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

The server runs in mock mode until it has an API key, so the office is live right away either way.
`npm run dev` talks to the team server on Railway (`https://pentagon-production.up.railway.app`) through Vite's proxy: the page only calls its own origin (`/api/*`, `/live`). Local mock server instead: `PROXY_TARGET=http://localhost:8787 npm run dev`. The Vercel build uses `VITE_SERVER_URL` to talk to Railway directly.
Click anywhere once after opening the page so the browser allows the approval chime.

## How it works

- `src/useOffice.ts`: the only code that talks to `/server`. `GET /agents` on load, then `ws://…/live`: `snapshot` replaces all, `agent_update` replaces one agent by id, `approval_requested` shows a toast and plays a chime, `log` goes to the activity feed. Reconnects on its own every 1.5s.
- `src/api.ts`: REST calls (approve, deny, pause, resume). The returned Agent is applied immediately so buttons feel instant.
- `src/components/`: `TopBar` (totals, connection, **Reset demo**: `POST /demo/reset`, needs two clicks), `Desk`, `Feed`, `Toasts`.

Against Nafay's live server: `PROXY_TARGET=https://bookish-space-fiesta-r4gj94wwpwrr35vwq-8787.app.github.dev npm run dev`. Hit **Reset demo** before every rehearsal and right before going on stage.
- Rules, budgets and queued tasks (API.md, 1 PM): desks show **Up next** (`queued_tasks[0]`), a **budget bar** and an amber **Budget hit** state; waiting desks have **Approve and always allow this** (`always: true`); a **Rules strip** under the banner lists `GET /rules` with × to delete; green toast on `auto_approved`, amber toast + chime on `budget_hit`.
- Look: **3D colony view** by default (`src/components/OfficeScene.tsx`, three.js): hex tile per agent, mechs, compact approval cards floating above each agent, dark activity sidebar. `?view=classic` shows the 2D desks. In dev, `window.__pentagonScene.TUNE` + `.apply()` tune camera and lights live.
- Classic look: light "agent office" theme (`src/theme-light.css`, robots in `src/components/Robot.tsx`). Open `http://localhost:5173/?theme=dark` for the original dark dashboard.
- `src/styles.css`: all styling, plain CSS. Status colors: green working, slate idle, **red waiting**, grey paused (matches `mcp/DEMO.md`).

Only uses what's in [../API.md](../API.md).

## Live preview (presets "site" and "escape")

When `GET /` reports `preset: "site"` or `"escape"`, a **Live preview** panel takes the middle of the screen with an iframe of `/site/` (what the agents are building). The server's page reloads itself when an agent saves a file. In dev, Vite proxies `/site` and `/site-version` so that works locally; on Vercel it loads `VITE_SERVER_URL/site/` directly. Escape room lock codes are behind the **Codes** button: 714, 305, 926.
