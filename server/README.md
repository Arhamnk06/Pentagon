# /server (owner: Nafay)

Node/TypeScript backend: Express REST + WebSocket `/live` on port 8787, running 2–3 real agent loops on the Claude API with an approval queue and token/cost tracking.

Contract: [../API.md](../API.md). Don't break it without telling Afeef and Arham.

Setup (to fill in): `cd server && npm install && npm run dev`. Put `ANTHROPIC_API_KEY` in `server/.env` (gitignored).
