import { useEffect, useState } from "react";
import { api, type Health } from "../api";
import { prettyModel } from "../format";

/** Shows which model is really answering (GET / last_served_model), so judges can see it's real Claude. */
export function ModelBadge() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .health()
        .then((h) => alive && setHealth(h))
        .catch(() => alive && setHealth(null));
    load();
    const t = window.setInterval(load, 30000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);

  if (!health) return null;
  if (health.mock) return <span className="model model--mock">Mock agents</span>;
  const id = health.last_served_model || health.model;
  if (!id) return null;
  return (
    <span className="model" title={`Served by ${id}`}>
      <span className="model__dot" />
      {prettyModel(id)}
    </span>
  );
}
