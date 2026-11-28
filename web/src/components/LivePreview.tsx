import { useEffect, useState } from "react";
import { api, SITE_URL } from "../api";

/** Which demo the server is running (GET / -> preset). Polled so a voice "reset" switches the UI too. */
export function usePreset() {
  const [preset, setPreset] = useState<{ preset: string; theme: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .health()
        .then((h) => alive && setPreset({ preset: h.preset ?? "signup", theme: h.site_theme ?? null }))
        .catch(() => {});
    load();
    const t = window.setInterval(load, 4000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);
  return preset;
}

export const hasPreview = (preset: string | undefined) => preset === "site" || preset === "escape";

interface Props {
  preset: string;
  theme: string | null;
  collapsed: boolean;
  onToggle: () => void;
}

/**
 * What the agents are building, live. The page served at /site/ reloads itself whenever an agent
 * saves a file, so this is just an iframe. Big enough to actually play the escape room at the end.
 */
export function LivePreview({ preset, theme, collapsed, onToggle }: Props) {
  const [key, setKey] = useState(0);
  const [showCodes, setShowCodes] = useState(false);
  const escape = preset === "escape";
  const title = escape ? "Escape room the agents are building" : "Website the agents are building";

  if (collapsed) {
    return (
      <button className="preview-pill" onClick={onToggle}>
        <span className="preview__live" /> Show live preview
      </button>
    );
  }

  return (
    <section className="preview">
      <header className="preview__bar">
        <span className="preview__live" />
        <div className="preview__titles">
          <b>Live preview</b>
          <span>{theme ? `${title}: ${theme}` : title}</span>
        </div>
        <div className="preview__actions">
          {escape && (
            <button className="btn btn--ghost btn--small" onClick={() => setShowCodes((v) => !v)} title="The lock codes, for playing it at the end">
              {showCodes ? "714 · 305 · 926" : "Codes"}
            </button>
          )}
          <button className="btn btn--ghost btn--small" onClick={() => setKey((k) => k + 1)} title="Reload the preview">
            Reload
          </button>
          <a className="btn btn--ghost btn--small" href={SITE_URL} target="_blank" rel="noreferrer">
            Open
          </a>
          <button className="btn btn--ghost btn--small" onClick={onToggle} title="Hide the preview">
            Hide
          </button>
        </div>
      </header>
      <iframe key={key} className="preview__frame" src={SITE_URL} title={title} />
    </section>
  );
}
