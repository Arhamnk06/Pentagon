# /web (owner: Afeef)

Vite + React + TypeScript office UI on port 5173. One desk per agent: status (working/idle/waiting/paused), current task, tokens, cost, last action. Pending approvals are highlighted, with Approve/Deny buttons as a fallback to voice.

Data: `GET /agents` on load, then `ws://localhost:8787/live` for updates. See [../API.md](../API.md).
Until the server is up, load [../fixtures/agents.json](../fixtures/agents.json) and fake updates. Switch with `VITE_SERVER_URL`.
