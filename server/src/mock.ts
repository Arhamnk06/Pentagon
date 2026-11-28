import { store } from "./store.js";

// Fake activity so /web and /mcp have something live to show before real agents exist.
// Turned off with MOCK=0 once real agent loops run.

const risky = [
  { action: "Run command: npm test", reason: "Need to see which tests fail before fixing them" },
  { action: "Write file: src/routes/signup.ts", reason: "Add email and password validation" },
  { action: "Run command: npm install zod", reason: "Use zod for request validation" },
  { action: "Run command: git commit -am 'fix tests'", reason: "Save the passing changes" },
];
const steps = ["Read package.json", "Searched for 'signup'", "Read src/routes/signup.ts", "Thinking about the fix", "Read test/signup.test.ts"];
const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

export function startMock() {
  const busy = new Set<string>();

  async function runTask(id: string) {
    if (busy.has(id)) return;
    busy.add(id);
    try {
      for (let i = 0; i < 6; i++) {
        await sleep(2500);
        await store.untilResumed(id);
        store.addUsage(id, 800 + Math.floor(Math.random() * 1500), 100 + Math.floor(Math.random() * 300));
        if (i === 2) {
          const r = pick(risky);
          const d = await store.requestApproval(id, r.action, r.reason);
          store.log(id, d.decision === "approve" ? `Did: ${r.action}` : `Changed plan${d.note ? `: ${d.note}` : ""}`);
        } else {
          store.log(id, pick(steps));
        }
      }
      store.log(id, `Finished: ${store.agents.get(id)!.current_task}`);
      store.update(id, { status: "idle", current_task: null });
    } finally {
      busy.delete(id);
    }
  }

  // Resume fixture agents that are mid-task, and react to new tasks.
  for (const a of store.list()) {
    if (a.status === "working") runTask(a.id);
    if (a.status === "waiting") {
      const action = a.pending_approval?.action ?? "it";
      store.waitFor(a.id).then((d) => {
        store.log(a.id, d.decision === "approve" ? `Did: ${action}` : `Changed plan${d.note ? `: ${d.note}` : ""}`);
        runTask(a.id);
      });
    }
  }
  store.on("task", (id: string) => runTask(id));
  // Keep the office alive: give idle agents a canned task now and then.
  const canned = ["Write landing page copy", "Refactor the auth middleware", "Add a health check endpoint", "Fix flaky login test"];
  setInterval(() => {
    const idle = store.list().filter((a) => a.status === "idle");
    if (idle.length) store.assignTask(pick(idle).id, pick(canned));
  }, 20000);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
