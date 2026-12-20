import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  appearanceKey,
  BELL_POSITION,
  CANDLES,
  ERRAND_STATIONS,
  getPalette,
  getRoomAt,
  MANOR_ROOMS,
  PROPS,
  WALLS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type Appearance,
  type MoveDirection,
  type WorldSnapshot,
} from "@unmasked/shared";
import { socket } from "../socket";
import { useGameStore } from "../store/gameStore";
import { SnapshotInterpolator } from "../game/net/interpolation";
import { MovementPredictor } from "../game/net/prediction";
import { playFootstep, unlockAudio } from "../game/audio/synth";

const SCALE = 1 / 32; // 1 tile (32px) = 1.0 Three.js world unit (40 x 28 units!)
const WALL_H = 1.75;
const INPUT_SEND_INTERVAL_MS = 50;

const FLOOR_COLORS: Record<string, { a: string; b: string }> = {
  marble: { a: "#322e42", b: "#433d57" },
  wood: { a: "#473126", b: "#3c281f" },
  stone: { a: "#303440", b: "#383d4a" },
  conservatory: { a: "#233d36", b: "#2c4c43" },
  carpet: { a: "#562332", b: "#622839" },
};

function makeCheckerTexture(hexA: string, hexB: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = hexA;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillRect(32, 32, 32, 32);
  ctx.fillStyle = hexB;
  ctx.fillRect(32, 0, 32, 32);
  ctx.fillRect(0, 32, 32, 32);
  ctx.strokeStyle = "rgba(255,244,218,0.06)";
  ctx.strokeRect(0, 0, 32, 32);
  ctx.strokeRect(32, 32, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

function makeLabelSprite(text: string, isLocal: boolean): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext("2d")!;
  ctx.font = "700 24px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = Math.min(244, Math.max(90, ctx.measureText(text).width + 28));
  ctx.fillStyle = isLocal ? "rgba(38, 28, 18, 0.88)" : "rgba(12, 14, 24, 0.82)";
  ctx.strokeStyle = isLocal ? "#f2d38a" : "rgba(255,255,255,0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect((256 - w) / 2, 10, w, 36, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isLocal ? "#fff3d1" : "#f0eef8";
  ctx.fillText(text, 128, 28);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.5, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function dirToYaw(dir: MoveDirection): number {
  switch (dir) {
    case "down": return 0;
    case "right": return Math.PI / 2;
    case "up": return Math.PI;
    case "left": return -Math.PI / 2;
  }
}

type Guest3DNode = {
  root: THREE.Group;
  modelGroup: THREE.Group;
  label: THREE.Sprite;
  labelText: string;
  appearanceKey: string;
  yaw: number;
};

/**
 * Nintendo 3DS-style 3D Blackwood Manor rendered with Three.js + Blender GLB assets.
 * Uses the exact same authoritative server snapshots, shared collision predictor,
 * sightings, errands, Midnight Bell, and Pokemon-style dialogue triggers as 2D mode.
 */
export default function Manor3D({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 560);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    // Scene & cozy 3DS twilight atmosphere
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#131120");
    scene.fog = new THREE.FogExp2("#131120", 0.017);

    // Tilted Nintendo 3DS diorama camera
    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(0.5, (container.clientWidth || 800) / Math.max(1, container.clientHeight || 560)),
      0.5,
      120,
    );
    camera.position.set(19.5, 13.5, 29.5);

    // Lighting: warm masquerade chandelier fill + cool moonlit hemisphere
    const hemi = new THREE.HemisphereLight("#b8c8ff", "#38242e", 1.15);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight("#ffe4be", 1.35);
    sun.position.set(22, 26, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 70;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    scene.add(sun);

    // Candlelight point lights in key rooms
    const candleLights: THREE.PointLight[] = [];
    for (const c of CANDLES.slice(0, 8)) {
      const pl = new THREE.PointLight("#ffbe6b", 2.1, 10.5, 1.5);
      pl.position.set(c.x * SCALE, 1.9, c.y * SCALE);
      scene.add(pl);
      candleLights.push(pl);
    }

    // Build floors
    const floorGroup = new THREE.Group();
    scene.add(floorGroup);
    for (const room of MANOR_ROOMS) {
      const palette = FLOOR_COLORS[room.floor] ?? FLOOR_COLORS.stone;
      const tex = makeCheckerTexture(palette.a, palette.b);
      const rw = room.bounds.w * SCALE + 1;
      const rh = room.bounds.h * SCALE + 1;
      tex.repeat.set(Math.max(1, Math.round(rw / 2)), Math.max(1, Math.round(rh / 2)));
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.08 });
      const geo = new THREE.PlaneGeometry(rw, rh);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((room.bounds.x + room.bounds.w / 2) * SCALE, 0, (room.bounds.y + room.bounds.h / 2) * SCALE);
      mesh.receiveShadow = true;
      floorGroup.add(mesh);
    }

    // Ballroom crimson-gold central carpet ring
    const carpetMat = new THREE.MeshStandardMaterial({ color: "#701d31", roughness: 0.85 });
    const carpet = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 0.03, 32), carpetMat);
    carpet.position.set(BELL_POSITION.x * SCALE, 0.02, BELL_POSITION.y * SCALE);
    carpet.scale.set(1.05, 1, 0.82);
    carpet.receiveShadow = true;
    scene.add(carpet);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.15, 0.08, 8, 40),
      new THREE.MeshStandardMaterial({ color: "#d8b26a", roughness: 0.35, metalness: 0.7 }),
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.scale.set(1.05, 0.82, 1);
    trimRing.position.set(BELL_POSITION.x * SCALE, 0.04, BELL_POSITION.y * SCALE);
    scene.add(trimRing);

    // Walls with wainscoting trim (short height on south edge for clear 3DS diorama visibility!)
    const wallMat = new THREE.MeshStandardMaterial({ color: "#2b202b", roughness: 0.78 });
    const capMat = new THREE.MeshStandardMaterial({ color: "#5e4033", roughness: 0.55, metalness: 0.15 });
    for (const w of WALLS) {
      const ww = w.w * SCALE;
      const wd = w.h * SCALE;
      const isSouthPerimeter = w.y >= WORLD_HEIGHT - 36;
      const h = isSouthPerimeter ? 0.55 : WALL_H;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), wallMat);
      wall.position.set((w.x + w.w / 2) * SCALE, h / 2, (w.y + w.h / 2) * SCALE);
      wall.castShadow = !isSouthPerimeter;
      wall.receiveShadow = true;
      scene.add(wall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.04, 0.12, wd + 0.04), capMat);
      cap.position.set((w.x + w.w / 2) * SCALE, h + 0.06, (w.y + w.h / 2) * SCALE);
      scene.add(cap);
    }

    // Errand station glowing halos
    const stationRings = new Map<string, THREE.Mesh>();
    for (const st of ERRAND_STATIONS) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.88, 28),
        new THREE.MeshBasicMaterial({
          color: "#f2d38a",
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(st.x * SCALE, 0.06, st.y * SCALE);
      scene.add(ring);
      stationRings.set(st.id, ring);
    }

    // Bell halo & proximity talk ring
    const bellRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.4, 32),
      new THREE.MeshBasicMaterial({
        color: "#ffd37a",
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
    );
    bellRing.rotation.x = -Math.PI / 2;
    bellRing.position.set(BELL_POSITION.x * SCALE, 0.07, BELL_POSITION.y * SCALE);
    scene.add(bellRing);

    const talkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color: "#52f2e4",
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      }),
    );
    talkRing.rotation.x = -Math.PI / 2;
    talkRing.position.y = 0.08;
    talkRing.visible = false;
    scene.add(talkRing);

    // Dust motes
    const moteGeo = new THREE.BufferGeometry();
    const moteCount = 90;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = Math.random() * WORLD_WIDTH * SCALE;
      motePositions[i * 3 + 1] = 0.5 + Math.random() * 2.8;
      motePositions[i * 3 + 2] = Math.random() * WORLD_HEIGHT * SCALE;
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    const dust = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({ color: "#ffe7b0", size: 0.12, transparent: true, opacity: 0.55 }),
    );
    scene.add(dust);

    // Load Blender-exported GLB assets
    const loader = new GLTFLoader();
    const modelCache = new Map<string, THREE.Group>();
    const loadGLB = (name: string): Promise<THREE.Group | null> => {
      const cached = modelCache.get(name);
      if (cached) return Promise.resolve(cached);
      return new Promise((resolve) => {
        loader.load(
          `/models/${name}`,
          (gltf) => {
            modelCache.set(name, gltf.scene);
            resolve(gltf.scene);
          },
          undefined,
          () => resolve(null),
        );
      });
    };

    let assetsReady = false;
    const guestModels = ["guest_coat.glb", "guest_gown.glb"];
    const maskModels = [
      "mask_domino.glb",
      "mask_fox.glb",
      "mask_owl.glb",
      "mask_moth.glb",
      "mask_crescent.glb",
      "mask_harlequin.glb",
      "mask_beak.glb",
      "mask_stag.glb",
    ];
    const accModels = ["acc_tophat.glb", "acc_feather.glb", "acc_rose.glb"];
    const propModels = [
      "prop_bell.glb",
      "prop_bookshelf.glb",
      "prop_candelabra.glb",
      "prop_barrel.glb",
      "prop_plant.glb",
      "prop_sofa.glb",
      "prop_desk.glb",
      "prop_clock.glb",
    ];

    void Promise.all([...guestModels, ...maskModels, ...accModels, ...propModels].map(loadGLB)).then(
      () => {
        if (disposed) return;
        assetsReady = true;

        // Place Midnight Bell Blender model
        const bellBase = modelCache.get("prop_bell.glb");
        if (bellBase) {
          const bell = bellBase.clone(true);
          bell.position.set(BELL_POSITION.x * SCALE, 0, BELL_POSITION.y * SCALE);
          bell.scale.setScalar(1.05);
          bell.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          scene.add(bell);
        }

        // Place Blender manor props matching shared PROPS positions
        for (const p of PROPS) {
          const cx = (p.x + p.w / 2) * SCALE;
          const cz = (p.y + p.h / 2) * SCALE;
          let key = "";
          let sc = 1.0;
          if (p.kind === "bookshelf") { key = "prop_bookshelf.glb"; sc = (p.w * SCALE) / 2.2; }
          else if (p.kind === "plant") { key = "prop_plant.glb"; sc = 1.1; }
          else if (p.kind === "barrel") { key = "prop_barrel.glb"; sc = 1.05; }
          else if (p.kind === "sofa") { key = "prop_sofa.glb"; sc = 1.25; }
          else if (p.kind === "desk" || p.kind === "table_long") { key = "prop_desk.glb"; sc = 1.2; }
          else if (p.kind === "clock_case") { key = "prop_clock.glb"; sc = 1.35; }

          if (key && modelCache.get(key)) {
            const inst = modelCache.get(key)!.clone(true);
            inst.position.set(cx, 0, cz);
            inst.scale.setScalar(Math.max(0.75, Math.min(1.6, sc)));
            if (p.kind === "clock_case") inst.rotation.y = Math.PI / 2;
            inst.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                o.castShadow = true;
                o.receiveShadow = true;
              }
            });
            scene.add(inst);
          } else if (p.kind === "pillar") {
            const pillar = new THREE.Mesh(
              new THREE.BoxGeometry(p.w * SCALE, 2.2, p.h * SCALE),
              new THREE.MeshStandardMaterial({ color: "#5e5670", roughness: 0.5 }),
            );
            pillar.position.set(cx, 1.1, cz);
            pillar.castShadow = true;
            scene.add(pillar);
          }
        }

        // Add glowing candelabras near key errand / ballroom corners
        const candBase = modelCache.get("prop_candelabra.glb");
        if (candBase) {
          for (const st of ERRAND_STATIONS) {
            if (st.kind === "candelabras" || st.kind === "portraits") {
              const cInst = candBase.clone(true);
              cInst.position.set(st.x * SCALE + 0.9, 0, st.y * SCALE - 0.5);
              cInst.scale.setScalar(0.95);
              scene.add(cInst);
            }
          }
          for (const pos of [
            [14, 12],
            [25, 12],
            [14, 16],
            [25, 16],
          ]) {
            const cInst = candBase.clone(true);
            cInst.position.set(pos[0], 0, pos[1]);
            cInst.scale.setScalar(0.9);
            scene.add(cInst);
          }
        }
      },
    );

    // Helper: assemble & palette-tint a 3DS guest from Blender GLB parts
    const buildGuestModel = (appearance: Appearance, eliminated: boolean): THREE.Group => {
      const group = new THREE.Group();
      const pal = getPalette(appearance.paletteId);
      const bodyKey = appearance.silhouette === "gown" ? "guest_gown.glb" : "guest_coat.glb";
      const bodyTemplate = modelCache.get(bodyKey);

      const applyTint = (obj: THREE.Object3D) => {
        obj.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.castShadow = true;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          const cloned = mats.map((m) => {
            const nm = m.clone();
            if (nm instanceof THREE.MeshStandardMaterial) {
              if (nm.name.startsWith("CoatMat")) nm.color.set(pal.coat);
              else if (nm.name.startsWith("TrimMat")) nm.color.set(pal.trim);
              else if (nm.name.startsWith("MaskMat")) nm.color.set(pal.mask);
              else if (nm.name.startsWith("AccentMat")) nm.color.set(pal.accent);
              if (eliminated) {
                nm.transparent = true;
                nm.opacity = 0.42;
              }
            }
            return nm;
          });
          child.material = cloned.length === 1 ? cloned[0] : cloned;
        });
      };

      if (bodyTemplate) {
        const body = bodyTemplate.clone(true);
        applyTint(body);
        group.add(body);
      } else {
        // Temporary simple stand-in while GLBs stream in
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.36, 1.0, 10),
          new THREE.MeshStandardMaterial({ color: pal.coat }),
        );
        cyl.position.y = 0.5;
        group.add(cyl);
      }

      const maskTemplate = modelCache.get(`mask_${appearance.mask}.glb`);
      if (maskTemplate) {
        const mask = maskTemplate.clone(true);
        applyTint(mask);
        group.add(mask);
      }

      if (appearance.accessory !== "none") {
        const accTemplate = modelCache.get(`acc_${appearance.accessory}.glb`);
        if (accTemplate) {
          const acc = accTemplate.clone(true);
          applyTint(acc);
          group.add(acc);
        }
      }

      group.scale.setScalar(1.18);
      return group;
    };

    // Networking & movement state
    const interpolator = new SnapshotInterpolator();
    const predictor = new MovementPredictor();
    const guestNodes = new Map<string, Guest3DNode>();
    const keys = new Set<string>();
    let lastInputSend = 0;
    let lastRoomId = "";
    let cameraSnapped = false;

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => keys.clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    // Click any 3D guest sprite to open Pokemon-style dialogue!
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      unlockAudio();
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const st = useGameStore.getState();
      if (st.room?.phase !== "roam") return;

      for (const [id, node] of guestNodes.entries()) {
        if (id === st.playerId) continue;
        const hits = raycaster.intersectObject(node.root, true);
        if (hits.length > 0) {
          st.setActiveDialogueTargetId(id);
          return;
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    const handleSnap = (snap: WorldSnapshot) => {
      interpolator.push(snap);
      useGameStore.getState().setSnapshot(snap);
      const localId = useGameStore.getState().playerId;
      const mine = snap.players.find((p) => p.id === localId);
      if (mine) predictor.reconcile(mine.x, mine.y, mine.dir, snap.ackSeq);
    };
    socket.on("world:snapshot", handleSnap);

    const existing = useGameStore.getState().latestSnapshot;
    if (existing) handleSnap(existing);

    // Resize observer so split-screen resizing stays razor sharp
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 560);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Animation loop
    let prevTime = performance.now();
    const targetCamPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.1, (now - prevTime) / 1000);
      prevTime = now;

      const state = useGameStore.getState();
      const room = state.room;
      if (!room) {
        renderer.render(scene, camera);
        return;
      }

      const canMove =
        (room.phase === "lobby" || room.phase === "roam") && !state.inputPaused;
      const activeTag = document.activeElement?.tagName;
      const typingInInput =
        activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT";

      let dx = 0;
      let dy = 0;
      if (canMove && !typingInInput) {
        if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
        if (keys.has("arrowright") || keys.has("d")) dx += 1;
        if (keys.has("arrowup") || keys.has("w")) dy -= 1;
        if (keys.has("arrowdown") || keys.has("s")) dy += 1;
        if (Math.hypot(state.joystickVec.dx, state.joystickVec.dy) > 0.08) {
          dx = state.joystickVec.dx;
          dy = state.joystickVec.dy;
        }
      }

      if (predictor.initialized && canMove) {
        const mag = Math.hypot(dx, dy);
        if (mag > 0.01) {
          const res = predictor.predict(dx, dy, dt);
          if (res.moved) {
            const surface =
              predictor.roomId === "ballroom"
                ? "marble"
                : predictor.roomId === "foyer"
                  ? "carpet"
                  : predictor.roomId === "library" ||
                      predictor.roomId === "study" ||
                      predictor.roomId === "gallery"
                    ? "wood"
                    : "stone";
            playFootstep(surface);
          }
          if (now - lastInputSend >= INPUT_SEND_INTERVAL_MS) {
            lastInputSend = now;
            socket.emit("world:input", {
              code: room.code,
              seq: predictor.seq,
              dx: dx / Math.max(1, mag),
              dy: dy / Math.max(1, mag),
            });
          }
        } else if (now - lastInputSend >= 150) {
          lastInputSend = now;
          socket.emit("world:input", {
            code: room.code,
            seq: predictor.seq,
            dx: 0,
            dy: 0,
          });
        }
      }

      // Update guests
      const sampled = interpolator.sample(Date.now());
      const validIds = new Set<string>();
      const localId = state.playerId;

      for (const p of room.players) {
        validIds.add(p.id);
        const isLocal = p.id === localId;
        const desiredKey = `${appearanceKey(p.appearance)}:${p.eliminated ? "g" : "a"}:${assetsReady ? "1" : "0"}`;
        let node = guestNodes.get(p.id);

        if (!node) {
          const root = new THREE.Group();
          const modelGroup = buildGuestModel(p.appearance, p.eliminated);
          root.add(modelGroup);
          const label = makeLabelSprite(p.name, isLocal);
          label.position.set(0, 2.38, 0);
          root.add(label);
          scene.add(root);
          node = { root, modelGroup, label, labelText: p.name, appearanceKey: desiredKey, yaw: 0 };
          guestNodes.set(p.id, node);
        } else if (node.appearanceKey !== desiredKey) {
          node.root.remove(node.modelGroup);
          node.modelGroup = buildGuestModel(p.appearance, p.eliminated);
          node.root.add(node.modelGroup);
          node.appearanceKey = desiredKey;
        }

        const remote = sampled.get(p.id);
        let px = remote?.x ?? 19.5 * 32;
        let py = remote?.y ?? 23 * 32;
        let pdir: MoveDirection = remote?.dir ?? "down";
        let anim = remote?.anim ?? (p.eliminated ? "ghost" : "idle");

        if (isLocal && predictor.initialized) {
          px = predictor.x;
          py = predictor.y;
          pdir = predictor.dir;
          if (p.eliminated) anim = "ghost";
          else if (Math.hypot(dx, dy) > 0.05 && canMove) anim = "walk";
        }

        const wx = px * SCALE;
        const wz = py * SCALE;
        node.root.position.set(wx, 0, wz);

        // Smooth 3DS rotation facing
        const targetYaw = dirToYaw(pdir);
        let diff = targetYaw - node.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        node.yaw += diff * 0.22;
        node.modelGroup.rotation.y = node.yaw;

        // Playful Nintendo 3DS bob / waddle animations
        if (anim === "walk") {
          node.modelGroup.position.y = Math.abs(Math.sin(now * 0.012)) * 0.14;
          node.modelGroup.rotation.z = Math.sin(now * 0.012) * 0.07;
        } else if (anim === "errand") {
          node.modelGroup.position.y = Math.abs(Math.sin(now * 0.008)) * 0.06;
          node.modelGroup.rotation.x = 0.12 + Math.sin(now * 0.01) * 0.08;
        } else {
          node.modelGroup.position.y = Math.sin(now * 0.003) * 0.03;
          node.modelGroup.rotation.z = 0;
          node.modelGroup.rotation.x = 0;
        }

        if (isLocal) {
          // Follow camera smoothly from tilted 3DS diorama angle
          let shakeX = 0;
          let shakeZ = 0;
          if (state.bellShakeAt > 0 && Date.now() - state.bellShakeAt < 500) {
            shakeX = (Math.random() - 0.5) * 0.35;
            shakeZ = (Math.random() - 0.5) * 0.35;
          }
          const camOffsetY = room.phase === "lobby" ? 7.2 : 10.5;
          const camOffsetZ = room.phase === "lobby" ? 8.6 : 11.8;
          targetCamPos.set(wx + shakeX, camOffsetY, wz + camOffsetZ + shakeZ);
          if (!cameraSnapped && predictor.initialized) {
            camera.position.copy(targetCamPos);
            cameraSnapped = true;
          } else {
            camera.position.lerp(targetCamPos, 0.1);
          }
          lookTarget.set(wx, 0.65, wz - 0.5);
          camera.lookAt(lookTarget);

          const roomId = getRoomAt(px, py);
          if (roomId !== lastRoomId) {
            lastRoomId = roomId;
            state.setCurrentRoomId(roomId);
          }

          // Proximity detection for Guest Talk / Bell / Errands
          if (room.phase === "roam" && !p.eliminated && p.role === "player") {
            type Candidate = { dist: number; wx: number; wz: number; prompt: NonNullable<typeof state.nearbyPrompt> };
            let best: Candidate | null = null;

            for (const other of room.players) {
              if (other.id === localId || other.eliminated || other.role !== "player") continue;
              const op = sampled.get(other.id);
              if (!op) continue;
              const d = Math.hypot(op.x - px, op.y - py);
              if (d <= 86 && (!best || d < best.dist)) {
                best = {
                  dist: d,
                  wx: op.x * SCALE,
                  wz: op.y * SCALE,
                  prompt: { kind: "guest", guestId: other.id, guestName: other.name },
                };
              }
            }

            const bellDist = Math.hypot(BELL_POSITION.x - px, BELL_POSITION.y - py);
            if (bellDist <= BELL_POSITION.radius + 14 && (!best || bellDist < best.dist)) {
              const cd = Math.ceil(Math.max(0, room.bellCooldownUntil - Date.now()) / 1000);
              const canRing = !room.myBellUsed && cd <= 0;
              best = {
                dist: bellDist,
                wx: BELL_POSITION.x * SCALE,
                wz: BELL_POSITION.y * SCALE,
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

            for (const st of ERRAND_STATIONS) {
              if (room.myCompletedErrands.includes(st.id)) continue;
              const d = Math.hypot(st.x - px, st.y - py);
              if (d <= st.radius + 16 && (!best || d < best.dist)) {
                best = {
                  dist: d,
                  wx: st.x * SCALE,
                  wz: st.y * SCALE,
                  prompt: { kind: "errand", station: st },
                };
              }
            }

            state.setNearbyPrompt(best ? best.prompt : null);
            if (best && best.prompt.kind === "guest") {
              talkRing.visible = true;
              talkRing.position.set(best.wx, 0.09, best.wz);
              const s = 1 + Math.sin(now * 0.008) * 0.08;
              talkRing.scale.setScalar(s);
            } else {
              talkRing.visible = false;
            }
          } else {
            state.setNearbyPrompt(null);
            talkRing.visible = false;
          }
        }
      }

      // Prune left players
      for (const [id, node] of Array.from(guestNodes.entries())) {
        if (!validIds.has(id)) {
          scene.remove(node.root);
          guestNodes.delete(id);
        }
      }

      // Animate station rings, bell ring, candles & dust
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.005);
      for (const st of ERRAND_STATIONS) {
        const ring = stationRings.get(st.id);
        if (!ring) continue;
        ring.visible = room.phase === "roam";
        const mat = ring.material as THREE.MeshBasicMaterial;
        const done = room.myCompletedErrands.includes(st.id);
        mat.color.set(done ? "#51d5a4" : "#f2d38a");
        mat.opacity = done ? 0.55 : 0.45 + pulse * 0.45;
      }
      bellRing.visible = room.phase === "roam";
      bellRing.scale.setScalar(0.95 + pulse * 0.12);

      dust.visible = !state.reducedEffects;
      if (dust.visible) {
        dust.rotation.y = now * 0.00003;
      }
      for (let i = 0; i < candleLights.length; i++) {
        candleLights[i].intensity = state.reducedEffects
          ? 1.9
          : 1.9 + Math.sin(now * 0.007 + i * 1.4) * 0.3;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      socket.off("world:snapshot", handleSnap);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`three-wrap ${className}`}
      aria-label="Blackwood Manor 3D Nintendo 3DS-style masquerade world"
    />
  );
}
