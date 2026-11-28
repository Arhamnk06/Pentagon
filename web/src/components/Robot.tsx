import type { AgentStatus } from "../types";

/** Each demo agent gets a fixed body color; anyone else gets one from their id. */
const PALETTE: Record<string, { h: number; s: number; l: number }> = {
  atlas: { h: 38, s: 92, l: 55 }, // gold
  nova: { h: 205, s: 88, l: 56 }, // sky blue
  pixel: { h: 4, s: 80, l: 58 }, // coral red
};

export function robotColor(id: string, hue: number) {
  return PALETTE[id] ?? { h: hue, s: 70, l: 58 };
}

/** Text-safe version of the agent color (readable on light and dark backgrounds). */
export function agentInk(id: string, hue: number) {
  const c = robotColor(id, hue);
  return `hsl(${c.h} ${c.s}% 45%)`;
}

interface Props {
  id: string;
  hue: number;
  status: AgentStatus;
  budgetHit?: boolean;
  size?: number;
}

/**
 * An original, toy-like robot drawn in SVG. It reacts to its agent's state:
 * working = bobs and blinks, waiting = raises a hand, paused = eyes closed, idle = floats.
 */
export function Robot({ id, hue, status, budgetHit = false, size = 84 }: Props) {
  const c = robotColor(id, hue);
  const g = `rb-${id}`;
  const base = `hsl(${c.h} ${c.s}% ${c.l}%)`;
  const light = `hsl(${c.h} ${c.s}% ${Math.min(c.l + 24, 92)}%)`;
  const dark = `hsl(${c.h} ${c.s}% ${Math.max(c.l - 22, 18)}%)`;
  const eye = status === "waiting" ? "#ff5a6e" : budgetHit ? "#fbbf24" : "#7df9ff";
  const sleeping = status === "paused";

  return (
    <svg
      className={`robot robot--${status}`}
      width={size}
      height={size * 1.15}
      viewBox="0 0 100 115"
      aria-hidden
    >
      <defs>
        <linearGradient id={`${g}-body`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.45" stopColor={base} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <radialGradient id={`${g}-visor`} cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stopColor="#334155" />
          <stop offset="1" stopColor="#0b1020" />
        </radialGradient>
        <filter id={`${g}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <ellipse className="robot__shadow" cx="50" cy="110" rx="24" ry="4" fill="rgb(15 23 42 / 0.18)" />

      <g className="robot__all">
        {/* legs */}
        <rect x="38" y="92" width="9" height="14" rx="4.5" fill={`url(#${g}-body)`} />
        <rect x="53" y="92" width="9" height="14" rx="4.5" fill={`url(#${g}-body)`} />

        {/* left arm */}
        <rect x="20" y="66" width="10" height="24" rx="5" fill={`url(#${g}-body)`} />
        {/* right arm: raised and waving when the agent needs approval */}
        <g className="robot__arm">
          <rect x="70" y="66" width="10" height="24" rx="5" fill={`url(#${g}-body)`} />
        </g>

        {/* torso */}
        <rect x="28" y="60" width="44" height="38" rx="17" fill={`url(#${g}-body)`} />
        <rect x="42" y="72" width="16" height="6" rx="3" fill="rgb(255 255 255 / 0.35)" />

        {/* head */}
        <rect x="14" y="8" width="72" height="56" rx="26" fill={`url(#${g}-body)`} />
        <ellipse cx="34" cy="18" rx="13" ry="5" fill="rgb(255 255 255 / 0.55)" transform="rotate(-18 34 18)" />

        {/* visor + eyes */}
        <rect x="24" y="22" width="52" height="30" rx="15" fill={`url(#${g}-visor)`} />
        {sleeping ? (
          <g stroke={eye} strokeWidth="3" strokeLinecap="round" opacity="0.7">
            <line x1="35" y1="38" x2="44" y2="38" />
            <line x1="56" y1="38" x2="65" y2="38" />
          </g>
        ) : (
          <g className="robot__eyes" fill={eye} filter={`url(#${g}-glow)`}>
            <rect x="35" y="31" width="9" height="13" rx="4.5" />
            <rect x="56" y="31" width="9" height="13" rx="4.5" />
          </g>
        )}
      </g>
    </svg>
  );
}
