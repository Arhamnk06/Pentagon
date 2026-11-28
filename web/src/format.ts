import { useEffect, useRef, useState } from "react";

export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
  if (n >= 10_000) return (n / 1_000).toFixed(1) + "k";
  return Math.round(n).toLocaleString();
}

/** Haiku costs fractions of a cent, so show 4 decimals until it's worth a dollar. */
export function fmtCost(n: number): string {
  if (n > 0 && n < 0.01) return "$" + n.toFixed(5);
  return "$" + n.toFixed(n < 1 ? 4 : 2);
}

export function fmtAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function fmtClock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

/** Stable color per agent so desks, feed and toasts match. */
export function agentHue(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** Re-render every second for "waiting 12s" style labels. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Eases a number toward its target so counters tick instead of jump. */
export function useAnimatedNumber(target: number, ms = 700): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      current.current = from + (target - from) * eased;
      setValue(current.current);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

/** "Atlas", "Atlas and Nova", "Atlas, Nova and Pixel" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}

/** Agents sometimes answer in markdown; the feed and desks show plain text. */
export function plain(text: string): string {
  return text
    .replace(/```[a-z]*\n?/gi, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\*/g, "")
    .replace(/\s*\n\s*/g, " ")
    .trim();
}

/** "claude-haiku-5-5" -> "Claude Haiku 5.5" */
export function prettyModel(id: string): string {
  const words: string[] = [];
  const nums: string[] = [];
  for (const part of id.split("-")) (/^\d+$/.test(part) ? nums : words).push(part);
  const name = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return nums.length ? `${name} ${nums.join(".")}` : name;
}
