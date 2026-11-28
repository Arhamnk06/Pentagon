import { store } from "./store.js";

// Fake activity so /web and /mcp have something live to show without an API key.

const risky = [
  { action: "Run command: npm test", reason: "Need to see which tests fail before fixing them" },
  { action: "Write file: src/routes/signup.ts", reason: "Add email and password validation" },
  { action: "Run command: npm install zod", reason: "Use zod for request validation" },
  { action: "Run command: git commit -am 'fix tests'", reason: "Save the passing changes" },
];
const steps = ["Read package.json", "Searched for 'signup'", "Read src/routes/signup.ts", "Thinking about the fix", "Read test/signup.test.js"];
const canned = ["Write landing page copy", "Refactor the auth middleware", "Add a health check endpoint", "Fix flaky login test"];
const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const busy = new Map<string, number>(); // agent id -> epoch

async function runTask(id: string, firstApproval?: Promise<{ decision: string; note?: string }>, firstAction?: string) {
  if (busy.get(id) === store.epoch) return;
  const epoch = store.epoch;
  busy.set(id, epoch);
  try {
    if (firstApproval) {
      const d = await firstApproval;
      if (store.epoch !== epoch) return;
      store.log(id, d.decision === "approve" ? `Did: ${firstAction}` : `Changed plan${d.note ? `: ${d.note}` : ""}`);
    }
    for (let i = 0; i < 6; i++) {
      await sleep(2500);
      await store.untilResumed(id);
      if (store.epoch !== epoch) return;
      store.addUsage(id, 800 + Math.floor(Math.random() * 1500), 100 + Math.floor(Math.random() * 300));
      if (i === 2) {
        const r = pick(risky);
        const d = await store.requestApproval(id, r.action, r.reason);
        if (store.epoch !== epoch) return;
        store.log(id, d.decision === "approve" ? `Did: ${r.action}` : `Changed plan${d.note ? `: ${d.note}` : ""}`);
      } else {
        store.log(id, pick(steps));
      }
    }
    store.log(id, `Finished: ${store.agents.get(id)!.current_task}`);
    store.update(id, { status: "idle", current_task: null });
  } finally {
    if (busy.get(id) === epoch) busy.delete(id);
  }
}

/** (Re)start from the fixture: working agents work, waiting agents wait for their fixture approval. */
function kickoff() {
  for (const a of store.list()) {
    if (a.status === "working") void runTask(a.id);
    if (a.status === "waiting" && a.pending_approval) void runTask(a.id, store.waitFor(a.id), a.pending_approval.action);
  }
}

export function startMock() {
  store.on("task", (id: string) => void runTask(id));
  kickoff();
  // Keep the office alive: give idle agents a canned task now and then.
  setInterval(() => {
    const idle = store.list().filter((a) => a.status === "idle");
    if (idle.length) store.assignTask(pick(idle).id, pick(canned));
  }, 20000);
}

export function resetMock() {
  store.cancelAll();
  busy.clear();
  store.load();
  for (const a of store.list()) store.update(a.id, {}); // broadcast the fresh state
  kickoff();
}
