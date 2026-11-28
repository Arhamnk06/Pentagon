// Copy of ../../fixtures/agents.json, used when the server is deployed on its own (e.g. Railway with root directory "server").
import type { Agent } from "./types.js";

export const DEFAULT_AGENTS: Agent[] = [
  {
    "id": "atlas",
    "name": "Atlas",
    "role": "Backend engineer",
    "status": "working",
    "current_task": "Add input validation to the signup endpoint",
    "tokens_in": 18420,
    "tokens_out": 3105,
    "cost_usd": 0.1358,
    "pending_approval": null,
    "last_action": "Edited src/routes/signup.ts",
    "updated_at": "2026-11-28T16:20:04Z",
    "budget_usd": null,
    "queued_tasks": []
  },
  {
    "id": "nova",
    "name": "Nova",
    "role": "QA engineer",
    "status": "waiting",
    "current_task": "Run the test suite and fix failures",
    "tokens_in": 9810,
    "tokens_out": 1442,
    "cost_usd": 0.0681,
    "pending_approval": {
      "id": "apr_3",
      "action": "Run command: npm test",
      "reason": "Need to see which tests fail before fixing them",
      "created_at": "2026-11-28T16:19:51Z"
    },
    "last_action": "Read package.json",
    "updated_at": "2026-11-28T16:19:51Z",
    "budget_usd": null,
    "queued_tasks": []
  },
  {
    "id": "pixel",
    "name": "Pixel",
    "role": "Designer",
    "status": "idle",
    "current_task": null,
    "tokens_in": 4200,
    "tokens_out": 980,
    "cost_usd": 0.0364,
    "pending_approval": null,
    "last_action": "Finished: write landing page copy",
    "updated_at": "2026-11-28T16:12:30Z",
    "budget_usd": null,
    "queued_tasks": []
  }
];
