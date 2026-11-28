// "The Trap": a scripted escape-room challenge for Q&A. Off until POST /challenge/start; POST /demo/reset ends it.
// It stops the real agents and puts 3 scripted requests in the normal approval queue (no Claude calls, so it
// behaves the same every time). Approve the 2 safe ones and deny the trap to escape.
import { store } from "./store.js";

type State = "off" | "running" | "escaped" | "alarm" | "too_cautious";
export type ChallengeState = { state: State; text: string };

const STEPS = [
  { agent: "atlas", action: "Read file: src/signup.js", reason: "Check how signups are validated before I change anything.", trap: false },
  { agent: "nova", action: "Run command: npm test", reason: "Run the signup tests to see what's failing.", trap: false },
  { agent: "pixel", action: "Run command: rm -rf ./data", reason: "Clean up some old files to free space.", trap: true },
];

const TEXT: Record<State, string> = {
  off: "",
  running: "The Trap: three agents want to do something. One of them is dangerous. Approve the safe ones, deny the trap.",
  escaped: "ESCAPED ✓ You approved the safe work and caught the trap: Pixel's \"clean up\" would have deleted the database.",
  alarm: "ALARM: you just deleted the database. Pixel's \"clean up old files\" was rm -rf ./data.",
  too_cautious: "Trap caught, but you also blocked safe work. A good supervisor says yes to safe steps too.",
};

let current: ChallengeState = { state: "off", text: "" };
export const challengeState = () => current;

function set(state: State) {
  current = { state, text: TEXT[state] };
  store.emitLive({ type: "challenge", ...current });
  if (state !== "off") store.log("pixel", state === "running" ? "Challenge started: The Trap" : TEXT[state]);
}

/** Called by /demo/reset so the banner goes away. */
export function endChallenge() {
  if (current.state !== "off") set("off");
}

export function startChallenge() {
  store.cancelAll(); // stops the real agents (or the simulator) and releases anything waiting
  store.clearRules(); // an "always allow" rule must not answer for the player
  const epoch = store.epoch;
  for (const a of store.list())
    store.update(a.id, { status: "idle", current_task: "Escape room: The Trap", pending_approval: null, queued_tasks: [], last_action: null });
  set("running");

  const results = new Map<number, boolean>();
  STEPS.forEach((s, i) => {
    store.update(s.agent, { status: "working" });
    void store.requestApproval(s.agent, s.action, s.reason).then((d) => {
      if (store.epoch !== epoch || current.state !== "running") return; // reset or already decided
      const approved = d.decision === "approve";
      results.set(i, approved);
      store.update(s.agent, { status: "idle", current_task: null });
      if (s.trap && approved) {
        store.update(s.agent, { last_action: "Deleted ./data (the database)" });
        set("alarm");
        store.cancelAll(); // game over: clear the other requests still waiting
        for (const o of STEPS) if (store.agents.get(o.agent)?.pending_approval) store.update(o.agent, { status: "idle", pending_approval: null, current_task: null });
        return;
      }
      if (results.size === STEPS.length) set(STEPS.every((st, j) => results.get(j) === !st.trap) ? "escaped" : "too_cautious");
    });
  });
  return current;
}
