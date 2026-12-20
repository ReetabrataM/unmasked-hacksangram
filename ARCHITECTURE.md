# ARCHITECTURE.md — UNMASKED: The Midnight Masquerade

> Agent- and developer-readable system reference for `unmasked-hacksangram` (branch `feat/masquerade`).
> Every path, event, and invariant below reflects the actual repository state.

## 1. TL;DR

**UNMASKED — The Midnight Masquerade** is a real-time multiplayer social deduction game set inside **Blackwood Manor**. Guests join a room via invite link or code, walk around an animated **Foyer** customizing their procedural pixel-art mask, enter the manor together after a role-neutral intro cinematic, complete manor **errands** to fill the **Evening Meter**, ring the **Midnight Bell**, compare private room **Sightings** on the **Alibi Board** at **The Table**, vote on portraits, watch **The Unmasking** cutscene at the Foyer door, and inspect the final reveal replay.

- **Monorepo:** npm workspaces (`shared`, `server`, `client`).
- **World engine:** Phaser `3.90.0` (dynamically imported / code-split inside React 18 + Vite 6).
- **Server:** Express 4 + Socket.IO 4 + TypeScript (`NodeNext`, `.js` imports).
- **AI:** Modular `ProviderChain` (`GeminiProvider` → `FallbackProvider`) + server-side `avatar.ts` waypoint controller sharing the exact same `applyMove()` and `world:snapshot` shape as humans.
- **State bridge:** `zustand` (`client/src/store/gameStore.ts`) connecting Phaser scenes and React overlays.

---

## 2. Module Layout

```text
shared/src/
  types.ts        Phase, Player, PublicPlayer, Room, PublicRoom, WorldSnapshot, Sighting, UnmaskingData
  events.ts       Typed ClientToServerEvents & ServerToClientEvents
  schemas.ts      zod validation for every incoming Socket.IO payload
  appearance.ts   8 masks, 12 palettes, 4 accessories, coat/gown, zod schema, randomAppearance()
  world.ts        Blackwood Manor (40x28 @ 32px = 1280x896), 9 rooms, walls, doorways, props, 6 errands, bell, candles, waypoints
  collision.ts    Shared applyMove(), resolveWallCollision(), getRoomAt(), isNearPoint(), MOVE_SPEED

server/src/
  index.ts        Express (/health, /network, /daily), Socket.IO, 20 Hz world loop (10 Hz snapshots, 2s sightings)
  daily.ts        Deterministic daily challenge & leaderboard
  topics.ts       English/Hinglish/Banglish topics, undercover word pairs, case intros, rotating round formats
  history.ts      Optional Supabase REST match history
  view/publicRoom.ts  Strict allow-list projection (zero forbidden keys before reveal)
  store/          RoomStore.ts, MemoryStore.ts
  game/           phases.ts, voting.ts, timers.ts, objectives.ts
  world/          engine.ts, sightings.ts, errands.ts, meter.ts
  handlers/       context.ts, room.ts, chat.ts, vote.ts, interrogate.ts, social.ts, world.ts
  ai/             AIProvider.ts, gemini.ts, fallback.ts, persona.ts, provider.ts, avatar.ts

client/src/
  main.tsx        App shell routing home/auth/lobby/intro/roam/meeting/unmasking/reveal
  socket.ts       Socket.IO singleton, SERVER_URL derivation, sessionStorage/localStorage rejoin
  store/gameStore.ts  Zustand bridge between Phaser and React
  game/
    GameCanvas.tsx      Dynamic import mount/cleanup for Phaser 3
    scenes/             Boot.ts, Manor.ts (serves Foyer & Manor roam)
    sprites/            parts.ts (24x32 pixel grids), SpriteFactory.ts (texture & PNG portrait cache)
    world/              tilemap.ts (procedural manor texture), lighting.ts (soft candlelight veil)
    net/                interpolation.ts (100ms remote buffer), prediction.ts (client prediction + reconciliation)
    audio/synth.ts      Synthesized WebAudio footsteps, bell, errand chime, vote stamp, unmasking sting, drone
    errands/ErrandModal.tsx  6 interactive mini-games
  ui/
    CustomizeMask.tsx   Live mask/palette/accessory/silhouette studio
    IntroCinematic.tsx  Role-neutral 4s intro lineup
    AlibiBoard.tsx      Private per-viewer sightings list
    Unmasking.tsx       7s unmasking cutscene
    Hud.tsx             Evening Meter, errand checklist, room plaque, timer, reduced-FX toggle
    Joystick.tsx        Mobile virtual joystick + contextual action button
  views/                Home.tsx, Auth.tsx, Lobby.tsx, Game.tsx
  components/           Shell.tsx, InviteModal.tsx, SuspicionChart.tsx, ResultCardModal.tsx
  utils/                sound.ts, badges.ts
```

---

## 3. Match Phase Flow

```mermaid
stateDiagram-v2
  [*] --> lobby: room:create (Foyer walk + CustomizeMask)
  lobby --> intro: room:start (host only, 4s role-neutral lineup)
  intro --> roam: timer (90s manor walk + errands)
  roam --> discussion: bell:ring OR Evening Meter full OR timer OR host
  discussion --> defense: top 2 pointed guests (20s each, optional)
  discussion --> voting: no defense queue (30s portrait vote)
  defense --> voting: after defense speeches
  voting --> voting: 1st tie (25s runoff)
  voting --> unmasking: plurality / 2nd tie (7s cutscene)
  unmasking --> roam: multi-round continues (next round format)
  unmasking --> reveal: match ended (timeline, word pair, objectives, scoreboard, PNG card)
  reveal --> lobby: room:rematch (host only)
```

---

## 4. World & Masquerade Events

| Event | Dir | Payload | Authority & Secrecy Notes |
| --- | --- | --- | --- |
| `world:input` | C→S | `{ code, seq, dx, dy }` | Rate-limited (~20 Hz), clamped unit vector, shared `applyMove()` |
| `world:snapshot` | S→C | `{ t, players: [{ id, x, y, dir, anim, roomId }], ackSeq? }` | **Identical keys for humans & AI**, zero role flags |
| `appearance:set` | C→S | `{ code, appearance }` | Foyer only, validated by `appearanceSchema` |
| `errand:start` | C→S | `{ code, stationId }` | Proximity checked against `ERRAND_STATIONS` |
| `errand:complete` | C→S | `{ code, stationId, proof }` | Min-duration enforced; credits Evening Meter identically for humans & AI |
| `bell:ring` | C→S | `{ code }` | Once per match per guest, 20s cooldown, Ballroom bell range check |
| `meter:update` | S→C | `{ value, goal }` | Shared progress bar; full meter triggers Meeting |
| `sightings:list` | S→C | `{ items: Sighting[] }` | Strictly per viewer (Alibi Board) |

---

## 5. Secrecy Invariants (Must Never Break)

1. `publicRoom()` in `server/src/view/publicRoom.ts` uses a strict allow-list and omits private optional keys (`isAI`, `aiId`, `aiIds`, `aiSuspicion`, `aiStrategy`, `aiPersona`, `aiBusy`, `aiObjectives`, `aiTimeline`, `mimicTargetId`, `humanWord`, `aiWord`, `wordPair`, `token`, `votes`, `sightingsByPlayer`, `completedErrands`) before `reveal`.
2. `world:snapshot` emits exact keys `anim,dir,id,roomId,x,y` for every guest — humans and AI alike.
3. AI sprites are built by the exact same `SpriteFactory` from `Player.appearance`.
4. AI movement passes through `applyMove()` at `<= MOVE_SPEED` with waypoint pathing and natural pauses.
5. Banned vocabulary check (`crewmate`, `impostor`, `sus`, `vent`, `skeld`, `polus`) must remain zero.
6. Never place `GEMINI_API_KEY` under `client/` or print `.env` values.

---

## 6. Verification Commands

```bash
npx tsc -p server/tsconfig.json --noEmit
npx tsc -p client/tsconfig.json --noEmit
npx vitest run server/src/__tests__/core.test.ts
npm run build
grep -rniE "\b(crewmate|crewmates|impostor|impostors|imposter|imposters|sus|vent|vents|skeld|polus)\b" shared/src server/src client/src
```

---

## 7. Quick Demo Script (60 Seconds)

1. Open `http://localhost:5173` → click **Enter** → enter codename → create a room.
2. In **The Foyer**, walk with `WASD` and open **Customize Mask** — switch between `fox`, `owl`, `stag`, emerald/crimson palettes, top hat/feather, coat/gown.
3. Click **Copy Link** to open a 2nd & 3rd browser tab and join the same room (notice all 3 guests walking in the Foyer together).
4. Start the hunt → watch the 4s **"One of you is not human"** intro cinematic with all guest portraits.
5. Roam **Blackwood Manor** — complete an errand (e.g. **Pour the Wine** in Kitchen or **Light the Candelabras** in Conservatory) and watch the **Evening Meter** fill while dust motes drift under flickering candlelight.
6. Walk to the brass **Midnight Bell** in the Grand Ballroom and press **`E`** → bell rings + screen shakes → opens **The Table** with private **Alibi Board** sightings.
7. Chat, point at a guest, vote on a pixel portrait → watch **The Unmasking** cutscene and final **Suspicion Timeline** + **Share Result Card**.
