import { useState } from "react";
import { api } from "../api";
import type { Agent } from "../types";

/** Typed alternative to voice: give an agent a task, or start the escape room / website demo. */
export function PromptBar({ agents }: { agents: Agent[] }) {
  const [text, setText] = useState("");
  const [agent, setAgent] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const send = async () => {
    const prompt = text.trim();
    if (!prompt) return;
    setBusy(true);
    setStatus(null);
    try {
      const site = /^(?:please\s+)?(?:build|make|create)\s+(?:a\s+)?website\s+(?:for\s+)?(.+)$/i.exec(prompt);
      if (/escape room/i.test(prompt) && /^(?:please\s+)?(?:build|make|create|start)/i.test(prompt)) {
        await api.resetPreset("escape");
        setStatus({ ok: true, msg: "Started the escape room. The agents are on it." });
      } else if (site) {
        await api.resetPreset("site", site[1]);
        setStatus({ ok: true, msg: `Started the website: ${site[1]}` });
      } else {
        const a = await api.assignTask(prompt, agent || undefined);
        setStatus({ ok: true, msg: `${a.name} got it${a.queued_tasks?.length ? " (queued)" : ""}.` });
      }
      setText("");
    } catch (e) {
      setStatus({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="promptbar"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <select value={agent} onChange={(e) => setAgent(e.target.value)} disabled={busy} aria-label="Agent">
        <option value="">Any agent</option>
        {agents.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder='Type a task, e.g. "Add a hint button", or "Make an escape room"'
        disabled={busy}
      />
      <button type="submit" disabled={busy || !text.trim()}>
        {busy ? "Sending…" : "Send"}
      </button>
      {status && <span className={status.ok ? "promptbar__ok" : "promptbar__err"}>{status.msg}</span>}
    </form>
  );
}
