# /server (owner: Nafay)

Node/TypeScript backend: Express REST + WebSocket `/live` on port 8787. Contract: [../API.md](../API.md).

## Run

```bash
cd server
npm install
npm run dev          # http://localhost:8787, ws://localhost:8787/live
```

Right now it runs in **mock mode** (default): agents load from `../fixtures/agents.json` and a simulator makes them work, burn tokens and ask for approvals every few seconds, so `/web` and `/mcp` can build against a live server. `MOCK=0` turns the simulator off (for when real Claude agent loops land).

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
- `src/mock.ts`: fake activity. Replace with real loops.
- `src/index.ts`: routes + websocket.

Env: `PORT` (8787), `MOCK` (1), `PRICE_IN` / `PRICE_OUT` ($ per 1M tokens, 4 / 20), and later `ANTHROPIC_API_KEY`, `AGENT_MODEL` in `server/.env`.
