# Pentagon demo (3 min)

## Before going up
- Say **"Pentagon, reset the demo."**
- Web office open on screen. VoiceOS not in full screen.

## The demo

**1. Problem (15s)**
"AI agents are great until they need your permission. Then you're stuck babysitting a terminal. Pentagon lets you manage them with your voice."

**2. Show the office (20s)**
"These are three real Claude agents, each doing a real coding task."
Say: **"Office status."**

**3. Approve (30s)**
"Before doing anything risky, they stop and ask me."
Say: **"Approve."** → Nova starts running the tests.

**4. Deny with an instruction (30s)**
Say: **"Deny, only run the signup tests."** → the agent changes what it does.
"I never touched the keyboard."

**5. Cost (15s)**
Say: **"How much have we spent?"**
"Every token is tracked. This whole run cost less than a cent."

**6. Close (15s)**
"Agents that ask before they act, and you approve with your voice. That's Pentagon."

## If something breaks
- Voice fails: use the Approve/Deny buttons on the web office.
- Server down: play the backup video.

## Setup details (only if starting from scratch)
1. VoiceOS free month claimed (code **WESTERN**).
2. `mcp/config.json` has `"server_url"` set to Nafay's server.
3. Run and leave open: `cd ~/"Loose Code"/Pentagon/mcp && ~/.bun/bin/bun server.ts --http`
4. VoiceOS → Apps → Custom shows **Pentagon** (`http://localhost:8790/mcp`), 7 actions.
