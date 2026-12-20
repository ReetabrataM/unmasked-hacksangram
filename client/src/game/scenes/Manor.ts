import Phaser from "phaser";
import {
  appearanceKey,
  BELL_POSITION,
  ERRAND_STATIONS,
  getRoomAt,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type Appearance,
  type MoveDirection,
  type WorldSnapshot,
} from "@unmasked/shared";
import { socket } from "../../socket";
import { useGameStore } from "../../store/gameStore";
import {
  ensureGuestTextures,
  guestTextureKey,
  type SpriteFrameName,
} from "../sprites/SpriteFactory";
import { SnapshotInterpolator } from "../net/interpolation";
import { MovementPredictor } from "../net/prediction";
import { LightingLayer } from "../world/lighting";
import { playFootstep, unlockAudio } from "../audio/synth";

type GuestNode = {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  appearanceKey: string;
  dir: MoveDirection;
  isLocal: boolean;
};

const SPRITE_SCALE = 1.65; // Crisp ~40x53px on screen against 32px tiles
const INPUT_SEND_INTERVAL_MS = 50; // 20 Hz max

export class ManorScene extends Phaser.Scene {
  private nodes = new Map<string, GuestNode>();
  private interpolator = new SnapshotInterpolator();
  private predictor = new MovementPredictor();
  private lighting: LightingLayer | null = null;
  private lightingTex: Phaser.Textures.CanvasTexture | null = null;
  private lightingImage: Phaser.GameObjects.Image | null = null;
  private stationHalos = new Map<string, Phaser.GameObjects.Arc>();
  private bellHalo: Phaser.GameObjects.Arc | null = null;
  private talkRing: Phaser.GameObjects.Arc | null = null;
  private talkHint: Phaser.GameObjects.Text | null = null;
  private dustMotes: Phaser.GameObjects.Arc[] = [];
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
  };
  private lastInputSend = 0;
  private lastRoomId = "";
  private lastBellShakeAt = 0;
  private cameraSnapped = false;
  private onSnapshotHandler: ((snap: WorldSnapshot) => void) | null = null;
  private animClock = 0;

  constructor() {
    super("manor");
  }

  create(): void {
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.add.image(0, 0, "manor_base").setOrigin(0, 0).setDepth(0);

    // Subtle pulsing halos for errands and Midnight Bell
    for (const st of ERRAND_STATIONS) {
      const halo = this.add
        .circle(st.x, st.y, 28, 0xd8b26a, 0.14)
        .setStrokeStyle(2, 0xf2d38a, 0.7)
        .setDepth(2);
      this.stationHalos.set(st.id, halo);
    }
    this.bellHalo = this.add
      .circle(BELL_POSITION.x, BELL_POSITION.y, 38, 0xff5966, 0.12)
      .setStrokeStyle(2, 0xffd37a, 0.85)
      .setDepth(2);

    // Pokemon/RPG-style proximity ring & floating "[E] TALK" cue for nearest guest
    this.talkRing = this.add
      .circle(0, 0, 26, 0x52f2e4, 0.08)
      .setStrokeStyle(2, 0x52f2e4, 0.85)
      .setVisible(false)
      .setDepth(3);
    this.talkHint = this.add
      .text(0, 0, "[E] TALK", {
        fontFamily: "'DM Mono', monospace",
        fontSize: "9px",
        color: "#0b0c12",
        backgroundColor: "#f2d38a",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setVisible(false)
      .setDepth(930);

    // Ambient floating dust motes
    for (let i = 0; i < 36; i++) {
      const mote = this.add
        .circle(
          Math.random() * WORLD_WIDTH,
          Math.random() * WORLD_HEIGHT,
          1.2 + Math.random() * 1.4,
          0xffe6b3,
          0.18 + Math.random() * 0.25,
        )
        .setDepth(900);
      this.dustMotes.push(mote);
    }

    // Candlelight lighting layer
    this.lighting = new LightingLayer(0.25);
    const texKey = "manor_lighting";
    if (this.textures.exists(texKey)) {
      this.textures.remove(texKey);
    }
    this.lightingTex = this.textures.addCanvas(
      texKey,
      this.lighting.getCanvas(),
    );
    this.lightingImage = this.add
      .image(0, 0, texKey)
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_WIDTH, WORLD_HEIGHT)
      .setDepth(950);

    // Keyboard inputs (guarded when typing in React inputs)
    const kb = this.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.wasd = {
        w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
      };
    }

    // Unlock audio on first pointer click inside canvas
    this.input.on("pointerdown", () => unlockAudio());

    // Subscribe to server snapshots
    this.onSnapshotHandler = (snap: WorldSnapshot) => {
      this.interpolator.push(snap);
      useGameStore.getState().setSnapshot(snap);
      const localId = useGameStore.getState().playerId;
      const mine = snap.players.find((p) => p.id === localId);
      if (mine) {
        this.predictor.reconcile(mine.x, mine.y, mine.dir, snap.ackSeq);
      }
    };
    socket.on("world:snapshot", this.onSnapshotHandler);

    // Seed from latest cached snapshot if re-mounting
    const existing = useGameStore.getState().latestSnapshot;
    if (existing) {
      this.onSnapshotHandler(existing);
    }

    this.events.once("shutdown", () => {
      if (this.onSnapshotHandler) {
        socket.off("world:snapshot", this.onSnapshotHandler);
      }
      this.nodes.clear();
      this.interpolator.clear();
    });
  }

  private ensureNode(
    id: string,
    name: string,
    appearance: Appearance,
    isLocal: boolean,
  ): GuestNode {
    const appKey = appearanceKey(appearance);
    ensureGuestTextures(this, appearance);

    let node = this.nodes.get(id);
    if (!node) {
      const sprite = this.add
        .sprite(
          19.5 * 32,
          23 * 32,
          guestTextureKey(appearance, "down", "idle0"),
        )
        .setScale(SPRITE_SCALE)
        .setOrigin(0.5, 0.85);
      if (!isLocal) {
        sprite.setInteractive({ useHandCursor: true });
        sprite.on("pointerdown", () => {
          const st = useGameStore.getState();
          const activeRoom = st.room;
          if (!activeRoom || (activeRoom.phase !== "roam" && activeRoom.phase !== "lobby")) return;
          if (activeRoom.phase === "roam") {
            st.setActiveDialogueTargetId(id);
          }
        });
      }
      const label = this.add
        .text(19.5 * 32, 23 * 32 - 48, name, {
          fontFamily: "'DM Mono', monospace",
          fontSize: "10px",
          color: isLocal ? "#fff5d6" : "#e8e6f0",
          backgroundColor: "rgba(10, 12, 20, 0.72)",
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5, 1)
        .setDepth(920);
      node = { sprite, label, appearanceKey: appKey, dir: "down", isLocal };
      this.nodes.set(id, node);
    } else if (node.appearanceKey !== appKey) {
      node.appearanceKey = appKey;
      node.sprite.setTexture(guestTextureKey(appearance, node.dir, "idle0"));
    } else if (node.label.text !== name) {
      node.label.setText(name);
    }
    return node;
  }

  private pickFrame(
    anim: string,
    clock: number,
  ): SpriteFrameName {
    if (anim === "ghost") return "ghost";
    if (anim === "errand") {
      return Math.floor(clock / 260) % 2 === 0 ? "errand0" : "errand1";
    }
    if (anim === "walk") {
      const idx = Math.floor(clock / 120) % 4;
      return `walk${idx}` as SpriteFrameName;
    }
    return Math.floor(clock / 550) % 2 === 0 ? "idle0" : "idle1";
  }

  update(time: number, delta: number): void {
    this.animClock += delta;
    const state = useGameStore.getState();
    const room = state.room;
    if (!room) return;

    const dt = Math.min(0.1, delta / 1000);
    const localId = state.playerId;
    const canMove =
      (room.phase === "lobby" || room.phase === "roam") && !state.inputPaused;

    // Trigger camera shake when Midnight Bell rings
    if (state.bellShakeAt > this.lastBellShakeAt) {
      this.lastBellShakeAt = state.bellShakeAt;
      if (!state.reducedEffects) {
        this.cameras.main.shake(320, 0.008);
      }
    }

    // Read keyboard + mobile joystick intent unless typing in an HTML input
    const activeTag = document.activeElement?.tagName;
    const typingInInput =
      activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT";

    let dx = 0;
    let dy = 0;
    if (canMove && !typingInInput) {
      if (this.cursors?.left.isDown || this.wasd?.a.isDown) dx -= 1;
      if (this.cursors?.right.isDown || this.wasd?.d.isDown) dx += 1;
      if (this.cursors?.up.isDown || this.wasd?.w.isDown) dy -= 1;
      if (this.cursors?.down.isDown || this.wasd?.s.isDown) dy += 1;

      if (Math.hypot(state.joystickVec.dx, state.joystickVec.dy) > 0.08) {
        dx = state.joystickVec.dx;
        dy = state.joystickVec.dy;
      }
    }

    // Client-side prediction & 20 Hz intent send for local guest
    if (this.predictor.initialized && canMove) {
      const mag = Math.hypot(dx, dy);
      if (mag > 0.01) {
        const res = this.predictor.predict(dx, dy, dt);
        if (res.moved) {
          const surface =
            this.predictor.roomId === "ballroom"
              ? "marble"
              : this.predictor.roomId === "foyer"
                ? "carpet"
                : this.predictor.roomId === "library" ||
                    this.predictor.roomId === "study" ||
                    this.predictor.roomId === "gallery"
                  ? "wood"
                  : "stone";
          playFootstep(surface);
        }
        if (time - this.lastInputSend >= INPUT_SEND_INTERVAL_MS) {
          this.lastInputSend = time;
          socket.emit("world:input", {
            code: room.code,
            seq: this.predictor.seq,
            dx: dx / Math.max(1, mag),
            dy: dy / Math.max(1, mag),
          });
        }
      } else if (time - this.lastInputSend >= 150) {
        this.lastInputSend = time;
        socket.emit("world:input", {
          code: room.code,
          seq: this.predictor.seq,
          dx: 0,
          dy: 0,
        });
      }
    }

    // Interpolate all remote players
    const sampled = this.interpolator.sample(Date.now());
    const validIds = new Set<string>();
    const lightSources: Array<{ x: number; y: number }> = [];

    for (const p of room.players) {
      validIds.add(p.id);
      const isLocal = p.id === localId;
      const node = this.ensureNode(p.id, p.name, p.appearance, isLocal);

      const remote = sampled.get(p.id);
      let x = remote?.x ?? 19.5 * 32;
      let y = remote?.y ?? 23 * 32;
      let dir: MoveDirection = remote?.dir ?? "down";
      let anim = remote?.anim ?? (p.eliminated ? "ghost" : "idle");

      if (isLocal && this.predictor.initialized) {
        x = this.predictor.x;
        y = this.predictor.y;
        dir = this.predictor.dir;
        if (p.eliminated) anim = "ghost";
        else if (Math.hypot(dx, dy) > 0.05 && canMove) anim = "walk";
      }

      node.dir = dir;
      node.sprite.setPosition(x, y);
      node.sprite.setDepth(Math.floor(y));
      node.sprite.setTexture(
        guestTextureKey(p.appearance, dir, this.pickFrame(anim, this.animClock)),
      );
      node.label.setPosition(x, y - 48);
      node.label.setVisible(!p.eliminated || isLocal);

      if (!p.eliminated) {
        lightSources.push({ x, y: y - 10 });
      }

      if (isLocal) {
        if (!this.cameraSnapped && this.predictor.initialized) {
          this.cameras.main.centerOn(x, y);
          this.cameraSnapped = true;
        } else {
          this.cameras.main.centerOn(
            Phaser.Math.Linear(this.cameras.main.midPoint.x, x, 0.16),
            Phaser.Math.Linear(this.cameras.main.midPoint.y, y, 0.16),
          );
        }

        const roomId = getRoomAt(x, y);
        if (roomId !== this.lastRoomId) {
          this.lastRoomId = roomId;
          state.setCurrentRoomId(roomId);
        }

        // Check nearby guest sprite (Pokemon-style talk), errand, or Midnight Bell
        if (room.phase === "roam" && !p.eliminated && p.role === "player") {
          type Candidate = { dist: number; x: number; y: number; prompt: NonNullable<typeof state.nearbyPrompt> };
          let best: Candidate | null = null;

          // Nearest active guest within 86 px
          for (const other of room.players) {
            if (other.id === localId || other.eliminated || other.role !== "player") continue;
            const op = sampled.get(other.id);
            if (!op) continue;
            const d = Math.hypot(op.x - x, op.y - y);
            if (d <= 86 && (!best || d < best.dist)) {
              best = {
                dist: d,
                x: op.x,
                y: op.y,
                prompt: { kind: "guest", guestId: other.id, guestName: other.name },
              };
            }
          }

          // Midnight Bell
          const bellDist = Math.hypot(BELL_POSITION.x - x, BELL_POSITION.y - y);
          if (bellDist <= BELL_POSITION.radius + 14 && (!best || bellDist < best.dist)) {
            const cd = Math.ceil(Math.max(0, room.bellCooldownUntil - Date.now()) / 1000);
            const canRing = !room.myBellUsed && cd <= 0;
            best = {
              dist: bellDist,
              x: BELL_POSITION.x,
              y: BELL_POSITION.y,
              prompt: {
                kind: "bell",
                canRing,
                reason: room.myBellUsed
                  ? "ALREADY USED"
                  : cd > 0
                    ? `COOLDOWN ${cd}s`
                    : undefined,
              },
            };
          }

          // Errand stations
          for (const st of ERRAND_STATIONS) {
            if (room.myCompletedErrands.includes(st.id)) continue;
            const d = Math.hypot(st.x - x, st.y - y);
            if (d <= st.radius + 16 && (!best || d < best.dist)) {
              best = {
                dist: d,
                x: st.x,
                y: st.y,
                prompt: { kind: "errand", station: st },
              };
            }
          }

          state.setNearbyPrompt(best ? best.prompt : null);

          if (best && best.prompt.kind === "guest") {
            const bobY = Math.sin(time * 0.008) * 3;
            this.talkRing?.setVisible(true).setPosition(best.x, best.y - 4);
            this.talkHint?.setVisible(true).setPosition(best.x, best.y - 68 + bobY);
          } else {
            this.talkRing?.setVisible(false);
            this.talkHint?.setVisible(false);
          }
        } else {
          state.setNearbyPrompt(null);
          this.talkRing?.setVisible(false);
          this.talkHint?.setVisible(false);
        }
      }
    }

    // Remove sprites for guests who left
    for (const [id, node] of Array.from(this.nodes.entries())) {
      if (!validIds.has(id)) {
        node.sprite.destroy();
        node.label.destroy();
        this.nodes.delete(id);
      }
    }

    // Animate station halos & bell halo
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.005);
    for (const st of ERRAND_STATIONS) {
      const halo = this.stationHalos.get(st.id);
      if (!halo) continue;
      const done = room.myCompletedErrands.includes(st.id);
      halo.setVisible(room.phase === "roam");
      if (done) {
        halo.setFillStyle(0x51d5a4, 0.14);
        halo.setStrokeStyle(2, 0x51d5a4, 0.65);
      } else {
        halo.setFillStyle(0xd8b26a, 0.08 + pulse * 0.14);
        halo.setStrokeStyle(2, 0xf2d38a, 0.45 + pulse * 0.45);
      }
    }
    if (this.bellHalo) {
      this.bellHalo.setVisible(room.phase === "roam");
      this.bellHalo.setStrokeStyle(2.5, 0xffd37a, 0.5 + pulse * 0.45);
      this.bellHalo.setScale(0.95 + pulse * 0.1);
    }

    // Drift dust motes
    const showParticles = !state.reducedEffects;
    for (let i = 0; i < this.dustMotes.length; i++) {
      const m = this.dustMotes[i];
      m.setVisible(showParticles);
      if (!showParticles) continue;
      m.x += Math.sin(time * 0.0005 + i) * 0.12;
      m.y -= 0.08;
      if (m.y < 16) m.y = WORLD_HEIGHT - 16;
    }

    // Update candlelight overlay
    if (this.lighting && this.lightingTex && this.lightingImage) {
      this.lighting.render(lightSources, time, state.reducedEffects);
      this.lightingTex.refresh();
    }
  }
}
