import type { Agent, Rule } from "./types";

// Default: same-origin. Vite proxies /api/* and /live to the server (see vite.config.ts),
// so the page never makes a cross-origin call. VITE_SERVER_URL talks to a server directly.
const DIRECT = (import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/, "");
const BASE = DIRECT || "/api";
declare const __PROXY_TARGET__: string;
/** The site the agents are building. Same-origin through the Vite proxy in dev, direct on Vercel. */
export const SITE_URL = DIRECT ? `${DIRECT}/site/` : "/site/";
export const SERVER_URL = DIRECT || (typeof __PROXY_TARGET__ === "string" ? __PROXY_TARGET__ : "http://localhost:8787");
export const LIVE_URL = DIRECT
  ? DIRECT.replace(/^http/, "ws") + "/live"
  : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live`;

async function request<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Server said ${res.status}`);
  return data as T;
}

const withNote = (note?: string) => (note && note.trim() ? { note: note.trim() } : {});

export interface Health {
  ok: boolean;
  mock: boolean;
  preset?: string;
  site_theme?: string | null;
  model?: string;
  last_served_model?: string | null;
}

export const api = {
  health: () => request<Health>("GET", "/"),
  agents: () => request<Agent[]>("GET", "/agents"),
  approve: (id: string, note?: string, always = false) =>
    request<Agent>("POST", `/agents/${encodeURIComponent(id)}/approve`, always ? { ...withNote(note), always: true } : withNote(note)),
  deny: (id: string, note?: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/deny`, withNote(note)),
  pause: (id: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/pause`, {}),
  resume: (id: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/resume`, {}),
  resetDemo: () => request<Agent[]>("POST", "/demo/reset", {}),
  resetPreset: (preset: string, theme?: string) => request<Agent[]>("POST", "/demo/reset", theme ? { preset, theme } : { preset }),
  assignTask: (prompt: string, agentId?: string) => request<Agent>("POST", "/tasks", agentId ? { agent_id: agentId, prompt } : { prompt }),
  rules: () => request<Rule[]>("GET", "/rules"),
  deleteRule: (id: string) => request<Rule[]>("DELETE", `/rules/${encodeURIComponent(id)}`),
};
