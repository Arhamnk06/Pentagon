# /mcp (owner: Arham)

VoiceOS integration: an MCP server (TypeScript, `@modelcontextprotocol/sdk`) plus `voiceos.integration.json`. Follow https://docs.voiceos.com/integrations for the manifest format.

Tools (priority order), each a thin call to `/server` (see [../API.md](../API.md)):
1. `approve_pending` { decision: "approve" | "deny", note?, agent? } → `POST /approvals/next/{approve|deny}` or `/agents/:id/...`
2. `office_status` → `GET /summary` + `GET /agents`, return a short spoken-style sentence
3. `agent_cost` { agent? } → `GET /agents/:id` or `GET /summary`
4. `pause_agent` { agent, resume? } → `POST /agents/:id/pause|resume`
5. `assign_task` { agent?, prompt } → `POST /tasks` (cut first if short on time)

Keep tool results short: they show as notch cards. Until the server is up, answer from [../fixtures/agents.json](../fixtures/agents.json). Switch with `SERVER_URL=http://localhost:8787`.

Also owns the demo script (`mcp/DEMO.md`).
