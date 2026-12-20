# PROGRESS.md — UNMASKED: The Midnight Masquerade

- [x] **Step 0**: Verified `find-skills`, `game-engine`; installed `phaser-core` skill; pinned `phaser@3.90.0`
- [x] **Step 1**: Fast-forwarded `origin/main` (`b659c39`), branched `feat/masquerade`, audited repo, created `DECISIONS.md` and `PROGRESS.md`
- [ ] **Phase 1**: Engine foundation (`shared/src/world.ts`, `shared/src/collision.ts`, `GameCanvas.tsx`, `Boot.ts`, `Manor.ts`, procedural tiles, camera follow, local walking)
- [ ] **Phase 2**: Sprites & customization (`appearance.ts`, `parts.ts`, `SpriteFactory.ts`, `Foyer.ts`, `CustomizeMask.tsx`)
- [ ] **Phase 3**: Multiplayer world (`world:input`, `world:snapshot`, `server/src/world/engine.ts`, `sightings.ts`, `server/src/ai/avatar.ts`, prediction & interpolation)
- [ ] **Phase 4**: Errands, Evening Meter & Midnight Bell (`server/src/world/errands.ts`, `meter.ts`, 5 mini-games + optional cellar errand)
- [ ] **Phase 5**: Meeting Table, Alibi Board, Unmasking cutscene & full phase loop (`intro` → `roam` → `discussion` → `defense` → `voting` → `unmasking` → `roam`/`reveal`)
- [ ] **Phase 6**: Polish (lighting, particles, WebAudio synth, transitions, mobile joystick, reduced-effects mode)
- [ ] **Phase 7**: QA, leak & fairness tests, banned-word check, bundle check, `ARCHITECTURE.md`, `ASSET_LICENSES.md`, demo script
