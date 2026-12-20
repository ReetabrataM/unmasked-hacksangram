# ASSET_LICENSES.md

All new visual and audio assets created for **UNMASKED: The Midnight Masquerade** are **procedurally generated in code** with zero external copyrighted assets.

| Asset / Module | Origin | License |
| --- | --- | --- |
| Guest sprites (8 masks, 12 palettes, 4 accessories, animations) | Procedurally generated from string grids in `client/src/game/sprites/parts.ts` + `SpriteFactory.ts` | Original / Project License |
| Blackwood Manor tilemap textures (marble, wood, stone, carpet, walls, props, bell, candelabras) | Procedurally drawn onto Canvas in `client/src/game/world/tilemap.ts` | Original / Project License |
| Lighting, dust motes, moonlight beams, candle flicker, iris wipe | Generated via Phaser 3 Graphics/Canvas in `client/src/game/world/` | Original / Project License |
| Sound effects (footsteps, bell, errand chime, vote stamp, unmasking sting, ambient drone) | Synthesized via Web Audio API in `client/src/game/audio/synth.ts` and `client/src/utils/sound.ts` | Original / Project License |
| Icons (`lucide-react`) | npm dependency | ISC |
| Game engine (`phaser@3.90.0`) | npm dependency | MIT |
| 3D engine (`three`, `@types/three`) | npm dependency | MIT |
| 3DS-style 3D models (`client/public/models/*.glb`, 21 files) | Procedurally generated locally via Blender 5.2.0 LTS using `scripts/generate_3ds_models.py` | Original / Project License |
| Existing menu/landing images (`client/public/assets/*`) | Pre-existing repository files (used for menu/landing decoration only, not in-world sprites) | Pre-existing |
