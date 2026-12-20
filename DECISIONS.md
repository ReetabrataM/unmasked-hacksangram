# DECISIONS.md — UNMASKED: The Midnight Masquerade

Date: 2026-12-20
Branch: `feat/masquerade` (branched from `origin/main` commit `b659c39`)

---

## 1. Repo Audit Summary

Audited `ARCHITECTURE.md`, `git log`, `shared/`, `server/`, and `client/` before writing code:

- **Previous improvements ALREADY present in repo:**
  - `@unmasked/shared` workspace with `types.ts`, `events.ts`, `schemas.ts` (`zod`).
  - Strict allow-list `publicRoom()` in `server/src/view/publicRoom.ts` (zero forbidden keys before `reveal`).
  - Stable `playerId` + secret `token` reconnect (`room:rejoin`) via `localStorage` and `socketByPlayer`.
  - Explicit `hostId` with 15s host migration on disconnect and host-only guards.
  - Plurality voting, 1x tie runoff (30s), second-tie escape, self-vote block, connected-only completion.
  - Server-authoritative `RoomTimers` (`phaseEndsAt`).
  - Modular AI provider chain (`AIProvider`, `GeminiProvider`, `FallbackProvider`, `persona.ts`).
  - Gameplay depth from earlier sprint: Undercover word pairs, Hidden AI objectives, Human Mole, Detective/Silencer/Spotlight powers, rotating mini-round formats, Defense phase, Whispers (budget 2), live pointing, suspicion timeline, badges/streaks, daily challenge, synthesized WebAudio SFX, shareable result card, invite link modal + `/network` LAN IP discovery.
  - **Upstream PR #1 (`b659c39`)**: editorial landing page redesign (`Home.tsx`, `Shell.tsx`, `reference.css`, hero hand assets), unified blue chat palette, Vercel client build fix (`client/package.json`), and `server/tsconfig.json` `rootDir: "src"`.
- **What is MISSING (this overhaul builds it):**
  - No 2D world, tilemap, sprites, walking, customization, errands, Evening Meter, Midnight Bell, room sightings, Alibi Board, intro cinematic, Meeting Table UI, Unmasking cutscene, or virtual mobile joystick.
  - No `phaser` engine (`phaser@3.90.0` installed now; pinned to v3 to match plan & avoid v4 breaking renderer changes).
  - No `world.ts`, `collision.ts`, `appearance.ts`, `server/src/world/*`, or `server/src/ai/avatar.ts`.

---

## 2. Skills Installed (Step 0)

| Skill | Source | Location | Reason |
| --- | --- | --- | --- |
| `find-skills` | `vercel-labs/skills` (already installed) | `.agents/skills/find-skills/` | Discover agent skills as needed |
| `game-engine` | already installed | `.agents/skills/game-engine/` | 2D Canvas/WebGL/game-loop patterns |
| `phaser-core` | `gamedev-skills/awesome-gamedev-agent-skills@phaser-core` (24.9K installs) | `.agents/skills/phaser-core/` | Phaser scene lifecycle, config, camera, pixel-art & cleanup rules |

---

## 3. Do List

- Real-time 2D top-down world (**Blackwood Manor**, 40×28 tiles @ 32px = 1280×896px) rendered in **Phaser 3.90.0**, dynamically imported (code-split) inside React.
- Shared single-source-of-truth map & collision in `shared/src/world.ts` and `shared/src/collision.ts`.
- Original procedural pixel-art humanoid guests in coats/gowns wearing masks (`client/src/game/sprites/parts.ts`, `SpriteFactory.ts`): 8 masks × 12 palettes × 4 accessories, nearest-neighbour scaling, idle/walk/errand/unmasking/ghost animations, name tags.
- **The Foyer** animated lobby where guests walk around, customize their mask (`CustomizeMask.tsx`), and ready up.
- Server-authoritative movement (`world:input` @ 20 Hz, `world:snapshot` @ 10 Hz, shared `applyMove()`), client prediction/reconciliation for own guest, 100ms interpolation for remote guests.
- AI avatar controller (`server/src/ai/avatar.ts`) moving through the exact same `applyMove()` and snapshot shape as humans.
- Five interactive **errands** in the manor: Match the Portraits (Library), Pour the Wine (Kitchen), Light the Candelabras (Conservatory), Wind the Clock (Clock Tower), Sort the Letters (Study). Plus Wine Cellar second errand (optional/stretch).
- **Evening Meter** (credits both human and AI simulated errands identically; full meter triggers meeting).
- **Midnight Bell** in Grand Ballroom (once per guest per match, 20s cooldown after meeting, standing-range check).
- Room **Sightings** recorder (every 2s, strictly per viewer) and **Alibi Board** in the Meeting Table.
- New match flow integrated cleanly with existing phases:
  `lobby` (Foyer) → `intro` (4s cinematic) → `roam` (90s) → `discussion` (Meeting Table, label "Meeting") → `defense` (optional top-2) → `voting` (30s portrait vote) → `unmasking` (8s cutscene) → `roam` or `reveal` (final report).
- Candlelight lighting overlay (soft dim blue, never pitch black), dust motes, flickering candles, moonlight beams, iris/bell screen shake, synthesized WebAudio footsteps/bell/chime/stamp/unmasking sting/ambient drone + mute + reduced-effects toggle.
- Mobile virtual joystick + context action button + landscape hint.
- Strict secrecy & fairness tests (`publicRoom()`, `world:snapshot` identical human vs AI keys, anti-teleport/anti-wall-clip, banned-word scan).

---

## 4. Do-Not List

- Do NOT copy Among Us sprites, bean-with-visor silhouette, sounds, map layout, colour names, or UI art.
- Banned words in code, assets, and UI: `crewmate`, `impostor`, `sus`, `vent`, `skeld`, `polus`.
  *(Note: existing fallback/persona strings in `server/src/ai/` contain `"sus"` — we will clean those up in Phase 7 / AI update so the banned-word check passes cleanly!)*
- Do NOT reuse `ai-mask.png` or caseboard art as in-world game sprites.
- Do NOT add kill, vent, or sabotage mechanics in the main build.
- Do NOT send role info, AI controller state, `aiWord`, `isAI`, or errand realness before reveal.
- Do NOT give the AI different speed, sprite, footstep sound, name style, or snapshot fields.
- Do NOT break existing chat, voting, reconnect, host migration, timers, invite links, or PR #1 editorial landing page.
- Do NOT put `GEMINI_API_KEY` under `client/` or print `.env` values.
- Do NOT delete folders, force-push, reset history, or run destructive commands.

---

## 5. Assumptions (from Section 0)

| # | Status | Notes |
| --- | --- | --- |
| A1 | Confirmed | Borrow genre elements only; original masquerade world & characters. |
| A2 | Confirmed | Blackwood Manor, midnight masquerade. |
| A3 | Confirmed | All new art & sound generated procedurally in code (CC0/code-authored). |
| A4 | Confirmed | AI walks the manor & performs simulated errands via the same `applyMove()` & snapshot pipeline. |
| A5 | Confirmed | Focus on crisp, complete, playable demo: one full map, 5+ errands, sound, mobile joystick. |
| A6 | Confirmed | Phaser 3 (`3.90.0`) mounted inside React via dynamic `import()`. |

---

## 6. Deviations Log

| Phase | Deviation | Reason |
| --- | --- | --- |
| 0 | Pinned `phaser@3.90.0` instead of npm latest (`4.3.0`) | Plan explicitly specifies Phaser 3; avoids v4 renderer/filter breaking changes. |
| 0 | Kept internal phase name `discussion` (displayed as **Meeting**) | Matches plan's suggestion to avoid unnecessary breakage across existing handlers & tests. |
| 0 | Preserved upstream PR #1 editorial Home/Auth/Shell redesign | Fast-forwarded `main` from `origin/main` (`b659c39`) before creating `feat/masquerade`; Phaser game mounts in Foyer (`lobby`) and Manor (`intro`/`roam`/`unmasking`). |
| 0 | Replaced banned word `"sus"` in existing AI fallback/persona strings | Ensures zero banned words across code & UI per Section 2. |
