# Pentagon demo script (about 3 minutes)

## Setup (10 min before)
0. VoiceOS free month claimed (code **WESTERN**) so Agent Mode isn't capped on stage.
1. Nafay's server awake. Reset it: say **"Pentagon, reset the demo"** or `curl -X POST $SERVER_URL/demo/reset`. Agents restart their demo tasks, tokens zeroed. Do it before every rehearsal.
2. `mcp/config.json` has `"server_url"` set to Nafay's server. Start the voice server and leave it running:
   `cd ~/"Loose Code"/Pentagon/mcp && ~/.bun/bin/bun server.ts --http`
3. VoiceOS → Apps → Custom shows **Pentagon** (`http://localhost:8790/mcp`), status On.
4. Afeef's web office open full screen on the same server.
5. Not in a full-screen app on the Mac running VoiceOS. Backup video ready.

## 1. Hook (20s)
"Everyone's running AI agents now. The problem is babysitting them. Every time one wants to run a command, you have to stop what you're doing, find the terminal and click approve. Pentagon is a control tower for your agents, and you run it with your voice."

## 2. The office (30s)
Point at the screen: three desks. Atlas is adding signup validation, Nova runs the tests, Pixel rewrites the README. Real Claude agents (Haiku 5.5), real tokens, real cost.

Say: **"Pentagon, office status."** → card: who's working, who needs you, what it's cost.

## 3. The key moment (60s)
All three desks light up: each agent asked permission before doing something risky.

Say: **"Approve."** → confirm → Nova runs the tests. Its desk flips back to working on screen.

Next one up. Say: **"Deny, only run the signup tests."** → confirm → the agent's next step follows that instruction. Hands never touched the keyboard.

## 4. Cost (20s)
Say: **"How much have we spent?"** → card with per-agent bars.
"Every token is real and tracked per agent. This whole run cost under a cent."

## 5. Optional, if time: pause
Say: **"Pause Atlas."** → desk goes grey. **"Resume Atlas."**

## 6. Close (30s)
"Agents that pause before doing anything risky, a human who approves by voice, and full visibility into cost. That's Pentagon: managing three AI agents with my voice, without touching the keyboard."

## If something breaks
- Notch card doesn't show: use the Approve/Deny buttons on the web office, keep talking.
- Server down: set `"server_url": ""` in `config.json`, Ctrl+C and restart `bun server.ts --http`. Cards keep working off fixtures.
- Worst case: play the backup video.
