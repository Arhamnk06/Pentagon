# Pentagon demo: the escape room (3 min)

## Before going up
- Office open full screen: https://pentagon-office.vercel.app (top right says Live).
- Voice server running on Arham's Mac: `cd ~/"Loose Code"/Pentagon/mcp && ~/.bun/bin/bun server.ts --http`
- VoiceOS → Apps → Custom shows **Pentagon** (9 actions, Confirm custom actions off). Not in a full-screen app.
- Backup video ready.

## The demo

**1. Problem (15s)**
"AI agents are great until they need your permission. Then you're stuck babysitting a terminal. Pentagon lets you run a team of agents with your voice."

**2. Start the build (20s)**
Say: **"Pentagon, make an escape room."**
"That's three real Claude agents starting on one project. Pixel builds the page, Atlas writes the lock logic, Nova tests it."

**3. Approve (30s)**
"Before they touch anything, they ask me."
Say: **"Approve."** → that agent's house builds a step, and the live preview updates.
Keep saying **"Approve"** as requests come in (or click **Approve all** on screen if several are waiting).

**4. Steer one (30s)**
When Pixel asks to write index.html, say: **"Deny, call the room The Midnight Library."**
"I didn't just say no, I told it what to do instead." → the preview shows the new name.

**5. The reveal (30s)**
Expand the live preview. "They built this in about two minutes. Let's play." Type **714**, **305**, **926** → escaped.

**6. Cost and close (20s)**
Say: **"How much have we spent?"** → "Under a cent, and every token is tracked."
"Agents that ask before they act, and you answer with your voice. That's Pentagon."

## If something breaks
- Voice fails: use Approve / Deny on the office cards.
- The deny doesn't rename the room: say "and it replans" and move on.
- Server down: play the backup video.

## Other voice commands (Q&A)
- "Office status" · "What's waiting on me?" · "How much has Atlas cost?"
- "Atlas, add a hint button" (queues an extra task)
- "Approve, and always allow that" · "Give Nova a budget of a fifth of a cent"
- "Pause Atlas" / "Resume Atlas"
- "Build a website for a bakery called Crumbs" (the website demo)
