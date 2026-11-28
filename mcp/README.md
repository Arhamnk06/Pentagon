# /mcp (owner: Arham)

VoiceOS integration for Pentagon: an MCP server over stdio (`server.ts`) plus `voiceos.integration.json`. Every tool is a thin call to `/server` (see [../API.md](../API.md)) and returns JSON for VoiceOS to narrate plus glance blocks for the notch card.

## Run it

Needs [bun](https://bun.sh) (`curl -fsSL https://bun.sh/install | bash`).

```bash
cd mcp && bun install && bun verify.ts
```

`verify.ts` does the MCP handshake, checks the manifest matches the server, checks confirmation bindings, then calls every tool. Run it after every change.

## Install in VoiceOS

**This VoiceOS build (Apps → Custom → Create) takes an MCP server URL**, not a folder:

```bash
cd mcp && bun server.ts --http     # keep this running: http://localhost:8790/mcp
```

Then Apps → Custom → Create, paste `http://localhost:8790/mcp`, Generate, Save.

Older docs path (folder install, stdio):

Settings → Agent Mode → Integrations → **Install from folder** → pick this `mcp` folder. After edits, hit **Reload**.

`runtime.command` is the full path to bun on Arham's Mac (`/Users/arhamnauman/.bun/bin/bun`), because VoiceOS doesn't get your shell PATH. On another Mac, change it in `gen-manifest.ts` (`which bun`), run `bun gen-manifest.ts`, and Reload.

## Fake data vs real server

- Default is **mock mode**: serves `../fixtures/agents.json` from memory and fakes approve/deny/pause/tasks.
- Real server: set `"server_url": "http://localhost:8787"` in `config.json` (or the `SERVER_URL` env var), then Reload in VoiceOS. If the server runs on Nafay's laptop, use his LAN IP instead of localhost.

## Tools

| Tool | Kind | Calls |
|---|---|---|
| `approve_pending` { decision, note?, agent? } | action (confirm card) | `POST /approvals/next/{approve,deny}` or `/agents/:id/{approve,deny}` |
| `pending_approvals` | read | `GET /approvals` |
| `office_status` | read | `GET /summary` + `GET /agents` |
| `agent_cost` { agent? } | read | `GET /agents/:id` or `GET /summary` + `GET /agents` |
| `pause_agent` { agent, resume? } | action (confirm card) | `POST /agents/:id/{pause,resume}` |
| `assign_task` { prompt, agent? } | action (confirm card) | `POST /tasks` |
| `reset_demo` | action (confirm card) | `POST /demo/reset` |

Action tools show a VoiceOS confirmation card before they run (VoiceOS requires this). Read tools don't.

## Files

- `server.ts`: the tools and notch cards
- `api.ts`: data layer, mock or real
- `gen-manifest.ts`: builds `voiceos.integration.json` (edit this, not the JSON)
- `verify.ts` + `voiceos.integration.preview.json`: smoke test
- `config.json`: `server_url` switch
- `DEMO.md`: the demo script
