# Pentagon demo script (about 3 minutes)

## Setup (10 min before)
1. Nafay's server awake. Reset it: `curl -X POST $SERVER_URL/demo/reset` (agents restart their demo tasks, tokens zeroed).
2. `mcp/config.json` has `"server_url"` set to Nafay's server. Start the voice server and leave it running:
   `cd ~/"Loose Code"/Pentagon/mcp && ~/.bun/bin/bun server.ts --http`
3. VoiceOS → Apps → Custom shows **Pentagon** (`http://localhost:8790/mcp`), status On.
4. Afeef's web office open full screen on the same server.
5. Not in a full-screen app on the Mac running VoiceOS. Backup video ready.

## 1. Hook (20s)
"Everyone's running AI agents now. The problem is babysitting them. Every time one wants to run a command, you have to stop what you're doing, find the terminal and click approve. Pentagon is a control tower for your agents, and you run it with your voice."

## 2. The office (30s)
Point at the screen: three desks, Atlas, Nova and Pixel. Real Claude agents, real tokens, real cost ticking up.

Say: **"How's the office doing?"** → `office_status` card in the notch.

## 3. The key moment (60s)
A desk goes red: Nova wants to run `npm test`.

Say: **"Anything waiting on me?"** → `pending_approvals` card.

Say: **"Deny, run only the unit tests instead."** → confirmation card → confirm. Nova's desk flips back to working and it follows the new instruction.

Next approval comes up. Say: **"Approve."** → confirm. Done, hands never touched the keyboard.

## 4. Cost (20s)
Say: **"How much has this cost me?"** → `agent_cost` card with the per-agent bars.
"Every token is real and tracked per agent, so you always know what your team costs."

## 5. Control (20s)
Say: **"Pause Atlas."** → Atlas's desk goes grey. **"Resume Atlas."**

## 6. Close (30s)
"Agents that pause before doing anything risky, a human who approves by voice, and full visibility into cost. That's Pentagon: managing three AI agents with my voice, without touching the keyboard."

## If something breaks
- Notch card doesn't show: use the Approve/Deny buttons on the web office, keep talking.
- Server down: set `"server_url": ""` in `config.json`, Ctrl+C and restart `bun server.ts --http`. Cards keep working off fixtures.
- Worst case: play the backup video.
