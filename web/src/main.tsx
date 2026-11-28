import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { unlockAudio } from "./chime";
import "./styles.css";
import "./theme-light.css";

// Light "agent office" look by default; ?theme=dark brings back the original dark dashboard.
document.documentElement.dataset.theme = new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light";

// Browsers block sound until the first click. One click anywhere on the page enables the chime.
document.addEventListener("pointerdown", unlockAudio, { once: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
