# Rubric check (updated 12:30 PM)

How Pentagon scores on each criterion, what proves it on stage, and what's still open. ✅ done · ⏳ in progress · ☐ to do. Owner in brackets.

## Technical (30)
What earns it: real agents, real integration, it works live.
- ✅ Real Claude agents (Haiku 5.5) with their own tool loop, not a mockup. `GET /` shows the model Anthropic actually served. [Nafay]
- ✅ Approval gate: risky tools pause mid-loop until a human answers; deny-with-note steers the next step. [Nafay]
- ✅ Safety: per-agent sandbox folders, command allowlist, path checks. [Nafay]
- ✅ Live system: REST + WebSocket, three clients (VoiceOS, web, curl) on one source of truth. [all]
- ✅ VoiceOS integration as an MCP server with a manifest, ASR vocabulary, confirm cards. [Arham]
- ✅ Agents keep working through a queue of 3 tasks each, so the demo never goes quiet. `POST /demo/reset` restarts it identically. [Nafay]
- ✅ "Always allow" rules, voice-assigned tasks that queue on busy agents, and per-agent budgets that auto-pause. [Nafay; voice + UI hookup: Arham, Afeef]
- ☐ Verify the real-Haiku deny moment once ("deny, only run the signup tests"). [Nafay]
- ☐ End-to-end voice test on the live server: say "approve" → desk changes. [Arham + Nafay]
- ☐ Codespace idle timeout set to 240 min so the server can't sleep mid-demo. [Nafay]

## Impact (25)
What earns it: a real problem, a clear user, believable value.
- ✅ Problem: people running AI agents babysit them, clicking approve all day; or they skip approvals and risk damage.
- ✅ Value shown live: hands-free approvals, cost visibility per agent, pause any agent by voice.
- ☐ One concrete user story with numbers for the pitch (e.g. "a dev team running 5 coding agents gets ~40 approval prompts an hour"). [pitch]
- ☐ Who pays and why (team plan, compliance/audit angle). [pitch]

## Innovation (20)
What earns it: something judges haven't seen.
- ✅ Voice as the approval channel for AI agents. Voice for a tiny, frequent decision is the novel bit.
- ✅ The "office" metaphor: agents as employees at desks, with a supervisor.
- ✅ "Deny, do X instead": correcting an agent mid-task by voice, not just yes/no.
- ☐ Say it explicitly in the pitch: "human-in-the-loop for agents, by voice". [pitch]

## Design (15)
What earns it: clear, polished, readable from the back of the room.
- ✅ Office layout, desk per agent, solid red when waiting, big type, chime on approval request. [Afeef]
- ✅ Notch cards are short and speakable (one-line reasons from the agents). [Arham]
- ☐ Check readability on the projector / big screen at full screen. [Afeef]
- ☐ Make the cost counter visible from a distance; it's the proof that agents are real. [Afeef]

## Pitch (10)
What earns it: a tight story and a demo that doesn't break.
- ✅ 3-minute script in `mcp/DEMO.md`; judge Q&A material in `PITCH-BRIEF.md` and `DECISIONS.md`.
- ☐ 1–3 slides: problem, demo, why now / what's next. [pitch]
- ☐ Rehearse twice after 3:15, with `POST /demo/reset` before each. [all]
- ☐ Backup video of one clean run. [Nafay]

## Risks to the demo
- Codespace sleeps or the port flips to Private → server unreachable. Fix: idle timeout 240, check Ports tab before going on.
- Hackathon wifi → VoiceOS and the web need internet. Backup: web Approve/Deny buttons; worst case the video.
- Haiku ignores a deny instruction → rehearse it; fallback line: "and the agent replans".
