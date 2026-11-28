import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { unlockAudio } from "./chime";
import "./styles.css";

// Browsers block sound until the first click. One click anywhere on the page enables the chime.
document.addEventListener("pointerdown", unlockAudio, { once: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
