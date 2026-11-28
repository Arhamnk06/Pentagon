import type { Agent } from "./types";

export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || "http://localhost:8787").replace(/\/+$/, "");
export const LIVE_URL = SERVER_URL.replace(/^http/, "ws") + "/live";

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(SERVER_URL + path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Server said ${res.status}`);
  return data as T;
}

const withNote = (note?: string) => (note && note.trim() ? { note: note.trim() } : {});

export const api = {
  agents: () => request<Agent[]>("GET", "/agents"),
  approve: (id: string, note?: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/approve`, withNote(note)),
  deny: (id: string, note?: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/deny`, withNote(note)),
  pause: (id: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/pause`, {}),
  resume: (id: string) => request<Agent>("POST", `/agents/${encodeURIComponent(id)}/resume`, {}),
};
