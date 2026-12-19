# ARCHITECTURE.md — UNMASKED

> Machine- and agent-readable system reference for `unmasked-hacksangram`.
> Every path, symbol, contract, and caveat below reflects the current repository state directly.

## 1. TL;DR

**UNMASKED — Find the Undercover AI** is a real-time multiplayer social deduction web game. Humans join a private room (up to 8 players, or play solo) via a 6-character room code. When the host starts the match, the server injects one hidden Gemini-backed AI participant into the room's player list. Players debate a prompt in real-time chat, run lightweight interrogation/side-op tools, vote on who they think is the AI, and see the reveal.

- **Monorepo:** npm workspaces (`client`, `server`; `shared` is declared in `package.json` but does **not** exist yet).
- **Frontend:** React 18 + Vite 6 + TypeScript + `socket.io-client` (`client/`, default `http://localhost:5173`).
- **Backend:** Express 4 + Socket.IO 4 + TypeScript (ESM, `NodeNext`) (`server/`, default `http://localhost:4000`).
- **AI:** Direct REST `fetch` to Google Gemini `generateContent` (`server/src/ai/provider.ts`). No SDK. Safe deterministic fallback string if the key is missing or the call fails.
- **Persistence:** None. All rooms live in an in-memory `Map<string, Room>` (`server/src/index.ts:41`). Supabase (`@supabase/supabase-js`) is installed and listed in `.env.example` but **not wired up**.
- **Authors (from client footer):** Shreyan Dasgupta, Tamajit Ghosh, Reetabrata Mandal (2026).

---

## 2. Repository Map

| Path | Lines | Role | Status |
| --- | ---: | --- | --- |
| `package.json` | 7 | Root npm workspace config & scripts (`dev`, `dev:client`, `dev:server`, `build`, `start`). Declares `shared` workspace. | Active (`shared/` missing) |
| `.env.example` | 5 | Template env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `PORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`). | Active |
| `.gitignore` | 6 | Ignores `node_modules/`, `client/dist/`, `server/dist/`, `.env`, `.DS_Store`, `*.tsbuildinfo`. | Active |
| `README.md` | 18 | Quick-start guide and AI opponent security note. | Active |
| `server/package.json` | 1 | ESM server deps (`express`, `cors`, `dotenv`, `socket.io`, `zod`, `tsx`, `typescript`). | Active (`zod` unused) |
| `server/tsconfig.json` | 1 | `target: ES2022`, `module/moduleResolution: NodeNext`, `strict: true`, `outDir: dist`. | Active |
| `server/src/index.ts` | 246 | Entire backend: Express `/health`, Socket.IO server, in-memory `rooms` store, phase logic, `publicRoom()`, `botReply()`. | Active |
| `server/src/ai/provider.ts` | 67 | `generateUndercoverReply()` — loads `.env`, builds prompt, calls Gemini REST API, parses JSON reply. | Active |
| `client/package.json` | 1 | ESM client deps (`react`, `react-dom`, `socket.io-client`, `lucide-react`, `zustand`, `framer-motion`, `@supabase/supabase-js`). | Active (`zustand`, `framer-motion`, `@supabase/supabase-js` unused) |
| `client/tsconfig.json` | 1 | `target: ES2020`, `module: ESNext`, `moduleResolution: Bundler`, `jsx: react-jsx`, `strict: true`, `noEmit: true`. | Active |
| `client/vite.config.ts` | 1 | Minimal Vite config (`plugins: [react()]`). No dev proxy configured. | Active |
| `client/index.html` | 1 | Bare HTML entry (`<div id="root"></div><script type="module" src="/src/main.tsx"></script>`). Missing doctype/head/viewport/title. | Active (incomplete) |
| `client/src/vite-env.d.ts` | 1 | `/// <reference types="vite/client" />`. | Active |
| `client/src/main.tsx` | 738 | Entire frontend: module-level Socket.IO client, `App`, `Shell`, all 4 views (`home`, `auth`, `lobby`, `game`), Side Op modal. | Active |
| `client/src/styles.css` | 11 | Entry stylesheet importing Google Fonts + 9 layered CSS files + base layout/theme rules. | Active |
| `client/src/overrides.css` | 1 | Layered style overrides (imported by `styles.css`). | Active |
| `client/src/gloss.css` | 2 | Glass/gloss visual accents (imported by `styles.css`). | Active |
| `client/src/motion.css` | 1 | Animations / scroll reveal rules (imported by `styles.css`). | Active |
| `client/src/report.css` | 1 | Reveal/final report card styling (imported by `styles.css`). | Active |
| `client/src/typing.css` | 1 | AI typing indicator dots (imported by `styles.css`). | Active |
| `client/src/redesign.css` | 3 | Landing, auth, lobby, and game layout redesign (imported by `styles.css`). | Active |
| `client/src/scroll.css` | 1 | Scroll behavior/styling (imported by `styles.css`). | Active |
| `client/src/console.css` | 1 | Chat/console panel styling (imported by `styles.css`). | Active |
| `client/src/sideops.css` | 1 | Side Ops modal and controls styling (imported by `styles.css`). | Active |
| `client/public/assets/ai-mask.png` | — | Rendered in game sidebar (`<img className="mask" src="/assets/ai-mask.png" />`). | Used in UI |
| `client/public/assets/war-room.png` | — | Rendered in lobby (`<img src="/assets/war-room.png" />`). | Used in UI |
| `client/public/assets/reference-*.png` | — | 5 UI/art design reference mockups (`caseboard`, `chat`, `lobby`, `vote`, `warroom`). Not referenced in code. | Reference only |

---

## 3. Architecture & Data Flow

```mermaid
flowchart LR
  subgraph Client["Client (React + Vite :5173)"]
    UI["client/src/main.tsx\nApp & Shell"]
    SOCK_C["socket.io-client\n(module singleton)"]
    UI <--> SOCK_C
  end

  subgraph Server["Server (Express + Socket.IO :4000)"]
    HTTP["GET /health"]
    IO["Socket.IO Event Handlers\nserver/src/index.ts"]
    MEM["rooms: Map<string, Room>\n(in-memory)"]
    BOT["botReply()"]
    PROV["generateUndercoverReply()\nserver/src/ai/provider.ts"]

    IO <--> MEM
    IO --> BOT
    BOT --> PROV
    BOT --> MEM
    BOT --> IO
  end

  GEM["Google Gemini REST API\n/v1beta/models/{model}:generateContent"]

  SOCK_C <-->|"WebSocket / polling"| IO
  PROV -->|"POST JSON (8s timeout)"| GEM
```

**Core synchronization model:** Server-authoritative state push (with caveats noted in §10). Every mutation on `Room` calls `emitRoom(r)` (`server/src/index.ts:67-69`), which sends `room:state` individually to each player via `io.to(p.id).emit("room:state", publicRoom(r, p.id))`.

**HTTP API surface:**
- `GET /health` → `200 OK` `{ "ok": true, "service": "unmasked-server", "rooms": <number> }` (`server/src/index.ts:50-52`).
- CORS: Express uses `cors()` (default permissive); Socket.IO uses `{ cors: { origin: "*" } }`.

---

## 4. Domain Model & State Schema

Defined identically (duplicated, not shared) in `server/src/index.ts:12-40` and `client/src/main.tsx:20-43`:

```ts
type Phase = "lobby" | "discussion" | "voting" | "reveal";

type Player = {
  id: string;        // socket.id for humans; `ai-${id()}` for AI
  name: string;      // sliced to 24 chars on server
  isAI: boolean;     // masked to false in publicRoom() unless phase === "reveal" or p.id === viewer
  ready: boolean;
  connected: boolean;
};

type Message = {
  id: string;        // 8-char random base36
  playerId: string;
  name: string;
  text: string;      // sliced to 500 chars for chat:send
  at: number;        // epoch ms
  isAI?: boolean;    // BUG: NOT stripped in publicRoom() (see §10)
};

type Room = {
  code: string;                  // 6-char uppercase random base36
  topic: string;                 // randomly chosen from 3 hardcoded strings
  phase: Phase;
  players: Player[];
  messages: Message[];
  votes: Record<string, string>; // voterId -> targetId
  aiId: string;                  // masked to "" in publicRoom() unless phase === "reveal"
  aiSuspicion: number;           // 0..100, updated by Gemini JSON response
  aiStrategy: string;            // initial "build_trust"; updated by Gemini JSON response
  aiBusy: boolean;               // prevents concurrent botReply() calls per room
  startedAt?: number;
};
```

**Hardcoded topics (`server/src/index.ts:42-46`):**
1. `"Is money more important than happiness?"`
2. `"Does technology make us more connected?"`
3. `"Would you trust an AI with a secret?"`

**Hardcoded AI names (`server/src/index.ts:171`):** `["Shadow", "Echo", "Nox", "Vesper"]`.

**Room capacity:** Max 8 players checked on `room:join` (`server/src/index.ts:146`). When `room:start` runs, 1 AI player is spliced into a random position in `r.players` (so starting with 8 humans produces 9 players).

---

## 5. Socket.IO Event Contract

### Client → Server

| Event | Payload | Guard(s) | Server Mutation & Side Effects |
| --- | --- | --- | --- |
| `room:create` | `{ name }` + `ack` | None (truncates `name` to 24 chars) | Creates `Room` in `lobby`, joins socket to room `r.code`, calls `ack({ code, playerId })`, calls `emitRoom(r)`. |
| `room:join` | `{ code, name }` + `ack` | Room exists; `phase === "lobby"`; `players.length < 8` (else `ack({ error })`) | Uppercases `code`, pushes `Player`, joins socket room, calls `ack({ code, playerId })`, calls `emitRoom(r)`. |
| `room:ready` | `{ code }` | Room exists; player exists | Toggles `p.ready`, calls `emitRoom(r)`. |
| `room:start` | `{ code }` | Room exists; `r.players[0]?.id === socket.id` | Creates AI player, splices at random index, sets `phase = "discussion"` & `startedAt`, calls `emitRoom(r)`, sets `aiBusy = true`, fires `void botReply(r)`. |
| `chat:send` | `{ code, text }` | Room exists; `phase === "discussion"`; `text.trim()` non-empty; sender in `r.players` | Appends human `Message` (max 500 chars), calls `emitRoom(r)`. If `!r.aiBusy`, sets `aiBusy = true` and fires `void botReply(r)`. |
| `game:interrogate` | `{ code, targetId, text }` | Room exists; `phase === "discussion"`; target in `r.players` | Appends a **hardcoded canned `Message`** attributed to `target` with `isAI: target.isAI` (see §10), calls `emitRoom(r)`. |
| `game:beginVote` | `{ code }` | Room exists; `phase === "discussion"` (**no host check**) | Sets `phase = "voting"`, calls `emitRoom(r)`. |
| `game:vote` | `{ code, targetId }` | Room exists; `phase === "voting"` | Sets `r.votes[socket.id] = targetId`. If `Object.keys(r.votes).length >= humanCount`, sets `phase = "reveal"` and calls `emitRoom(r)`. |
| `disconnect` | — | Matches `p.id === socket.id` across all rooms | Sets `p.connected = false`, calls `emitRoom(r)`. |

### Server → Client

| Event | Payload | Scope | Purpose |
| --- | --- | --- | --- |
| `room:state` | `publicRoom(r, p.id)` | Per-player (`io.to(p.id)`) | Full room snapshot; client updates `room` and derives `view` (`lobby` if `phase === "lobby"`, else `game`). |
| `ai:thinking` | `{ playerId: bot.id, thinking: boolean }` | Broadcast (`io.to(r.code)`) | Toggles client `aiThinking` typing indicator. Leaks `bot.id` (see §10). |

---

## 6. Game Phase State Machine

```mermaid
stateDiagram-v2
  [*] --> lobby: room:create
  lobby --> lobby: room:join / room:ready
  lobby --> discussion: room:start (host only)
  discussion --> discussion: chat:send / botReply / game:interrogate
  discussion --> voting: game:beginVote (any player)
  voting --> reveal: game:vote (all humans voted)
  reveal --> [*]: client calls window.location.reload()
```

Note: There is **no** in-room reset/rematch event, **no** phase timer, and **no** room eviction/TTL.

---

## 7. AI Opponent Pipeline

Files: `botReply()` (`server/src/index.ts:70-112`) → `generateUndercoverReply()` (`server/src/ai/provider.ts:12-67`).

1. **Trigger:** Fires automatically on `room:start` (opening move) and on any `chat:send` when `!r.aiBusy`.
2. **Pre-call:** Emits `ai:thinking` (`thinking: true`). Builds plain-text `transcript` (`"${name}: ${text}\n"`) and selects `latestMessage` (fallback: `"Open the discussion with a clear opinion."`).
3. **Provider request:** `POST https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
   - `model = process.env.GEMINI_MODEL || "gemini-2.5-flash"`
   - Timeout: `AbortSignal.timeout(8000)`
   - Config: `temperature: 0.72`, `maxOutputTokens: 140`, `responseMimeType: "application/json"`
   - Prompt asks for JSON with exact keys: `{ reply: string, strategy: "build_trust" | "challenge" | "redirect" | "clarify" | "concede", suspicion: number }`
   - System prompt is sent in `contents` mapped as `role: "user"` (not Gemini's `systemInstruction` field).
4. **Input JSON passed to Gemini:** `{ name, topic, transcript, latestMessage, players, suspicion, priorStrategy }`.
5. **Fallback behavior:**
   - If `GEMINI_API_KEY` is missing → returns `null`.
   - If fetch errors, HTTP non-OK, empty candidate, or `JSON.parse` throws → caught in `botReply()`, logged to stderr.
   - If `result?.reply` is missing or **exact-matches** any prior `m.isAI` message → uses canned fallback:
     `` `You focused on “${latest.slice(0, 72)}...”. I’m not sure the strongest answer is the loudest one, but I do think the trade-off matters here.` ``
6. **Post-call:** Pushes `Message` (`isAI: true`), clamps `aiSuspicion` to `[0, 100]`, updates `aiStrategy`, sets `aiBusy = false`, emits `ai:thinking` (`thinking: false`), calls `emitRoom(r)`.

---

## 8. Client Views, Local State & Styling

- **Socket connection (`client/src/main.tsx:44-46`):**
  `io(import.meta.env.VITE_SERVER_URL || "http://localhost:4000")` (module singleton).
- **Views (`view` state):**
  - `"home"` — Hero, feature cards, `#protocol` 3-step guide (with `IntersectionObserver` scroll-reveal).
  - `"auth"` — Codename input, `CREATE PRIVATE ROOM`, `JOIN ROOM` (code input).
  - `"lobby"` — Room code copy button, player cards grid, host `START [SOLO] HUNT` or guest `I AM READY`, `/assets/war-room.png` panel.
  - `"game"` — Shared layout for `discussion`, `voting`, and `reveal`:
    - Left `<aside>`: Player list, hidden-role card, and **the only `VOTE` buttons** (during `voting`).
    - Center `.chat`: Chat log, evidence pin toggles, quick prompts, emoji reactions, message form, interrogation form.
    - Right `.intel`: `/assets/ai-mask.png`, Side Ops launcher buttons (`memory`, `contradiction`, `trust`), `OPEN PRIVATE VOTE`, or `reveal-card` report.
    - Modal `.sideop-modal`: Client-side challenges (`Memory Lock`, `Contradiction Scan`, `Trust Matrix`).
- **Purely local (non-synced) client state:** `pinned` (evidence message IDs), `reaction` (selected emoji), `sideOp`, `sideAnswer`, `sideResult`.
- **Winner calculation (`client/src/main.tsx:354-356`):**
  `winner = Object.values(room.votes).filter((x) => x === room.aiId).length`. Treats `winner > 0` (even 1 vote) as `"HUMANITY CLEARED"`.
- **CSS cascade order (`client/src/styles.css:1-11`):**
  Google Fonts (`Space Grotesk`, `Syne`) → `overrides.css` → `gloss.css` → `motion.css` → `report.css` → `typing.css` → `redesign.css` → `scroll.css` → `console.css` → `sideops.css` → inline base styles.

---

## 9. Environment Variables & Commands

### Env loading
- `server/src/index.ts:4-6` calls `dotenv.config({ path: resolve(..., "../../.env") })` → `<repo-root>/.env`.
- `server/src/ai/provider.ts:4-6` calls `dotenv.config({ path: resolve(..., "../../../.env") })` → `<repo-root>/.env`.
- Because `provider.ts` is imported at module load time, **both** resolve to `<repo-root>/.env` in both `tsx` dev mode and compiled `dist/`.

| Variable | Side | Default / Example | Used At |
| --- | --- | --- | --- |
| `PORT` | Server | `4000` | `server/src/index.ts:244` |
| `GEMINI_API_KEY` | Server only | *(secret)* | `server/src/ai/provider.ts:21` |
| `GEMINI_MODEL` | Server only | `provider.ts`: `gemini-2.5-flash`; `.env.example`: `gemini-3.5-flash-lite` | `server/src/ai/provider.ts:10` |
| `VITE_SERVER_URL` | Client | `http://localhost:4000` | `client/src/main.tsx:45` |
| `VITE_SUPABASE_URL` | Client (unused) | placeholder in `.env.example` | Not referenced in code |
| `VITE_SUPABASE_ANON_KEY` | Client (unused) | placeholder in `.env.example` | Not referenced in code |

### Commands

```bash
npm install          # install all workspace deps
npm run dev          # run server (:4000) + client (:5173) concurrently
npm run dev:server   # tsx watch src/index.ts
npm run dev:client   # vite --host 0.0.0.0
npm run build        # runs build in workspaces (fails if shared/ workspace is expected by npm)
npm run start        # node server/dist/index.js
curl http://localhost:4000/health
```

---

## 10. Known Bugs, Leaks & Gaps (Read Before Editing)

| Severity | Issue | Exact Location |
| --- | --- | --- |
| **Critical** | **AI identity leak in `publicRoom()`:** Spreads `...r` verbatim, exposing `messages[].isAI`, `aiSuspicion`, `aiStrategy`, `aiBusy`, and `votes` before `reveal`. | `server/src/index.ts:57-66` |
| **Critical** | **AI identity leak in UI & typing event:** `ai:thinking` broadcasts `playerId: bot.id`; `.bubble.ai` styles AI messages differently; banner says `"AI IS COMPOSING A RESPONSE…"`; Side Ops filter `m.isAI`. | `server/src/index.ts:72`, `client/src/main.tsx:143,420,446,661` |
| **Critical** | **Mobile players cannot vote:** `.gamebody aside { display: none }` at `max-width: 760px` hides the only `VOTE` buttons. | `client/src/styles.css:11`, `client/src/main.tsx:387-405` |
| **High** | **Faked interrogation leaks AI role:** `game:interrogate` fabricates canned replies for *both* humans and AI using different text templates and sets `isAI: target.isAI`. | `server/src/index.ts:213-227` |
| **High** | **Vote deadlock on disconnect:** `game:vote` waits for all `r.players.filter(p => !p.isAI).length`, including `connected: false` players. No reconnect token or host migration exists. | `server/src/index.ts:202-212,234-242` |
| **High** | **LAN / cross-device client broken:** Fallback server URL is hardcoded to `http://localhost:4000` even though Vite binds `--host 0.0.0.0`; no Vite proxy exists. | `client/src/main.tsx:44-46`, `client/vite.config.ts:1` |
| **High** | **Stale Gemini fallback model & unvalidated JSON:** Default `gemini-2.5-flash` returns HTTP 404 for new API keys; `maxOutputTokens: 140` can truncate JSON; `JSON.parse` output is unvalidated (`zod` is unused). | `server/src/ai/provider.ts:10,49,62` |
| **Medium** | **Missing authorization & input guards:** Any player can emit `game:beginVote`; `room:ready` is never checked; self-voting and duplicate codenames are allowed; no rate limiting or room TTL cleanup. | `server/src/index.ts:114-233` |
| **Medium** | **Incomplete HTML shell:** `client/index.html` lacks `<!doctype html>`, `<html>`, `<head>`, `<meta name="viewport">`, and `<title>`. | `client/index.html:1` |
| **Medium** | **Dead/stub UI:** `"SERVER ONLINE"` badge is hardcoded text; `Copy` button gives no feedback; `"RUN ANOTHER CASE"` reloads the entire browser tab; reactions/pins/Trust Matrix are client-local only. | `client/src/main.tsx:65-71,290,611,714` |
| **Low** | **Unused workspace/dependencies:** `shared` in root `package.json` does not exist; `zod`, `zustand`, `framer-motion`, `@supabase/supabase-js` are installed but unused. | `package.json:4`, `server/package.json:1`, `client/package.json:1` |

---

## 11. Invariants & Editing Guidelines for Agents

1. **Never expose `GEMINI_API_KEY` to `client/`** — never prefix with `VITE_`, never place in `client/.env`.
2. **Keep `.js` import extensions in `server/src/*.ts`** (e.g., `import { ... } from "./ai/provider.js"`) because `server/tsconfig.json` uses `"moduleResolution": "NodeNext"`.
3. **Never assume `publicRoom()` is safe as-is** — when modifying room fields or game state, explicitly allow-list fields sent to clients prior to `phase === "reveal"`.
4. **Type duplication warning:** Until `shared/` is created, update `Phase`, `Player`, `Message`, and `Room` in **both** `server/src/index.ts` and `client/src/main.tsx`.
5. **Preserve CSS cascade order** in `client/src/styles.css` — later `@import` files intentionally override earlier ones (`redesign.css`, `overrides.css`, `console.css`, `sideops.css`).
6. **Quick verification commands after edits:**
   - Server type-check: `npx tsc -p server/tsconfig.json --noEmit`
   - Client type-check: `npx tsc -p client/tsconfig.json --noEmit`
   - Live server health: `curl http://localhost:4000/health`
7. **Note on `.env`:** Root `.env` is gitignored and currently holds local config; never print or commit secret values.
