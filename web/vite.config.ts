import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Where /server runs. The page calls /api/* and /live on its own origin and Vite forwards them,
// so there are no cross-origin requests to get blocked.
// Default: the team server on Railway. Local mock: PROXY_TARGET=http://localhost:8787 npm run dev
const target = process.env.PROXY_TARGET || "https://pentagon-production.up.railway.app";

export default defineConfig({
  plugins: [react()],
  // Lets the page show where the proxy points when the server is unreachable.
  define: { __PROXY_TARGET__: JSON.stringify(target) },
  server: {
    port: 5173,
    proxy: {
      "/api": { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, "") },
      // the live preview of what the agents build (preset "site" / "escape"); its auto-refresh polls /site-version
      "/site-version": { target, changeOrigin: true },
      "/site": { target, changeOrigin: true },
      // changeOrigin sets Host (Codespaces routes by it); origin header matches the server for the same reason.
      "/live": { target, ws: true, changeOrigin: true, secure: true, headers: { origin: target } },
    },
  },
});
