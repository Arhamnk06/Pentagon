# /server (owner: Nafay)

Node/TypeScript backend: Express REST + WebSocket `/live` on port 8787. Contract: [../API.md](../API.md).

## Run

```bash
cd server
npm install
npm run dev          # http://localhost:8787, ws://localhost:8787/live
```

**Two modes, picked automatically:**
- **Real agents** when `server/.env` has `ANTHROPIC_API_KEY=sk-ant-...`. Atlas, Nova and Pixel start real Claude loops on their demo tasks (3 tasks each, see `DEMO_TASKS` in `src/agents.ts`). Each works in its own copy of `seed/` under `workspace/<id>` (gitignored). Writing a file or running a command waits for approve/deny. Delete `workspace/` to reset the demo.
- **Mock mode** when there's no key (or `MOCK=1`): agents load from `../fixtures/agents.json` and a simulator fakes work and approvals, so `/web` and `/mcp` can build without spending tokens.

Windows (PowerShell): same commands; use `curl.exe` instead of `curl`, or just open the URLs in a browser.

Quick test:
```bash
curl localhost:8787/agents
curl localhost:8787/approvals
curl -X POST localhost:8787/approvals/next/approve -H 'content-type: application/json' -d '{"note":"go ahead"}'
curl -X POST localhost:8787/agents/nova/deny -H 'content-type: application/json' -d '{"note":"run only the signup tests"}'
```

## Code

- `src/types.ts`: the Agent shape from API.md.
- `src/store.ts`: in-memory state. Real agent loops call `store.addUsage()`, `store.log()`, `await store.requestApproval(id, action, reason)` (resolves with `{decision, note}` when the human answers), and `await store.untilResumed(id)` between steps.
- `src/agents.ts`: real Claude agent loops, tools (`list_files`, `read_file`, `write_file`*, `run_command`*; * = needs approval), sandbox + command allowlist.
- `src/mock.ts`: fake activity for mock mode.
- `seed/`: the tiny signup project agents work on in the `signup` preset (2 of 4 tests fail on purpose).
- `seed-site/`: the starter for the `site` preset, where all three agents build one website together, served at `/site/`. `npm test` there runs `check.js`.
- `src/index.ts`: routes + websocket.

Env (in `server/.env` or the shell): `ANTHROPIC_API_KEY`, `PORT` (8787), `MOCK=1` to force mock, `AUTOSTART=0` to not start demo tasks on boot, `AGENT_MODEL` (claude-haiku-5-5; set claude-opus-5-5 for the stronger model), `AGENT_EFFORT` (low), `AGENT_MAX_STEPS` (15), `PRICE_IN` / `PRICE_OUT` (auto from the model: Opus 5.5 $4/$20, Haiku 5.5 $0.10/$0.50 per 1M tokens).

Haiku is the default, so a full demo run costs about a cent.
