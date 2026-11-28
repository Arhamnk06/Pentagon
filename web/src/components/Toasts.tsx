import type { CSSProperties } from "react";
import { agentHue } from "../format";
import type { Toast } from "../useOffice";

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (key: string) => void }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.key} className={`toast toast--${t.kind}`} onClick={() => onDismiss(t.key)} style={{ "--hue": agentHue(t.agentId) } as CSSProperties}>
          <span className="toast__title">{t.title}</span>
          <span className="toast__action mono">{t.detail}</span>
          <span className="toast__hint">{t.hint}</span>
        </button>
      ))}
    </div>
  );
}
