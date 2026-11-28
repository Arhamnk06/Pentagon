# Pentagon: brief for the business and pitch side

You're helping a 4-person team at the **Terminal X26** hackathon (Saturday Nov 28, 2026). Building ends at **4:00 PM Toronto time**, then judging. Your human is the team's business and pitch person (not an engineer). Help them understand the project, sharpen the story, prepare for judges, and spot what would make it more convincing. Explain things in plain language and avoid jargon. Don't suggest big new features: the build is close to frozen (feature freeze at 3:15 PM).

## The challenge
Build a web app that integrates **VoiceOS**, a startup (YC-backed) that puts a voice assistant in the Mac's notch, the black bar at the top of the screen. Apps plug into it as "integrations", so you can say things like "approve" and a small card pops up in the notch with the answer.

**Judging rubric:** Technical 30, Impact 25, Innovation 20, Design 15, Pitch 10.

## What we're building
**Pentagon is a voice-controlled control tower for AI agents, shown as a virtual office.**

- **The problem:** people and companies now run AI "agents", AI programs that do multi-step work on their own, like writing code or running tests. The safe way to run them is to make them ask permission before doing anything risky. But that means a human has to keep watching a screen and clicking "approve" all day. It's babysitting.
- **Our answer:** a supervisor you talk to. Agents work in a virtual office, one desk each. When an agent wants to do something risky, it stops and asks. A card pops up in the notch, and you say "approve" or "deny, do X instead" without touching the keyboard. You can also ask "how's the office doing?" or "how much has this cost me?"
- **It's real:** three real AI agents (built on Anthropic's Claude, running the cheap and fast Haiku model) do real work on a small practice software project. Every token (the unit AI usage is billed in) and every cent is real and tracked live. A full demo run costs less than 1 cent.

## The three agents (the "employees")
- **Atlas**, backend engineer: adds input checks to a signup form.
- **Nova**, QA engineer: runs the tests (two fail on purpose, so there's something to find).
- **Pixel**, designer and writer: rewrites the project's intro text.

Each works in its own sealed-off sandbox folder and can only run a short list of safe commands, so nothing can damage a real computer. That safety point is worth mentioning.

## How it fits together (non-technical)
1. **The server** (Nafay) runs the agents and keeps track of everything: who's working, who's waiting, tokens and cost.
2. **The web office** (Afeef) is the screen judges see: desks per agent, live status colours (green working, red waiting for you, grey paused), costs ticking up, and Approve/Deny buttons as a backup.
3. **The voice integration** (Arham) connects VoiceOS to the server, so your voice commands reach the agents and the answers show up as notch cards.

## Team
- **Nafay:** backend, the agents and the server
- **Afeef:** web app, the office screen
- **Arham:** VoiceOS voice integration, plus the demo script (he has VoiceOS on his Mac)
- **You:** business side, the pitch, judge Q&A, impact story

## Status (12:15 PM)
The server is live with real agents, approvals work, and live updates work. The web office and the voice integration are connected and being polished. The demo script exists (summary below). Plan: feature freeze at 3:15, rehearse, record a backup video.

## Demo flow (about 3 minutes)
1. **Hook:** "Everyone's running AI agents now. The problem is babysitting them."
2. **The office:** three desks, real agents, real cost. Say "How's the office doing?" and a notch card answers.
3. **Key moment:** Nova's desk turns red, because it wants to run the tests. Say "Deny, run only the unit tests instead," and Nova changes course. Then say "Approve" on the next request.
4. **Cost:** "How much has this cost me?" shows a per-agent cost card.
5. **Control:** "Pause Atlas," then "Resume Atlas."
6. **Close:** "Managing three AI agents with my voice, without touching the keyboard."

## Why we built it this way (judge-ready answers)
- **Why voice?** Approving is a tiny, frequent decision. Voice makes it something you can do while you keep working on something else.
- **Why real agents and not a mockup?** Technical is 30% of the score, and real token and cost tracking proves it works.
- **Why Haiku?** It's cheap and fast. A whole day of testing costs under $1, and fast replies matter live on stage. We can switch to a stronger model with one setting.
- **Is it safe?** Every risky action needs a human yes, agents are sealed in sandbox folders, and only safe commands are allowed.
- More of these are in `DECISIONS.md` in the repo, which logs every tech choice with the reason and the alternatives we considered.

## Where your help matters most
- **The impact story (25 points):** who needs this? Engineering teams running coding agents, companies worried about AI doing something unapproved, anyone paying for AI who wants cost visibility. Give concrete examples and numbers if you can.
- **The pitch (10 points):** a tight 3-minute narrative, a memorable opening line, and a clear close.
- **Judge Q&A prep:** likely questions are "how is this different from just clicking approve?", "what's the business model?", "who's the customer?", "what about when there are 50 agents?", "is the voice reliable in a noisy room?"
- **Business angle:** possible models (per-seat SaaS for teams, enterprise compliance and audit logs, a cost dashboard), competitors or adjacent tools, and why now.
- **A slide or two:** problem, solution, demo, why now, what's next.
- **What's next (for the pitch, not to build today):** more agents, team approvals, approval rules ("always allow tests"), Slack or phone approvals, spend limits per agent.

## What not to change
Don't ask the engineers for new features after 3:15 PM. If you spot something small that would help the demo (wording on screen, the order of the demo), raise it with the team before 3:15.
