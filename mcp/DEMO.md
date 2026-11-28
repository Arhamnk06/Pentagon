# Pentagon demo (3 min)

Steps 5 and 6 are extras. Drop them if time is short.

## Before going up
- Say **"Pentagon, reset the demo."**
- Web office open on screen: https://pentagon-office.vercel.app. VoiceOS not in full screen.
- Website version of the demo: say **"Pentagon, reset the demo and build a website for a bakery called Crumbs."** The agents build it together; show it live at https://pentagon-production.up.railway.app/site/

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

**5. Trust it (20s)**
Say: **"Approve, and always allow Nova to run tests."**
"Next time Nova runs tests, it doesn't ask. The feed says auto-approved."

**6. Cost and budgets (30s)**
Say: **"How much have we spent?"**
"Every token is tracked. This whole run cost less than a cent."
Say: **"Give Pixel a budget of a fifth of a cent."** → Pixel hits it and pauses on screen.
Say: **"Give Pixel one more cent."** → it carries on.

**7. Close (15s)**
"Agents that ask before they act, and you approve with your voice. That's Pentagon."

## If something breaks
- Voice fails: use the Approve/Deny buttons on the web office.
- Server down: play the backup video.

## Setup details (only if starting from scratch)
1. VoiceOS free month claimed (code **WESTERN**).
2. `mcp/config.json` has `"server_url": "https://pentagon-production.up.railway.app"` (Nafay's Railway server).
3. Run and leave open: `cd ~/"Loose Code"/Pentagon/mcp && ~/.bun/bin/bun server.ts --http` (the web office is on Vercel, no second tab needed)
4. VoiceOS → Apps → Custom shows **Pentagon** (`http://localhost:8790/mcp`), 9 actions, **Confirm custom actions off**.
