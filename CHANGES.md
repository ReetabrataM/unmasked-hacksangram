# Post-Clone Changelog & Implementation Documentation

This document summarizes every issue fixed, feature added, file modified, and implementation detail completed on `unmasked-hacksangram` **after cloning commit `84ac92d`**.

## Overview

| Metric | Value |
| --- | --- |
| Baseline commit (cloned) | `84ac92d` — `Remove generated TypeScript cache` |
| Previous pushed commits | `744eb90`, `984d79b` |
| Latest update | Commit 3 — Full gameplay depth bundle + `CHANGES.md` |
| Remote | `https://github.com/ReetabrataM/unmasked-hacksangram` (`main`) |

---

## Local Environment Setup (Untracked / Not Committed)

- Installed workspace dependencies (`npm install`) and added `vitest` as a root dev dependency.
- Configured gitignored root `.env` with `GEMINI_API_KEY`, `PORT=4000`, `GEMINI_MODEL=gemini-3.5-flash-lite`, and placeholder Supabase variables from `.env.example`.
  - Confirmed `gemini-2.5-flash` (the original hardcoded fallback) returned **HTTP 404** for the key, while `gemini-3.5-flash-lite` and `gemini-3-flash-preview` returned **HTTP 200**.
- Verified `.env` is ignored by Git and never placed in `client/` or exposed via `VITE_` prefixes.
- Built a local knowledge graph under `graphify-out/` (kept **untracked** so machine-specific paths and caches are not pushed).

---

## Commit 1 — `744eb90`
**Message:** `Implement secrecy, reliability, AI quality, UI fixes, and shared types` (`46 files changed, +4,978 / -1,056`)

### 1. Shared Workspace & Schema Validation (Group A)
- **Problem:** Root `package.json` declared a `"shared"` workspace that did not exist; types were duplicated across `server/src/index.ts` and `client/src/main.tsx`, and incoming Socket.IO payloads were unvalidated (`zod` was unused).
- **How it was implemented:**
  - Created `@unmasked/shared` (`shared/package.json`, `shared/tsconfig.json`, `shared/src/index.ts`):
    - `shared/src/types.ts` — single-source-of-truth types (`Phase`, `Player`, `PublicPlayer`, `Message`, `PublicMessage`, `Room`, `PublicRoom`, `Interrogation`, `Outcome`, `Difficulty`, `AIPersona`, `AIStrategy`, `RoomAck`).
    - `shared/src/events.ts` — typed `ClientToServerEvents` and `ServerToClientEvents` interfaces.
    - `shared/src/schemas.ts` — `zod` schemas for every incoming Socket.IO payload plus `aiReplySchema`.
  - Added `@unmasked/shared: "*"` to `server/package.json` and `client/package.json`.
  - Updated root `package.json` scripts (`build` builds `shared` → `server` → `client`; added `test: "vitest run"`).
  - Added `shared/dist/` to `.gitignore`.

### 2. Secrecy Fixes — Closing Information Leaks (Phase 1)
- **Problem:** `publicRoom()` spread `...r` verbatim, exposing `messages[].isAI`, `aiSuspicion`, `aiStrategy`, `aiBusy`, and other players' `votes` before reveal. `ai:thinking` sent `playerId: bot.id`. Client styled AI messages with `.bubble.ai`, showed `"AI IS COMPOSING A RESPONSE…"`, and Side Ops filtered on `m.isAI`. `game:interrogate` faked canned text for both humans and AI with role-revealing templates.
- **How it was implemented:**
  - **Allow-list projection (`server/src/view/publicRoom.ts`):** Rebuilt `publicRoom(room, viewerId)` field by field returning `PublicRoom`. Private fields (`isAI`, `aiId`, `aiIds`, `aiSuspicion`, `aiStrategy`, `aiPersona`, `aiBusy`, `token`, and other players' `votes`) are omitted until `phase === "reveal"`. During `voting`, clients see only `hasVoted` booleans and their own `myVote`.
  - **Identity-neutral typing:** Replaced `ai:thinking` with `player:typing` (`{ playerId, typing }`) emitted identically for human and AI players. Wired human input typing events in `client/src/views/Game.tsx`.
  - **Removed visual tells:** Deleted `.bubble.ai` from `client/src/styles.css`, `client/src/gloss.css`, and `client/src/redesign.css`. Replaced `.ai-typing` and `"AI IS COMPOSING A RESPONSE…"` with neutral `.typing-indicator` in `client/src/typing.css`.
  - **Role-neutral Side Ops (`server/src/handlers/chat.ts`):** Moved `Memory Lock` (`sideop:memory`) and `Contradiction Scan` (`sideop:contradiction`) to the server operating solely on the visible transcript without reading `isAI`. Kept `Trust Matrix` as private client-side notes.
  - **Real interrogation flow (`server/src/handlers/interrogate.ts`):** Records `{ id, fromId, fromName, targetId, text, answered, createdAt, expiresAt }`, posts the question publicly, sends `interrogate:prompt` only to the target if human (answered via an inline answer box emitting `game:interrogateAnswer`), routes through the Gemini pipeline with normal human-like delay if AI, and posts a neutral `[no answer]` line after 30 seconds for either role.

### 3. Reliability, Fair Rules, Mobile & LAN Support (Phase 2)
- **Problem:** Player identity was tied to `socket.id` (refresh permanently orphaned the player). Disconnected players deadlocked voting. Any player could open voting. Win rule counted even 1 vote on the AI as a win. `client/index.html` lacked doctype/head/viewport/title. Mobile CSS hid `<aside>`, which held the only `VOTE` buttons. Fallback server URL was hardcoded to `http://localhost:4000`, breaking phones on LAN.
- **How it was implemented:**
  - **Stable identity & reconnect (`server/src/game/phases.ts`, `server/src/handlers/context.ts`, `server/src/handlers/room.ts`, `client/src/socket.ts`):**
    - Server generates stable `playerId` and secret random `token` on `room:create` and `room:join`.
    - Client stores `{ code, playerId, token }` in `localStorage` and emits `room:rejoin` on every socket connect.
    - Server verifies `playerId` + `token`, rebinds the new `socket.id` in `socketByPlayer`, marks `connected = true`, and re-sends `room:state`.
    - Per-player emits route through `socketByPlayer.get(playerId)`.
  - **Host migration & authorization:** Tracked explicit `hostId`. When the host disconnects for >15 seconds (`HOST_MIGRATION_DELAY_MS`), ownership migrates to the next connected human. Gated `room:start`, `room:settings`, `game:beginVote`, and `room:rematch` on `playerId === room.hostId`.
  - **Voting rules (`server/src/game/voting.ts`, `server/src/handlers/vote.ts`):**
    - Blocks self-votes, invalid targets, spectator/eliminated voters, and out-of-phase votes.
    - Completion checks only connected active humans (`!p.isAI && p.connected && !p.eliminated && p.role === "player"`).
    - Resolves by plurality; first tie triggers one 30-second runoff (`runoffIds`); second tie resolves as `tie_escape` (AI wins).
    - Server computes `outcome` (`humansWin`, `caughtIds`, `eliminatedId`, `reason`, `tally`) and returns it at `reveal`.
  - **Phase timers (`server/src/game/timers.ts`):** Per-room `setTimeout` registry with `phaseEndsAt` sent in `PublicRoom` (5 min discussion, 60s voting, 30s runoff). Cleared on every manual advance/rematch. Client renders a live countdown.
  - **Mobile & LAN:**
    - Rewrote `client/index.html` with `<!doctype html>`, `<meta charset>`, `<meta name="viewport">`, and `<title>`.
    - Derived `SERVER_URL` from `import.meta.env.VITE_SERVER_URL ?? ${window.location.protocol}//${window.location.hostname}:4000`.
    - Moved voting into a responsive `.vote-panel` grid inside the main chat column so voting works on narrow/mobile viewports (375 px).
    - Gated Express and Socket.IO CORS behind `CLIENT_ORIGIN` in production (`.env.example` updated).
  - **Abuse guards:** Per-socket chat rate limit (5 messages per 10 seconds), case-insensitive duplicate codename rejection, and a 5-minute sweep deleting rooms where all humans have been disconnected for 30 minutes (`ROOM_IDLE_TTL_MS`).

### 4. Believable AI & Provider Abstraction (Phase 3)
- **Problem:** Gemini prompt sat inside `contents` without `systemInstruction` or `responseSchema`, `maxOutputTokens: 140` risked truncating JSON, parsed JSON was unvalidated, default model `gemini-2.5-flash` 404'd for new keys, AI replied instantly on every message, and used 4 obvious names (`Shadow`, `Echo`, `Nox`, `Vesper`).
- **How it was implemented:**
  - `server/src/ai/AIProvider.ts` — `AIProvider` interface, `ReplyContext`, `AIReply`, `ProviderChain`, `clampReply()` (220 chars), `normalizeText()` + `jaccardSimilarity()` duplicate check (>0.8 against last 5 AI messages), `computeReplyDelayMs()` (1.5–6s scaled by length + jitter), and `shouldBotReply()` (~60% tuned by difficulty; always when addressed by name).
  - `server/src/ai/gemini.ts` — `GeminiProvider` using `systemInstruction`, `responseSchema`, `maxOutputTokens: 320`, `zod` validation via `aiReplySchema`, single retry on failure, `gemini-3.5-flash-lite` default matching `.env.example`, and explicit HTTP 404/status logging.
  - `server/src/ai/fallback.ts` — `FallbackProvider` with varied, casual fallback responses.
  - `server/src/ai/persona.ts` — `terse`/`chatty`/`skeptical` personas, `easy`/`normal`/`hard` difficulty prompts, style mimicry using the last 6 human messages, natural imperfection rules, and a 16-name human-sounding codename pool.
  - `server/src/ai/provider.ts` — exports the configured `ProviderChain([new GeminiProvider(), new FallbackProvider()])` and helper utilities.

### 5. Game Depth, Modular Refactor & Storage Layer (Phase 4)
- **Rematch:** Added host-only `room:rematch` resetting phase, round, messages, votes, AI state, pins, reactions, and interrogations while keeping players, room code, and session scores. Replaced `window.location.reload()`.
- **Multi-round elimination & spectators:** Added `eliminated`, `role: "player" | "spectator"`, and `round`. Eliminated players and late joiners receive `room:state` and chat, but `chat:send` and `game:vote` are rejected.
- **Topic bank (`server/src/topics.ts`):** 20 curated prompts across `ethics`, `tech`, `culture`, and `hypothetical`, avoiding repeats via `usedTopics`, plus host custom topics and lobby settings (`difficulty`, `aiCount: 1 | 2`).
- **Shared case board:** Moved pins (`board:pin`) and emoji reactions (`board:react`) to the server and synced them inside `PublicRoom`.
- **Session scoreboard & vote breakdown:** Server tracks `scores` (+1 per correct AI vote; +1 per fooled human for AI). Reveal card displays who voted for whom, resolution reason, revealed AI identity, and sorted scoreboard.
- **Store abstraction (`server/src/store/RoomStore.ts`, `server/src/store/MemoryStore.ts`):** Defined `RoomStore` interface (`get`, `set`, `delete`, `touch`, `all`, `size`, `sweepInactive`) and shipped `MemoryStore`.
- **Optional match history (`server/src/history.ts`):** Posts finished match summaries to Supabase REST when real credentials are configured; safely no-ops for placeholder/missing env vars.
- **Client refactor:** Split the 738-line `client/src/main.tsx` into `client/src/socket.ts`, `client/src/components/Shell.tsx`, `client/src/views/Home.tsx`, `client/src/views/Auth.tsx`, `client/src/views/Lobby.tsx`, and `client/src/views/Game.tsx`. Live navbar status pill reflects real socket connect/disconnect state.

### 6. UI Fixes Caught During Live Testing
- **Black-on-black / narrow codename input (`client/src/overrides.css`, `client/src/redesign.css`):** Wrapping auth inputs inside `<form>` broke the direct-child selector `.auth>input`, dropping `color: white`, `width: 100%`, and `outline: 0`. Changed to `.auth input`, added `caret-color`, visible placeholder color, and a `#ff5966` focus border.
- **Indistinguishable chat messages & giant red reaction/pin buttons (`client/src/views/Game.tsx`, `client/src/styles.css`, `client/src/redesign.css`, `client/src/typing.css`):**
  - Turned every message into a rounded card tinted by the sender's **seat index** color (`--sender-color` via `color-mix()`), with a `4px` colored left border, matching circular initial avatar, sender name color, and timestamp (never derived from `isAI`).
  - Added right-inset + `YOU` pill for self messages, centered pill for `SYSTEM` messages, and amber highlight for pinned evidence. Expanded color palette to 9 colors.
  - Scoped `.chat button` to `.chat > form:not(.interrogate-inbox):not(.interrogate) button` so `PIN EVIDENCE`, reaction pills, and `ANSWER` buttons no longer inherited `width: 56px` and solid red/cyan backgrounds.

### 7. Regression Tests & Architecture Docs
- Added `server/src/__tests__/core.test.ts` (Vitest) covering:
  - `publicRoom()` contains zero forbidden keys (`isAI`, `aiId`, `aiIds`, `aiSuspicion`, `aiStrategy`, `aiPersona`, `aiBusy`, `token`, `votes`) before `reveal`.
  - `publicRoom()` includes `aiId` and per-player `isAI` at `reveal`.
  - Plurality win resolution, single tie runoff, and second-tie escape.
  - Self-vote rejection, invalid target rejection, and disconnected-player completion.
  - Legal phase transitions and timer clearing on manual advance.
  - Rejoin rejects wrong tokens and restores the same `playerId` with the valid token.
- Created `ARCHITECTURE.md` at the repo root documenting the codebase for AI agents.

---

## Commit 2 — `984d79b`
**Message:** `Add invite link copy modal, lobby invite slot, and LAN IP discovery` (`9 files changed, +421 / -30`)

- **Problem:** Inviting friends required manually reading out a 6-character code, and `localhost` invite URLs would not work for phones on the same Wi-Fi. The lobby player grid also left an empty gap beside the host card, and the diamond avatar rotated player initials sideways.
- **How it was implemented:**
  - **LAN IP discovery (`server/src/index.ts`):** Added `GET /network` returning `{ lanHost }` (first non-internal IPv4 address from `os.networkInterfaces()`). Exported `SERVER_URL` from `client/src/socket.ts`.
  - **Invite link modal (`client/src/components/InviteModal.tsx`):** Added `useInviteUrl(roomCode)` (automatically swaps `localhost`/`127.0.0.1` for `lanHost` when sharing locally) and `InviteModal` with read-only link input, **COPY LINK**, **CODE** copy, and native **SHARE** (`navigator.share` when supported).
    - *Note:* An offline QR code (`qrcode.react`) was initially prototyped, then **removed** per user request before committing, leaving only link + copy + share (`qrcode.react` uninstalled cleanly).
  - **Lobby (`client/src/views/Lobby.tsx`):** Upgraded the room code card with compact **CODE** and **LINK** copy buttons (with `COPIED` feedback) and added a dashed **`+ INVITE PLAYERS`** slot card (`COPY INVITE LINK`) when fewer than 8 players are present.
  - **Invited Auth flow (`client/src/views/Auth.tsx`, `client/src/main.tsx`):** Opening `/?room=CODE` displays `"You've been invited."` + `JOINING ROOM <code>` banner, promotes **`JOIN ROOM <code>`** as the primary CTA, and submits directly to join on `Enter`.
  - **In-game header (`client/src/views/Game.tsx`):** Added a compact **`INVITE`** button (`Link2` icon) next to the timer so late friends can still copy/open the link and join as spectators.
  - **Avatar rotation fix (`client/src/redesign.css`):** Wrapped avatar initials in `<span>` inside `Lobby.tsx` and counter-rotated `.playercard .avatar span` by `-45deg`.
  - **Styles (`client/src/typing.css`):** Added responsive styles for `.roomcode-actions`, `.invite-slot`, `.invite-header-btn`, `.invite-banner`, and `.invite-modal`.

---

## Commit 3 — Gameplay Depth, Mini-Rounds, Roles, Replay & Atmosphere
**Scope:** Implemented all mentor-recommended gameplay depth upgrades across `shared/`, `server/`, and `client/`, plus expanded unit & live E2E verification.

### 1. Asymmetric Information ("Undercover" Word Pair Mode)
- Added `mode: "classic" | "undercover"` and regional `WORD_PAIRS` in `server/src/topics.ts` (e.g., `Cricket` vs `Baseball`, `Hostel Mess` vs `Tiffin Box`, `Fuchka` vs `Churmur`).
- `publicRoom()` exposes only `myWord` to humans during active play; the AI receives its related `aiWord` inside `systemInstruction`, and both words (`wordPair`) are revealed at `reveal`.

### 2. Hidden AI Objectives
- Created `server/src/game/objectives.ts` (`assignAIObjective`, `evaluateAIObjectives`).
- Each AI bot gets a secret match objective: `say_word` (steer humans to say a bait word), `frame_player` (get a human pointed at or voted), or `stay_quiet_early` (low-profile first 30s).
- Objectives are kept private until `reveal`, where pass/fail status is displayed.

### 3. Human Mole & One-Time Power Roles
- Added `SpecialRole` (`"none" | "mole" | "detective" | "silencer" | "spotlight"`) and `assignSpecialRoles()` in `server/src/game/phases.ts` with host lobby toggles (`enableMole`, `enablePowers`).
- **Human Mole** (3+ humans): sees `myMoleAllyIds` strictly scoped in `publicRoom()` and wins bonus points if the AI escapes.
- **One-time powers** (`server/src/handlers/social.ts`, `game:usePower`):
  - **Detective:** private human/AI verification scan (`power:result`).
  - **Silencer:** mutes a target for 30s (`mutedUntil`).
  - **Spotlight:** forces a target to answer publicly within 20s (reuses `interrogate:prompt`).

### 4. Rotating Mini-Rounds & Defense Speeches
- Added 6 round formats (`free_chat`, `one_sentence`, `two_truths`, `finish_story`, `rapid_fire`, `hot_take` with `AGREE`/`DISAGREE` stance pills) and automatic rotation across multi-round matches (`rotateRounds`).
- Inserted `phase: "defense"` (`DEFENSE_DURATION_MS = 20s`): top 2 most-pointed players take the stand sequentially with chat locked to the active speaker; AI delivers a defense plea via Gemini.

### 5. Private Whispers (2-Per-Match Budget) & Live Accusation Points
- Added `game:whisper` (`whisperBudget = 2`): strictly scoped in `publicRoom()` to sender and recipient only; AI can reply privately when whispered.
- Added `game:point` with 5s cooldown (`POINT_COOLDOWN_MS`): visible accusation counters feeding into both defense selection and AI prompts.

### 6. Stronger AI Opponent & Regional Language Packs
- Expanded personas (`terse`, `chatty`, `skeptical`, `joker`, `agreeable`), active `accuse` / `defend` strategies reacting to live points, and `hard` difficulty style mimicry (`mimicTargetId`).
- Added **English**, **Hinglish**, and **Banglish** topic banks, word pairs, slang instructions, and localized fallbacks across `server/src/topics.ts`, `server/src/ai/persona.ts`, and `server/src/ai/fallback.ts`.

### 7. Reveal Replay, Progression, Daily Challenge & Shareable Result Card
- **Suspicion Timeline (`client/src/components/SuspicionChart.tsx`):** SVG line chart of `aiTimeline` snapshots, strategy chips, and highlighted "closest calls" on reveal.
- **Badges & Streaks (`client/src/utils/badges.ts`):** `BLOODHOUND`, `FOOLED BY ECHO`, `PERFECT MOLE`, `FIRST BLOOD`, `DAILY SLEUTH`, and `SHARP EYE` stored in `localStorage`.
- **Daily Challenge & Leaderboard (`server/src/daily.ts`, `GET /daily`):** deterministic daily seed locking topic, word pair, persona, language, difficulty, and format, plus in-memory daily leaderboard launchable from the Lobby.
- **Shareable Result Card (`client/src/components/ResultCardModal.tsx`):** `1080×600` canvas PNG export with verdict, topic, word pair, peak suspicion quote, and suspicion curve.

### 8. Atmosphere & Secrecy Fix
- Added synthesized Web Audio SFX (`client/src/utils/sound.ts`) with navbar `SFX ON/OFF` toggle: phase changes, last-10s heartbeat pulse, point/whisper/power cues, and reveal sting.
- Added Case File noir story intro modal and glitch unmasking reveal animations.
- Tightened `server/src/view/publicRoom.ts` so optional private keys are omitted rather than emitted as `undefined`, guaranteeing zero forbidden keys appear before `reveal`.

### 9. New & Updated Files (Commit 3)
- **Shared:** `shared/src/types.ts`, `shared/src/events.ts`, `shared/src/schemas.ts`
- **Server:** `server/src/daily.ts`, `server/src/game/objectives.ts`, `server/src/handlers/social.ts`, plus updates to `index.ts`, `topics.ts`, `view/publicRoom.ts`, `game/phases.ts`, `game/timers.ts`, `game/voting.ts`, `handlers/context.ts`, `handlers/room.ts`, `handlers/chat.ts`, `handlers/vote.ts`, `handlers/interrogate.ts`, `ai/AIProvider.ts`, `ai/persona.ts`, `ai/gemini.ts`, `ai/fallback.ts`, and `__tests__/core.test.ts`
- **Client:** `client/src/utils/sound.ts`, `client/src/utils/badges.ts`, `client/src/components/SuspicionChart.tsx`, `client/src/components/ResultCardModal.tsx`, plus updates to `main.tsx`, `components/Shell.tsx`, `views/Lobby.tsx`, `views/Game.tsx`, and `typing.css`

---

## Items Intentionally Deferred (Per Plan)

- **`RedisStore` and Socket.IO Redis adapter:** `RoomStore` interface is ready in `server/src/store/RoomStore.ts`, shipping with `MemoryStore` for now.
- **Supabase database table & leaderboard UI:** `server/src/history.ts` is wired to POST finished matches when real credentials are supplied, and no-ops while placeholder credentials remain in `.env`.

---

## Verification Summary

| Check | Command | Result |
| --- | --- | --- |
| Server type-check | `npx tsc -p server/tsconfig.json --noEmit` | Passed |
| Client type-check | `npx tsc -p client/tsconfig.json --noEmit` | Passed |
| Unit / regression tests | `npx vitest run server/src/__tests__/core.test.ts` | Passed (14/14 — secrecy, Mole & whisper scoping, objectives, defense queue, daily challenge, voting/runoff, rejoin) |
| Live E2E WebSocket test | 3-human + Gemini AI Node script (`io`) | Passed (Undercover Hinglish word pair, non-Mole leak check, stance tag, live AI reply, points, whisper scoping, Silencer power, defense → voting → reveal, rematch) |
| Production build | `npm run build` (`shared`, `server`, `client`) | Passed |
| Health endpoint | `curl http://localhost:4000/health` | `200 OK` |
| Network discovery | `curl http://localhost:4000/network` | `200 OK` |
| Daily challenge endpoint | `curl http://localhost:4000/daily` | `200 OK` |
| Secret scan before pushes | `git diff --cached` check | No secrets staged; `.env` ignored |
| QR cleanup check | `grep -rni "qrcode\|qr-frame\|qr-modal" client/` | Zero references remaining |
