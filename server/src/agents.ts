import Anthropic from "@anthropic-ai/sdk";
import { exec } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { store } from "./store.js";

// Real agent loops on the Claude API. Each agent works in its own sandbox folder
// (server/workspace/<id>, copied from server/seed) and must get human approval
// before writing a file or running a command.

export const MODEL = process.env.AGENT_MODEL ?? "claude-haiku-5-5";
/** Model the API actually answered with on the latest call (proof for the demo). */
export let lastServedModel: string | null = null;
const EFFORT = (process.env.AGENT_EFFORT ?? "low") as "low" | "medium" | "high";
const MAX_STEPS = Number(process.env.AGENT_MAX_STEPS ?? 15);
const SERVER_DIR = fileURLToPath(new URL("..", import.meta.url));
export const WORKSPACES = path.join(SERVER_DIR, "workspace");
/** Where the "site" preset's shared project lives; served at /site/. */
export const SITE_DIR = path.join(WORKSPACES, "site");

// Two demo presets:
// - "signup": each agent has its own copy of a tiny signup service with failing tests (server/seed).
// - "site":   all three agents build ONE small website together in a shared folder (server/seed-site),
//             served live at /site/ so the demo can open what they built.
// - "escape": same as "site", but the team builds a small playable escape room game (server/seed-escape).
//             Picked automatically when "site" is asked for with a theme that mentions an escape room.
export type Preset = "signup" | "site" | "escape";
export let preset: Preset = process.env.DEMO_PRESET === "site" || process.env.DEMO_PRESET === "escape" ? process.env.DEMO_PRESET : "signup";
export let siteTheme = process.env.SITE_THEME ?? "a cozy neighborhood coffee shop called Bean There";

const siteTasks = (theme: string): Record<string, string[]> => ({
  pixel: [
    `Build index.html: a one-page website for ${theme}. Include a hero section with an h1 and a tagline, a short section of 3 highlights or menu items, and an order form with id="order-form" containing a name field, an email field (type="email"), a dropdown of options, and a submit button. Link the stylesheet with exactly <link rel="stylesheet" href="style.css"> in the head and the script with exactly <script src="app.js"></script> at the end of the body (relative paths, no leading slash). Plain HTML only.`,
    `Write style.css for index.html: a warm, modern design that fits ${theme}. Centered layout, a nice system font stack, rounded cards, a styled form and button, and it should look good on a phone too.`,
  ],
  atlas: [
    `Write app.js for the website (plain JavaScript, no libraries). When the form with id "order-form" is submitted: prevent the page reload, check the name is filled in and the email looks valid, show a short error under the form if not, otherwise replace the form with a friendly thank-you message that uses the person's name. Pixel is writing index.html at the same time, so read it first if it exists.`,
  ],
  nova: [
    "Run `npm test` to check the website, then report in one or two sentences what's missing or broken. Don't change any files.",
    "Run `npm test` again and report whether the website passes all checks now. If something still fails, say who should fix it (Pixel does index.html and style.css, Atlas does app.js).",
  ],
});

const DEFAULT_ROOM = "an escape room called The Locked Study, set in a dusty Victorian study";
// "an escape room" on its own gets the default room; anything more specific ("a pirate ship escape room") is used as is.
const roomTheme = () => (/escape/i.test(siteTheme) && !/^\s*(an? )?escape room\W*$/i.test(siteTheme) ? siteTheme : DEFAULT_ROOM);

const escapeTasks = (theme: string): Record<string, string[]> => ({
  pixel: [
    `Build index.html: a small, clean escape room web game, ${theme}. It should look like a modern web app (think a polished puzzle game UI), all on one screen. Use exactly this structure (plain HTML, no inline scripts or styles):
- <main class="game">, a single centered card that holds everything:
- <header class="game-header">: an <h1> with the room's name, a one-sentence <p class="story"> (you're locked in, open 3 locks to escape), and <div id="progress" class="progress">0 / 3 unlocked</div>.
- <div class="lock-row"> with 3 <div class="lock"> elements, id="lock-1", id="lock-2", id="lock-3". Each lock contains <span class="lock-icon">🔒</span><span class="lock-label">Lock 1</span> (2, 3).
- <ol class="clues"> with 3 short one-line clues, one per lock, that lead to these codes: lock 1 = 714 (e.g. a clock stopped at 7:14), lock 2 = 305 (e.g. 3 books, 0 candles, 5 keys: count in that order), lock 3 = 926 (e.g. a portrait dated 1926, last three digits).
- <form class="console" id="code-form"> with <input id="code-input" placeholder="Enter a 3-digit code" autocomplete="off" inputmode="numeric"> and <button id="code-submit" type="submit">Unlock</button>, then <div id="message" aria-live="polite"></div>.
Link the stylesheet with exactly <link rel="stylesheet" href="style.css"> in the head and the script with exactly <script src="app.js"></script> at the end of the body (relative paths, no leading slash).`,
    `Write style.css for index.html: a clean, modern web-app look with a game feel, for ${theme}. Keep it simple and polished:
- CSS variables: dark background (#0f1115) with a subtle radial gradient, card surface (#181b22), text (#e8eaf0), muted text (#9aa3b2), accent (#f5b942), success green (#34d399), error red (#f87171).
- System font stack (Inter, -apple-system, Segoe UI, Roboto, sans-serif). body: full viewport height, flex-centered.
- .game: one card, max-width 560px, width 100%, padding 32px, border-radius 20px, 1px border rgba(255,255,255,.08), big soft shadow.
- h1 about 2rem, bold; .story muted; .progress a small pill badge (accent text, accent border at low opacity).
- .lock-row: 3 equal squares in a grid with a gap. .lock: rounded 16px, surface slightly lighter than the card, border, centered column, .lock-icon 2.5rem, .lock-label small muted uppercase, transition. .lock.open: green border, green glow box-shadow, scale(1.05), label green.
- .clues: compact numbered list, muted, small.
- .console: input and button in one row (input flexes). Input: dark, rounded 12px, 48px tall, accent focus ring. Button: accent background, dark text, bold, rounded 12px, hover brighter, active pressed.
- #message: min-height 1.5em, centered, bold; class "error" makes it red, class "success" green.
- body.escaped .game: green border and green glow; body.escaped #message: big (2rem) green text with a short pop animation (@keyframes).
Make sure it looks great on a laptop screen and fine on a phone.`,
  ],
  atlas: [
    `Write app.js for the escape room game (plain JavaScript, no libraries). The codes, in order: lock 1 = "714", lock 2 = "305", lock 3 = "926". On submit of the form #code-form (prevent the page reload): if the trimmed value of #code-input opens the next locked lock, add the class "open" to that lock (#lock-1, #lock-2, #lock-3), set its .lock-icon text to "🔓" and its .lock-label to "Unlocked", update #progress to "N / 3 unlocked", and show a short success line in #message with class "success"; otherwise show "Wrong code, try again." in #message with class "error". Clear the input and keep focus on it after each try. When all 3 locks are open, add the class "escaped" to document.body and show "You escaped! 🎉" in #message. Pixel is writing index.html at the same time, so read it first if it exists.`,
  ],
  nova: [
    "Run `npm test` to check the escape room game, then report in one or two sentences what's missing or broken. Don't change any files.",
    "Run `npm test` again and report whether the escape room passes all checks now. If something still fails, say who should fix it (Pixel does index.html and style.css, Atlas does app.js).",
  ],
});

const SIGNUP_TASKS: Record<string, string[]> = {
  atlas: [
    "Add input validation to signup() in src/signup.js: reject invalid email formats with an 'Invalid email' error and passwords shorter than 8 characters with a 'Password too short' error.",
    "Make the duplicate-email check in src/signup.js ignore letter case, so Ana@Example.com and ana@example.com count as the same user.",
    "Add a health() function to src/signup.js that returns { ok: true, users: <number of users> }.",
  ],
  nova: [
    "Run the test suite with `npm test`, then report which tests fail and why. Don't change source files, just report.",
    "Add a test to test/signup.test.js checking that emails differing only in letter case count as duplicates, then run `npm test` and report.",
    "Run `npm test` one more time and give a one-sentence quality report on the signup service.",
  ],
  pixel: [
    "Rewrite README.md so it is a friendly two-paragraph intro to the signup service for new developers.",
    "Write CHANGELOG.md with a short entry describing today's signup validation changes.",
    "Write docs/signup.md: a five-line guide to calling signup(), including the errors it can throw.",
  ],
};
const demoTasks = () => (preset === "escape" ? escapeTasks(roomTheme()) : preset === "site" ? siteTasks(siteTheme) : SIGNUP_TASKS);
const NEXT_TASK_DELAY_MS = Number(process.env.NEXT_TASK_DELAY_MS ?? 4000);
// Remaining tasks live on the agent itself (agent.queued_tasks) so /web and /mcp can show "up next".
const queueOf = (id: string) => store.agents.get(id)?.queued_tasks ?? [];
const setQueue = (id: string, q: string[]) => store.update(id, { queued_tasks: q });

/** Add a task for a busy agent. `front` puts it next in line (voice-assigned tasks jump the queue). */
export function enqueueTask(id: string, prompt: string, front = true) {
  const q = queueOf(id);
  setQueue(id, front ? [prompt, ...q] : [...q, prompt]);
  store.log(id, `Queued: ${prompt.length > 60 ? prompt.slice(0, 59) + "…" : prompt}`);
  return store.agents.get(id)!;
}

let client: Anthropic | undefined; // created lazily, after server/.env is loaded

const tools: Anthropic.Beta.BetaTool[] = [
  {
    name: "list_files",
    description: "List all files in the project (recursive). No approval needed.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "read_file",
    description: "Read a text file in the project. No approval needed.",
    input_schema: {
      type: "object",
      properties: { path: { type: "string", description: "Path relative to the project root" } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "write_file",
    description: "Create or overwrite a file. A human must approve this first, so give a short reason.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string" },
        content: { type: "string", description: "Full new file content" },
        reason: { type: "string", description: "One short sentence the human hears, e.g. 'Add email validation'" },
      },
      required: ["path", "content", "reason"],
      additionalProperties: false,
    },
  },
  {
    name: "run_command",
    description: "Run a shell command in the project folder (e.g. `npm test`). A human must approve this first, so give a short reason.",
    input_schema: {
      type: "object",
      properties: {
        command: { type: "string" },
        reason: { type: "string", description: "One short sentence the human hears, e.g. 'See which tests fail'" },
      },
      required: ["command", "reason"],
      additionalProperties: false,
    },
  },
];

const ALLOWED_COMMANDS = /^(npm (test|run \w[\w:-]*|t)|node(\s|$)|git (status|diff|log)|ls|dir|cat |type |echo )/;

function sandbox(id: string) {
  const dir = preset === "signup" ? path.join(WORKSPACES, id) : SITE_DIR;
  if (!existsSync(dir)) {
    mkdirSync(WORKSPACES, { recursive: true });
    cpSync(path.join(SERVER_DIR, { signup: "seed", site: "seed-site", escape: "seed-escape" }[preset]), dir, { recursive: true });
  }
  return dir;
}

/** Resolve a model-supplied path and refuse anything outside the sandbox. */
function safePath(root: string, p: string) {
  const full = path.resolve(root, p);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error(`Path ${p} is outside the project`);
  return full;
}

function listFiles(root: string, dir = root): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name.startsWith(".")) return [];
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(root, full) : [path.relative(root, full).split(path.sep).join("/")];
  });
}

function runCommand(cwd: string, command: string): Promise<string> {
  return new Promise((resolve) => {
    // exec uses cmd.exe on Windows and /bin/sh on macOS/Linux.
    exec(command, { cwd, timeout: 30_000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      const out = `${stdout}${stderr}`.trim().slice(-4000);
      resolve(`${err ? `Exit code ${err.code ?? "?"}\n` : "Exit code 0\n"}${out || "(no output)"}`);
    });
  });
}

const denied = (what: string, note?: string) =>
  note
    ? `The human DENIED ${what}. Their instruction: "${note}". Your very next step must follow that instruction. Do not retry what was denied.`
    : `The human DENIED ${what}. Do not retry it. Choose a safer alternative, or stop and explain in one sentence.`;

class Cancelled extends Error {}

const short = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function runTool(id: string, root: string, block: Anthropic.Beta.BetaToolUseBlock): Promise<string> {
  const input = block.input as Record<string, string>;
  switch (block.name) {
    case "list_files":
      store.log(id, "Listed project files");
      return listFiles(root).join("\n");
    case "read_file": {
      const text = readFileSync(safePath(root, input.path), "utf8");
      store.log(id, `Read ${input.path}`);
      return text.slice(0, 20_000);
    }
    case "write_file": {
      const full = safePath(root, input.path);
      const d = await store.requestApproval(id, `Write file: ${input.path}`, input.reason ?? "");
      if (d.decision === "deny") return denied(`writing ${input.path}`, d.note);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, input.content);
      store.log(id, `Wrote ${input.path}`);
      return `Wrote ${input.path}.${d.note ? ` Note from the human: ${d.note}` : ""}`;
    }
    case "run_command": {
      const cmd = (input.command ?? "").trim();
      if (!ALLOWED_COMMANDS.test(cmd)) return `Command not allowed in this sandbox: ${cmd}. Allowed: npm test, npm run <script>, node, git status/diff/log, ls/dir, cat/type, echo.`;
      const d = await store.requestApproval(id, `Run command: ${cmd}`, input.reason ?? "");
      if (d.decision === "deny") return denied(`running \`${cmd}\``, d.note);
      const out = await runCommand(root, cmd);
      store.log(id, `Ran ${short(cmd, 40)}: ${out.split("\n")[0]}`);
      return `${d.note ? `Note from the human: ${d.note}\n` : ""}${out}`;
    }
    default:
      return `Unknown tool ${block.name}`;
  }
}

const running = new Map<string, number>(); // agent id -> epoch it started in

export async function runAgent(id: string, task: string) {
  if (running.get(id) === store.epoch) return;
  const epoch = store.epoch;
  running.set(id, epoch);
  const alive = () => {
    if (store.epoch !== epoch) throw new Cancelled();
  };
  const agent = store.agents.get(id)!;
  const root = sandbox(id);
  const system = `You are ${agent.name}, a ${agent.role} on a small software team, working in a small sandboxed project${preset !== "signup" ? ` (${preset === "escape" ? "a small escape room web game" : "a website"} the whole team builds together; teammates: Pixel = index.html and style.css, Atlas = app.js, Nova = testing${preset === "escape" ? ". When asked to add a feature to the game, change only what you need and keep every existing id and class working" : ""})` : ""}. A human supervises you by voice.
Work in a few focused steps. Read before you change things. Writing files and running commands need the human's approval: give a short, plain-English reason, since it is read aloud.
If the human denies something and gives an instruction, your very next step must follow that instruction. When done, reply with one short sentence summarizing what you did.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: task }];

  store.update(id, { status: "working", current_task: task, pending_approval: null });
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      await store.untilResumed(id);
      alive();
      client ??= new Anthropic();
      const res = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system,
        tools,
        messages,
        output_config: { effort: EFFORT },
        // Server-side refusal fallback exists for Opus/Sonnet/Fable, not Haiku.
        ...(MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      });
      alive();
      lastServedModel = res.model;
      store.addUsage(id, res.usage.input_tokens, res.usage.output_tokens);
      messages.push({ role: "assistant", content: res.content });

      if (res.stop_reason === "refusal") {
        store.log(id, "Declined this task");
        break;
      }
      const toolUses = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || toolUses.length === 0) {
        const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join(" ").trim();
        store.log(id, `Finished: ${short(text || task, 120)}`);
        break;
      }
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of toolUses) {
        let content: string;
        let is_error = false;
        try {
          content = await runTool(id, root, block);
          alive();
        } catch (e) {
          if (e instanceof Cancelled) throw e;
          content = `Error: ${(e as Error).message}`;
          is_error = true;
        }
        await store.untilResumed(id);
        alive();
        results.push({ type: "tool_result", tool_use_id: block.id, content, is_error });
      }
      messages.push({ role: "user", content: results });
      store.update(id, { status: "working" });
    }
  } catch (e) {
    if (e instanceof Cancelled) return; // reset: the new run owns this agent now
    console.error(`[${id}]`, e);
    store.log(id, `Error: ${short((e as Error).message, 100)}`);
  } finally {
    if (store.epoch === epoch) {
      running.delete(id);
      const a = store.agents.get(id)!;
      const overBudget = a.budget_usd !== null && a.cost_usd >= a.budget_usd;
      store.update(id, { status: overBudget ? "paused" : "idle", current_task: null, pending_approval: null });
      setTimeout(() => startNext(id, epoch), NEXT_TASK_DELAY_MS);
    }
  }
}

/** Start the agent's next queued task if it's idle. */
function startNext(id: string, epoch = store.epoch) {
  const a = store.agents.get(id);
  if (store.epoch !== epoch || a?.status !== "idle" || running.get(id) === epoch) return;
  const [next, ...rest] = queueOf(id);
  if (!next) return;
  setQueue(id, rest);
  store.assignTask(id, next);
}

function startDemo() {
  // Fresh numbers: real mode only shows real tokens.
  for (const a of store.list())
    store.update(a.id, { status: "idle", current_task: null, pending_approval: null, tokens_in: 0, tokens_out: 0, cost_usd: 0, last_action: null });
  for (const a of store.list()) store.update(a.id, { queued_tasks: [], budget_usd: null });
  if (process.env.AUTOSTART !== "0")
    for (const [id, [first, ...rest]] of Object.entries(demoTasks()))
      if (store.agents.has(id)) {
        setQueue(id, rest);
        void runAgent(id, first);
      }
}

export function startAgents() {
  store.on("task", (id: string, prompt: string) => void runAgent(id, prompt));
  store.on("resumed", (id: string) => startNext(id)); // e.g. resumed after a budget pause
  startDemo();
}

/** Stop everything, wipe the sandboxes back to the seed project, zero the counters, start the demo tasks again. */
export function resetAgents(opts: { preset?: Preset; theme?: string } = {}) {
  if (opts.preset) preset = opts.preset;
  if (opts.theme) siteTheme = opts.theme;
  // "Build an escape room" arrives as preset "site" with that theme: use the escape room project.
  if (preset === "site" && /escape room/i.test(siteTheme)) preset = "escape";
  if (preset === "escape" && opts.preset === "escape" && !opts.theme && !/escape/i.test(siteTheme)) siteTheme = DEFAULT_ROOM;
  store.cancelAll();
  running.clear();
  rmSync(WORKSPACES, { recursive: true, force: true });
  startDemo();
}
