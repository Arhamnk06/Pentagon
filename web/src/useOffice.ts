import { useCallback, useEffect, useRef, useState } from "react";
import { api, LIVE_URL } from "./api";
import { chime } from "./chime";
import type { Agent, LiveMessage, Rule } from "./types";

export type Connection = "connecting" | "live" | "offline";

export interface FeedItem {
  key: string;
  agentId: string;
  agentName: string;
  text: string;
  ts: string;
  kind: "log" | "approval";
}

export interface Toast {
  key: string;
  kind: "approval" | "auto" | "budget";
  agentId: string;
  title: string;
  detail: string;
  hint: string;
}

const FEED_MAX = 60;
const TOAST_MS = 6000;

function parse(data: unknown): LiveMessage | null {
  try {
    const msg = JSON.parse(String(data));
    return msg && typeof msg.type === "string" ? (msg as LiveMessage) : null;
  } catch {
    return null;
  }
}

/**
 * The only place that talks to /server.
 * GET /agents on load, then ws /live: snapshot on connect, agent_update replaces by id,
 * approval_requested -> toast + chime, log -> activity feed. Reconnects on its own.
 */
export function useOffice() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [sound, setSoundState] = useState(true);

  const names = useRef(new Map<string, string>());
  const soundRef = useRef(true);
  const seq = useRef(0);
  const key = () => `${Date.now()}-${seq.current++}`;

  const setSound = (on: boolean) => {
    soundRef.current = on;
    setSoundState(on);
  };

  const replaceAll = useCallback((list: Agent[]) => {
    for (const a of list) names.current.set(a.id, a.name);
    setAgents(list);
  }, []);

  const upsert = useCallback((agent: Agent) => {
    names.current.set(agent.id, agent.name);
    setAgents((prev) => {
      const i = prev.findIndex((a) => a.id === agent.id);
      if (i === -1) return [...prev, agent];
      const next = prev.slice();
      next[i] = agent;
      return next;
    });
  }, []);

  const dismissToast = useCallback((k: string) => setToasts((t) => t.filter((x) => x.key !== k)), []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry: number | undefined;

    const toast = (t: Omit<Toast, "key">) => {
      const k = key();
      setToasts((list) => [...list, { ...t, key: k }].slice(-3));
      window.setTimeout(() => dismissToast(k), TOAST_MS);
    };

    const handle = (msg: LiveMessage) => {
      if (msg.type === "snapshot") return replaceAll(msg.agents);
      if (msg.type === "agent_update") return upsert(msg.agent);
      if (msg.type === "rules") return setRules(msg.rules);

      const agentId = msg.agent_id;
      const agentName = names.current.get(agentId) ?? agentId;
      if (msg.type === "auto_approved") {
        // The server also logs this to the feed; the toast makes it visible on stage.
        toast({ kind: "auto", agentId, title: `${agentName} auto-approved`, detail: msg.action, hint: `Always allowed: ${msg.rule.match}` });
      } else if (msg.type === "budget_hit") {
        toast({ kind: "budget", agentId, title: `${agentName} hit its budget`, detail: `Spent $${msg.cost_usd.toFixed(5)} of $${msg.budget_usd.toFixed(5)}`, hint: "Paused. Raise the budget to continue." });
        if (soundRef.current) chime();
      } else if (msg.type === "approval_requested") {
        const { action, created_at } = msg.approval;
        toast({ kind: "approval", agentId, title: `${agentName} needs approval`, detail: action, hint: "Say “approve” or “deny”" });
        setFeed((f) => [{ key: key(), agentId, agentName, text: `wants to: ${action}`, ts: created_at, kind: "approval" as const }, ...f].slice(0, FEED_MAX));
        if (soundRef.current) chime();
      } else if (msg.type === "log") {
        const { text, ts } = msg;
        setFeed((f) => [{ key: key(), agentId, agentName, text, ts, kind: "log" as const }, ...f].slice(0, FEED_MAX));
      }
    };

    const connect = () => {
      if (stopped) return;
      ws = new WebSocket(LIVE_URL);
      ws.onopen = () => setConnection("live");
      ws.onmessage = (ev) => {
        const msg = parse(ev.data);
        if (msg) handle(msg);
      };
      ws.onclose = () => {
        if (stopped) return;
        setConnection("offline");
        retry = window.setTimeout(connect, 1500);
      };
    };

    api.agents().then(replaceAll).catch(() => setConnection("offline"));
    api.rules().then(setRules).catch(() => {}); // older servers have no /rules
    connect();

    return () => {
      stopped = true;
      window.clearTimeout(retry);
      ws?.close();
    };
  }, [replaceAll, upsert, dismissToast]);

  // Server returns the updated Agent; apply it right away so the click feels instant.
  const apply = useCallback(async (p: Promise<Agent>) => upsert(await p), [upsert]);

  const actions = {
    approve: (id: string, note?: string) => apply(api.approve(id, note)),
    approveAlways: (id: string, note?: string) => apply(api.approve(id, note, true)),
    /** Approve every pending request at once (one call per waiting agent). */
    approveAll: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map((id) => api.approve(id)));
      for (const r of results) if (r.status === "fulfilled") upsert(r.value);
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed) throw new Error(`${failed} could not be approved`);
    },
    removeRule: async (id: string) => setRules(await api.deleteRule(id)),
    deny: (id: string, note?: string) => apply(api.deny(id, note)),
    pause: (id: string) => apply(api.pause(id)),
    resume: (id: string) => apply(api.resume(id)),
    resetDemo: async () => {
      const list = await api.resetDemo();
      replaceAll(list);
      setFeed([]);
      setToasts([]);
      setRules([]);
    },
  };

  return { agents, feed, toasts, rules, connection, sound, setSound, dismissToast, actions };
}

export type OfficeActions = ReturnType<typeof useOffice>["actions"];
