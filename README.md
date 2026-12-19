# UNMASKED

Local baseline for **UNMASKED — Find the Undercover AI**.

## Run locally

```bash
npm install
npm run dev
```

Client: http://localhost:5173  ·  Server health: http://localhost:4000/health

Copy `.env.example` to `.env` and add Supabase credentials before wiring authentication and persistence. The current first slice includes a responsive cinematic landing page, validated codename entry, lobby, server-ready Socket.IO events, and a playable local chat flow. Production auth, RLS-backed persistence, AI provider credentials, and server-authoritative match orchestration still require Supabase project configuration.

## AI opponent

The server now supports a real Gemini-backed undercover player. Add `GEMINI_API_KEY` to the server environment; never put it in `client/.env` or expose it with a `VITE_` prefix. The model receives the topic, transcript, player names, suspicion score, and prior strategy, and returns a structured reply plus updated strategy. Without a key, the game remains playable with a clearly limited fallback response.
