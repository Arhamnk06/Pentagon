import type { CSSProperties } from "react";
import { agentHue, fmtClock, plain } from "../format";
import { agentInk } from "./Robot";
import type { FeedItem } from "../useOffice";

export function Feed({ items }: { items: FeedItem[] }) {
  return (
    <aside className="feed">
      <h3>Activity</h3>
      {items.length === 0 ? (
        <p className="feed__empty">Agent activity shows up here as it happens.</p>
      ) : (
        <ol>
          {items.map((it) => (
            <li key={it.key} className={`feed__item feed__item--${it.kind}`} style={{ "--hue": agentHue(it.agentId), "--ink": agentInk(it.agentId, agentHue(it.agentId)) } as CSSProperties}>
              <span className="feed__time mono">{fmtClock(it.ts)}</span>
              <span className="feed__text">
                <b>{it.agentName}</b> {plain(it.text)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
