# /mcp (owner: Arham)

VoiceOS integration for Pentagon. An MCP server (`server.ts`) whose tools are thin calls to `/server` (see [../API.md](../API.md)). Each tool returns JSON for VoiceOS to narrate plus glance blocks for the notch card.

## Run it (what we use on demo day)

Needs [bun](https://bun.sh) on the Mac running VoiceOS.

```bash
cd mcp && bun install
echo '{ "server_url": "https://pentagon-production.up.railway.app" }' > config.json
bun server.ts --http     # keep this tab open: http://localhost:8790/mcp
```

Then in VoiceOS: **Apps → Custom → Create**, paste `http://localhost:8790/mcp`, Generate, Save. Rename it **Pentagon**. Turn **Confirm custom actions** off so voice alone approves (no tap needed).

The log on the app's page should say **"discovered 9 tools"**. If it says **"fetch failed"**, the `bun server.ts --http` tab isn't running.

After a tool change here: restart `bun server.ts --http`, then Uninstall the app in VoiceOS and add the URL again (VoiceOS caches the tool list).

## Tools

| Tool | Say | Calls |
|---|---|---|
| `office_status` | "Office status" | `GET /agents` |
| `pending_approvals` | "What's waiting on me?" | `GET /approvals` |
| `approve_pending` { decision, note?, agent?, always?, for_all_agents? } | "Approve" · "Deny, only run the signup tests" · "Approve and always allow that" | `POST /approvals/next/{approve,deny}` or `/agents/:id/{approve,deny}` |
| `allow_always` { match, agent? } | "Always let Nova run npm test" | `POST /rules` |
| `agent_cost` { agent? } | "How much have we spent?" | `GET /agents[/:id]` |
| `set_budget` { usd, agent? } | "Give Pixel a budget of a fifth of a cent" | `POST /agents/:id/budget` or `/budget` |
| `pause_agent` { agent, resume? } | "Pause Atlas" · "Resume Atlas" | `POST /agents/:id/{pause,resume}` |
| `assign_task` { prompt, agent? } | "Atlas, add a logout function" | `POST /tasks` (busy agent = queued) |
| `reset_demo` { preset?, theme? } | "Reset the demo" · "Build a website for a bakery called Crumbs" | `POST /demo/reset` |

`approve_pending` acts on one request per command unless you say "approve all". Costs under a cent are shown and spoken in cents.

## Fake data

`config.json` with `"server_url": ""` (the repo default) runs off `../fixtures/agents.json` in memory, faking approvals, rules, budgets and queues. Use it if the server is down: restart `bun server.ts --http` and the cards keep working.

## Test

```bash
bun verify.ts                       # every tool, against fake data
SERVER_URL=<server> bun verify.ts   # same, against a real server
```

## Files

- `server.ts`: the tools and notch cards. `--http` = Streamable HTTP on port 8790 (what VoiceOS uses); no flag = stdio
- `api.ts`: data layer, fake or real
- `config.json`: `server_url` switch (keep your local edit out of commits)
- `gen-manifest.ts` → `voiceos.integration.json`: manifest for VoiceOS builds that install from a folder (Settings → Agent Mode → Integrations → Install from folder). Not used by the URL flow.
- `verify.ts` + `voiceos.integration.preview.json`: smoke test
- `DEMO.md`: the demo script
