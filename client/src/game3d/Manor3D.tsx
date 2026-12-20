import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  appearanceKey,
  BELL_POSITION,
  CANDLES,
  ERRAND_STATIONS,
  getRoomAt,
  MANOR_ROOMS,
  PROPS,
  WALLS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type MoveDirection,
  type WorldSnapshot,
} from "@unmasked/shared";
import { socket } from "../socket";
import { useGameStore } from "../store/gameStore";
import { SnapshotInterpolator } from "../game/net/interpolation";
import { MovementPredictor } from "../game/net/prediction";
import { playFootstep, unlockAudio } from "../game/audio/synth";
import { createManorPBRBundle, type PBRTextureSet } from "./textures";
import { buildManorEnvironment } from "./environment";
import {
  buildArticulatedGuestRig,
  updateRigBiomechanics,
  type ArticulatedGuestRig,
  type CharacterAnimState,
} from "./characterRig";

const SCALE = 1 / 32; // 1 tile (32px) = 1.0 Three.js world unit (40 x 28 units!)
const WALL_H = 1.85;
const INPUT_SEND_INTERVAL_MS = 50;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFloorMaterial(
  src: PBRTextureSet,
  repeatX: number,
  repeatY: number,
  bumpScale: number,
  metalness: number,
): THREE.MeshStandardMaterial {
  const map = src.map.clone();
  const bump = src.bumpMap.clone();
  const rough = src.roughnessMap.clone();
  for (const t of [map, bump, rough]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({
    map,
    bumpMap: bump,
    bumpScale,
    roughnessMap: rough,
    roughness: 0.92,
    metalness,
  });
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
  tex.colorSpace = THREE.SRGBColorSpace;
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
  rig: ArticulatedGuestRig;
  label: THREE.Sprite;
  labelText: string;
  appearanceKey: string;
  yaw: number;
  prevX: number;
  prevZ: number;
  hasPrev: boolean;
  seed: number;
};

/**
 * Polished Nintendo 3DS-style 3D Blackwood Manor rendered with Three.js + Blender GLBs.
 * Features procedural PBR maps (color + bump + roughness), PMREM environment lighting,
 * planar-reflecting moonlit pond, volumetric moonlight god rays, wall-floor AO strips,
 * varied instanced flora/props, contact shadows, soft bokeh particles, and ACES bloom.
 */
export default function Manor3D({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    const initW = container.clientWidth || 800;
    const initH = Math.max(1, container.clientHeight || 560);

    // Renderer with ACES filmic tone mapping & tuned Retina DPR cap for 60 FPS
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    const maxDpr = Math.min(window.devicePixelRatio || 1, 1.35);
    renderer.setPixelRatio(maxDpr);
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    container.appendChild(renderer.domElement);

    // Scene & layered midnight-indigo atmospheric haze
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f1220");
    scene.fog = new THREE.FogExp2("#121629", 0.0155);

    // Tilted Nintendo 3DS diorama camera (wheel zoom + [C] wide/close-up inspection toggle)
    const camera = new THREE.PerspectiveCamera(39, Math.max(0.5, initW / initH), 0.5, 130);
    camera.position.set(19.5, 13.5, 29.5);

    // Half-resolution post-processing bloom cuts fillrate 4x with identical velvet glow
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(initW / 2)), Math.max(1, Math.floor(initH / 2))),
      0.26,
      0.5,
      0.74,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // Procedural PBR texture bundle & exterior/AO/water/god-ray environment
    const pbr = createManorPBRBundle();
    const envCtrl = buildManorEnvironment(scene, renderer, pbr);

    // Balanced moonlight hemisphere + tight camera-following warm key shadow light (1024x1024 = 4x faster!)
    const hemi = new THREE.HemisphereLight("#9fb8ff", "#341e27", 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#ffe0b2", 1.58);
    const manorCenterX = WORLD_WIDTH * SCALE * 0.5;
    const manorCenterZ = WORLD_HEIGHT * SCALE * 0.5;
    keyLight.position.set(manorCenterX + 8, 26, manorCenterZ + 10);
    keyLight.target.position.set(manorCenterX, 0, manorCenterZ);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 62;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.00045;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);
    scene.add(keyLight.target);

    // Subtle cool moonlight rim directional light from the north reflecting pond
    const rimLight = new THREE.DirectionalLight("#7aa8ff", 0.56);
    rimLight.position.set(manorCenterX, 14, -22);
    rimLight.target.position.set(manorCenterX, 0, manorCenterZ);
    scene.add(rimLight);
    scene.add(rimLight.target);

    // 3 dynamic closest candlelight PointLights (3.3x fewer fragment shader loops than 10 static lights!)
    const candleLights: THREE.PointLight[] = [];
    const flameSprites: Array<{ sprite: THREE.Sprite; phase: number; baseY: number }> = [];
    const allCandlePositions = CANDLES.map((c) => ({ x: c.x * SCALE, z: c.y * SCALE }));
    for (let i = 0; i < 3; i++) {
      const c = allCandlePositions[i] ?? { x: manorCenterX, z: manorCenterZ };
      const pl = new THREE.PointLight("#ffb65c", 2.9, 13.5, 1.45);
      pl.position.set(c.x, 1.9, c.z);
      scene.add(pl);
      candleLights.push(pl);
    }

    // Build PBR floors per room (marble, planked wood, stone, mossy conservatory, damask carpet)
    const floorGroup = new THREE.Group();
    scene.add(floorGroup);
    for (const room of MANOR_ROOMS) {
      const rw = room.bounds.w * SCALE + 1;
      const rh = room.bounds.h * SCALE + 1;
      const repX = Math.max(1, rw / 3.2);
      const repY = Math.max(1, rh / 3.2);
      const mat =
        room.floor === "marble"
          ? makeFloorMaterial(pbr.marble, repX, repY, 0.06, 0.16)
          : room.floor === "wood"
            ? makeFloorMaterial(pbr.wood, repX, repY, 0.09, 0.06)
            : room.floor === "conservatory"
              ? makeFloorMaterial(pbr.conservatory, repX, repY, 0.11, 0.08)
              : room.floor === "carpet"
                ? makeFloorMaterial(pbr.carpet, repX, repY, 0.07, 0.02)
                : makeFloorMaterial(pbr.stone, repX, repY, 0.12, 0.05);

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(
        (room.bounds.x + room.bounds.w / 2) * SCALE,
        0,
        (room.bounds.y + room.bounds.h / 2) * SCALE,
      );
      mesh.receiveShadow = true;
      floorGroup.add(mesh);
    }

    // Ballroom damask crimson-gold central carpet ring with raised brass trim
    const carpetMat = makeFloorMaterial(pbr.carpet, 3, 3, 0.08, 0.04);
    carpetMat.color.set("#be4962");
    const carpet = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.35, 0.04, 40), carpetMat);
    carpet.position.set(BELL_POSITION.x * SCALE, 0.02, BELL_POSITION.y * SCALE);
    carpet.scale.set(1.05, 1, 0.82);
    carpet.receiveShadow = true;
    scene.add(carpet);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.09, 10, 48),
      new THREE.MeshStandardMaterial({ color: "#e0b96e", roughness: 0.28, metalness: 0.82 }),
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.scale.set(1.05, 0.82, 1);
    trimRing.position.set(BELL_POSITION.x * SCALE, 0.048, BELL_POSITION.y * SCALE);
    scene.add(trimRing);

    // Textured Victorian walls — cached by repeat count to eliminate 72 duplicate GPU textures!
    const capMat = new THREE.MeshStandardMaterial({
      color: "#5b3e31",
      bumpMap: pbr.wood.bumpMap,
      bumpScale: 0.06,
      roughness: 0.52,
      metalness: 0.14,
    });
    const wallMatCache = new Map<number, THREE.MeshStandardMaterial>();
    const getWallMat = (repU: number): THREE.MeshStandardMaterial => {
      const existing = wallMatCache.get(repU);
      if (existing) return existing;
      const wm = new THREE.MeshStandardMaterial({
        map: pbr.wall.map.clone(),
        bumpMap: pbr.wall.bumpMap.clone(),
        bumpScale: 0.08,
        roughnessMap: pbr.wall.roughnessMap.clone(),
        roughness: 0.9,
        metalness: 0.06,
      });
      for (const t of [wm.map!, wm.bumpMap!, wm.roughnessMap!]) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        t.repeat.set(repU, 1);
        t.needsUpdate = true;
      }
      wallMatCache.set(repU, wm);
      return wm;
    };
    for (const w of WALLS) {
      const ww = w.w * SCALE;
      const wd = w.h * SCALE;
      const isSouthPerimeter = w.y >= WORLD_HEIGHT - 36;
      const h = isSouthPerimeter ? 0.58 : WALL_H;
      const span = Math.max(ww, wd);
      const repU = Math.max(1, Math.round(span / 3.2));

      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), getWallMat(repU));
      wall.position.set((w.x + w.w / 2) * SCALE, h / 2, (w.y + w.h / 2) * SCALE);
      wall.castShadow = !isSouthPerimeter;
      wall.receiveShadow = true;
      scene.add(wall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.08, 0.13, wd + 0.08), capMat);
      cap.position.set((w.x + w.w / 2) * SCALE, h + 0.065, (w.y + w.h / 2) * SCALE);
      cap.castShadow = !isSouthPerimeter;
      scene.add(cap);
    }

    // Errand station glowing halos
    const stationRings = new Map<string, THREE.Mesh>();
    for (const st of ERRAND_STATIONS) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.86, 32),
        new THREE.MeshBasicMaterial({
          color: "#ffd984",
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(st.x * SCALE, 0.058, st.y * SCALE);
      scene.add(ring);
      stationRings.set(st.id, ring);
    }

    // Bell halo & proximity talk ring
    const bellRing = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.44, 36),
      new THREE.MeshBasicMaterial({
        color: "#ffd984",
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    bellRing.rotation.x = -Math.PI / 2;
    bellRing.position.set(BELL_POSITION.x * SCALE, 0.068, BELL_POSITION.y * SCALE);
    scene.add(bellRing);

    const talkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: "#52f2e4",
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    talkRing.rotation.x = -Math.PI / 2;
    talkRing.position.y = 0.08;
    talkRing.visible = false;
    scene.add(talkRing);

    // Soft radial bokeh dust motes + conservatory firefly wisps
    const prand = mulberry32(777);
    const moteGeo = new THREE.BufferGeometry();
    const moteCount = 110;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = prand() * WORLD_WIDTH * SCALE;
      motePositions[i * 3 + 1] = 0.55 + prand() * 3.1;
      motePositions[i * 3 + 2] = prand() * WORLD_HEIGHT * SCALE;
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    const dust = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        map: pbr.softGlow,
        color: "#ffe7b0",
        size: 0.3,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(dust);

    const fireflyGeo = new THREE.BufferGeometry();
    const flyCount = 26;
    const flyPos = new Float32Array(flyCount * 3);
    const flySeeds = new Float32Array(flyCount);
    for (let i = 0; i < flyCount; i++) {
      flyPos[i * 3] = 11.5 + prand() * 16;
      flyPos[i * 3 + 1] = 0.5 + prand() * 1.9;
      flyPos[i * 3 + 2] = -9.5 + prand() * 15;
      flySeeds[i] = prand() * Math.PI * 2;
    }
    fireflyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
    const fireflies = new THREE.Points(
      fireflyGeo,
      new THREE.PointsMaterial({
        map: pbr.softGlow,
        color: "#a8ffdf",
        size: 0.38,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(fireflies);

    // Track indoor plants for gentle foliage sway
    const swayingPlants: Array<{ obj: THREE.Object3D; phase: number }> = [];

    // Helper: place a soft contact-shadow AO decal beneath any prop
    const addContactAO = (x: number, z: number, radiusX: number, radiusZ: number, opacity = 0.62) => {
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(radiusX, radiusZ),
        new THREE.MeshBasicMaterial({
          map: pbr.contactAO,
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, 0.022, z);
      scene.add(decal);
    };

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
        const propRand = mulberry32(4242);

        // Place hero Midnight Bell with raised velvet-stone plinth & contact AO
        const bellBase = modelCache.get("prop_bell.glb");
        if (bellBase) {
          const bellX = BELL_POSITION.x * SCALE;
          const bellZ = BELL_POSITION.y * SCALE;
          const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(1.12, 1.24, 0.22, 24),
            new THREE.MeshStandardMaterial({
              map: pbr.marble.map,
              bumpMap: pbr.marble.bumpMap,
              bumpScale: 0.04,
              color: "#766c85",
              roughness: 0.42,
              metalness: 0.14,
            }),
          );
          plinth.position.set(bellX, 0.11, bellZ);
          plinth.castShadow = true;
          plinth.receiveShadow = true;
          scene.add(plinth);
          addContactAO(bellX, bellZ, 3.0, 3.0, 0.72);

          const bell = bellBase.clone(true);
          bell.position.set(bellX, 0.22, bellZ);
          bell.scale.setScalar(1.08);
          bell.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          scene.add(bell);
        }

        // Place Blender manor props with seeded variation (never identical clones!)
        for (const p of PROPS) {
          const cx = (p.x + p.w / 2) * SCALE;
          const cz = (p.y + p.h / 2) * SCALE;
          let key = "";
          let sc = 1.0;
          let yawJitter = 0;
          let leanJitter = 0;
          if (p.kind === "bookshelf") {
            key = "prop_bookshelf.glb";
            sc = ((p.w * SCALE) / 2.2) * (0.96 + propRand() * 0.08);
            yawJitter = (propRand() - 0.5) * 0.06;
          } else if (p.kind === "plant") {
            key = "prop_plant.glb";
            sc = 0.96 + propRand() * 0.34;
            yawJitter = propRand() * Math.PI * 2;
            leanJitter = (propRand() - 0.5) * 0.06;
          } else if (p.kind === "barrel") {
            key = "prop_barrel.glb";
            sc = 0.92 + propRand() * 0.26;
            yawJitter = propRand() * Math.PI * 2;
            leanJitter = (propRand() - 0.5) * 0.05;
          } else if (p.kind === "sofa") {
            key = "prop_sofa.glb";
            sc = 1.18 + propRand() * 0.14;
            yawJitter = (propRand() - 0.5) * 0.08;
          } else if (p.kind === "desk" || p.kind === "table_long") {
            key = "prop_desk.glb";
            sc = 1.14 + propRand() * 0.14;
            yawJitter = (propRand() - 0.5) * 0.05;
          } else if (p.kind === "clock_case") {
            key = "prop_clock.glb";
            sc = 1.35;
          }

          if (key && modelCache.get(key)) {
            const inst = modelCache.get(key)!.clone(true);
            inst.position.set(cx, 0, cz);
            const sx = sc * (0.95 + propRand() * 0.1);
            const sy = sc * (0.94 + propRand() * 0.14);
            const sz = sc * (0.95 + propRand() * 0.1);
            inst.scale.set(sx, sy, sz);
            inst.rotation.y = (p.kind === "clock_case" ? Math.PI / 2 : 0) + yawJitter;
            inst.rotation.z = leanJitter;

            // Subtle per-instance color/roughness variation to break up copy-paste look
            const shadeMult = 0.88 + propRand() * 0.22;
            const hueShift = (propRand() - 0.5) * 0.04;
            inst.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                o.castShadow = true;
                o.receiveShadow = true;
                const mats = Array.isArray(o.material) ? o.material : [o.material];
                const cloned = mats.map((m) => {
                  const nm = m.clone();
                  if (nm instanceof THREE.MeshStandardMaterial) {
                    nm.color.offsetHSL(hueShift, 0, (shadeMult - 1) * 0.12);
                    nm.roughness = Math.min(0.95, Math.max(0.2, nm.roughness + (propRand() - 0.5) * 0.12));
                  }
                  return nm;
                });
                o.material = cloned.length === 1 ? cloned[0] : cloned;
              }
            });

            scene.add(inst);
            addContactAO(cx, cz, p.w * SCALE * 1.35, p.h * SCALE * 1.35, 0.58);
            if (p.kind === "plant") {
              swayingPlants.push({ obj: inst, phase: propRand() * Math.PI * 2 });
            }
          }
        }

        // Add glowing candelabras with flickering flame sprites & contact AO
        const candBase = modelCache.get("prop_candelabra.glb");
        if (candBase) {
          const candCoords: Array<[number, number]> = [];
          for (const st of ERRAND_STATIONS) {
            if (st.kind === "candelabras" || st.kind === "portraits") {
              candCoords.push([st.x * SCALE + 0.9, st.y * SCALE - 0.5]);
            }
          }
          candCoords.push([14, 12], [25, 12], [14, 16], [25, 16]);

          for (const [cx, cz] of candCoords) {
            const cInst = candBase.clone(true);
            const cs = 0.88 + propRand() * 0.14;
            cInst.position.set(cx, 0, cz);
            cInst.scale.setScalar(cs);
            cInst.rotation.y = propRand() * Math.PI * 2;
            cInst.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                o.castShadow = true;
                o.receiveShadow = true;
              }
            });
            scene.add(cInst);
            addContactAO(cx, cz, 1.05, 1.05, 0.52);

            // Soft additive flame halo above candelabra so bloom catches it naturally
            const flame = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: pbr.softGlow,
                color: "#ffc86b",
                transparent: true,
                opacity: 0.9,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
              }),
            );
            const baseY = 1.62 * cs;
            flame.position.set(cx, baseY, cz);
            flame.scale.set(0.92, 1.08, 1);
            scene.add(flame);
            flameSprites.push({ sprite: flame, phase: propRand() * Math.PI * 2, baseY });
          }
        }
      },
    );

    // Lightweight footstep dust puff pool triggered strictly on heel-strike
    type StepPuff = { sprite: THREE.Sprite; vx: number; vy: number; vz: number; age: number; life: number };
    const stepPuffs: StepPuff[] = [];
    const spawnStepPuff = (x: number, z: number) => {
      if (useGameStore.getState().reducedEffects || stepPuffs.length >= 28) return;
      const mat = new THREE.SpriteMaterial({
        map: pbr.softGlow,
        color: "#e6dbc6",
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x + (Math.random() - 0.5) * 0.22, 0.12, z + (Math.random() - 0.5) * 0.22);
      sp.scale.set(0.28, 0.24, 1);
      scene.add(sp);
      stepPuffs.push({
        sprite: sp,
        vx: (Math.random() - 0.5) * 0.32,
        vy: 0.35 + Math.random() * 0.25,
        vz: (Math.random() - 0.5) * 0.32,
        age: 0,
        life: 0.42,
      });
    };

    // Networking, movement & camera zoom/inspection controls
    const interpolator = new SnapshotInterpolator();
    const predictor = new MovementPredictor();
    const guestNodes = new Map<string, Guest3DNode>();
    const keys = new Set<string>();
    let lastInputSend = 0;
    let lastRoomId = "";
    let cameraSnapped = false;
    let zoomFactor = 1.0; // wheel zoom: 0.52 (tight close-up) to 1.45 (wide establishing view)

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const tag = document.activeElement?.tagName;
      if (k === "c" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        zoomFactor = zoomFactor < 0.8 ? 1.25 : 0.6;
        return;
      }
      keys.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => keys.clear();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomFactor = Math.min(1.45, Math.max(0.52, zoomFactor + e.deltaY * 0.0008));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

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
      if (st.room?.phase !== "roam" && st.room?.phase !== "discussion") return;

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

    // Resize observer keeps renderer + composer + bloom crisp across split-screen resizing
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 560);
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Animation loop with Adaptive FPS Governor & dynamic nearest-candle light pooling
    let prevTime = performance.now();
    let frameCount = 0;
    let avgFrameMs = 16;
    let autoLowFx = false;
    let lastLightSortAt = 0;
    const targetCamPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const rawMs = now - prevTime;
      const dt = Math.min(0.1, rawMs / 1000);
      prevTime = now;

      // Rolling frame-time governor: drops bloom & DPR automatically if device dips below ~35 FPS
      if (rawMs > 0 && rawMs < 250) {
        avgFrameMs = avgFrameMs * 0.94 + rawMs * 0.06;
        frameCount++;
        if (frameCount > 90 && !autoLowFx && avgFrameMs > 28) {
          autoLowFx = true;
          renderer.setPixelRatio(1);
          renderer.setSize(container.clientWidth || initW, Math.max(1, container.clientHeight || initH));
        }
      }

      const state = useGameStore.getState();
      const useLowFx = state.reducedEffects || autoLowFx;
      const room = state.room;
      envCtrl.update(now, useLowFx, camera.position.z);

      if (!room) {
        if (useLowFx) renderer.render(scene, camera);
        else composer.render();
        return;
      }

      const canMove =
        (room.phase === "lobby" || room.phase === "roam" || room.phase === "discussion") &&
        !state.inputPaused;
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

      // Update guests with articulated biomechanical rigs, mutual glance & contact AO
      const sampled = interpolator.sample(Date.now());
      const validIds = new Set<string>();
      const localId = state.playerId;
      const tSec = now * 0.001;

      for (let pIdx = 0; pIdx < room.players.length; pIdx++) {
        const p = room.players[pIdx];
        validIds.add(p.id);
        const isLocal = p.id === localId;
        const desiredKey = `${appearanceKey(p.appearance)}:${p.eliminated ? "g" : "a"}:${assetsReady ? "1" : "0"}`;
        let node = guestNodes.get(p.id);

        if (!node) {
          const seed = (pIdx + 1) * 0.37;
          const root = new THREE.Group();
          const rig = buildArticulatedGuestRig(p.appearance, p.eliminated, modelCache, seed);
          root.add(rig.root);

          // Grounded radial contact shadow beneath every guest character
          const shadowAO = new THREE.Mesh(
            new THREE.PlaneGeometry(1.42, 1.42),
            new THREE.MeshBasicMaterial({
              map: pbr.contactAO,
              transparent: true,
              opacity: p.eliminated ? 0.24 : 0.74,
              depthWrite: false,
            }),
          );
          shadowAO.rotation.x = -Math.PI / 2;
          shadowAO.position.y = 0.035;
          root.add(shadowAO);

          const label = makeLabelSprite(p.name, isLocal);
          label.position.set(0, 2.66, 0);
          root.add(label);
          scene.add(root);
          node = {
            root,
            rig,
            label,
            labelText: p.name,
            appearanceKey: desiredKey,
            yaw: 0,
            prevX: 0,
            prevZ: 0,
            hasPrev: false,
            seed,
          };
          guestNodes.set(p.id, node);
        } else if (node.appearanceKey !== desiredKey) {
          node.root.remove(node.rig.root);
          node.rig.dispose();
          node.rig = buildArticulatedGuestRig(p.appearance, p.eliminated, modelCache, node.seed);
          node.root.add(node.rig.root);
          node.appearanceKey = desiredKey;
        }

        const remote = sampled.get(p.id);
        let px = remote?.x ?? 19.5 * 32;
        let py = remote?.y ?? 23 * 32;
        let pdir: MoveDirection = remote?.dir ?? "down";
        let anim: CharacterAnimState = remote?.anim ?? (p.eliminated ? "ghost" : "idle");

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

        // Actual world-space velocity so legs never slide against walls!
        const speed = node.hasPrev
          ? Math.hypot(wx - node.prevX, wz - node.prevZ) / Math.max(0.008, dt)
          : 0;
        node.prevX = wx;
        node.prevZ = wz;
        node.hasPrev = true;

        // Direction facing — move smoothly toward actual velocity vector when walking
        const targetYaw = dirToYaw(pdir);
        let diff = targetYaw - node.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        node.yaw += diff * Math.min(1, dt * 12);
        node.rig.root.rotation.y = node.yaw;

        // Subtle head-turn glance toward the nearest other guest within conversation range
        let glanceYaw: number | null = null;
        let nearestGuestDist = 3.2;
        for (const other of room.players) {
          if (other.id === p.id || other.eliminated) continue;
          const op = sampled.get(other.id);
          if (!op) continue;
          const odx = op.x * SCALE - wx;
          const odz = op.y * SCALE - wz;
          const od = Math.hypot(odx, odz);
          if (od < nearestGuestDist && od > 0.2) {
            nearestGuestDist = od;
            let rel = Math.atan2(odx, odz) - node.yaw;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            if (Math.abs(rel) < 1.25) glanceYaw = rel;
          }
        }

        const effectiveAnim: CharacterAnimState =
          anim === "walk" && speed < 0.22 ? "idle" : anim;
        const stepped = updateRigBiomechanics(
          node.rig,
          dt,
          tSec,
          speed,
          diff,
          effectiveAnim,
          glanceYaw,
        );
        if (stepped) spawnStepPuff(wx, wz);

        if (isLocal) {
          let shakeX = 0;
          let shakeZ = 0;
          if (state.bellShakeAt > 0 && Date.now() - state.bellShakeAt < 500) {
            shakeX = (Math.random() - 0.5) * 0.35;
            shakeZ = (Math.random() - 0.5) * 0.35;
          }
          const baseY = room.phase === "lobby" ? 7.4 : 10.6;
          const baseZ = room.phase === "lobby" ? 8.8 : 12.2;
          targetCamPos.set(
            wx + shakeX,
            baseY * zoomFactor,
            wz + baseZ * zoomFactor + shakeZ,
          );
          if (!cameraSnapped && predictor.initialized) {
            camera.position.copy(targetCamPos);
            cameraSnapped = true;
          } else {
            camera.position.lerp(targetCamPos, 0.1);
          }
          lookTarget.set(wx, 0.72, wz - 0.8);
          camera.lookAt(lookTarget);

          // Follow player with the tight 1024x1024 directional shadow frustum for crisp cheap shadows
          keyLight.position.set(wx + 8, 26, wz + 10);
          keyLight.target.position.set(wx, 0, wz);

          // Periodically snap the 3 pooled PointLights to the 3 candles closest to the player
          if (now - lastLightSortAt > 260) {
            lastLightSortAt = now;
            const nearest = allCandlePositions
              .map((c) => ({ ...c, d2: (c.x - wx) ** 2 + (c.z - wz) ** 2 }))
              .sort((a, b) => a.d2 - b.d2);
            for (let li = 0; li < candleLights.length; li++) {
              const target = nearest[li];
              if (target) candleLights[li].position.set(target.x, 1.9, target.z);
            }
          }

          const roomId = getRoomAt(px, py);
          if (roomId !== lastRoomId) {
            lastRoomId = roomId;
            state.setCurrentRoomId(roomId);
          }

          if (
            (room.phase === "roam" || room.phase === "discussion") &&
            !p.eliminated &&
            p.role === "player"
          ) {
            type Candidate = {
              dist: number;
              wx: number;
              wz: number;
              prompt: NonNullable<typeof state.nearbyPrompt>;
            };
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

            const bellDist =
              room.phase === "roam"
                ? Math.hypot(BELL_POSITION.x - px, BELL_POSITION.y - py)
                : Infinity;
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

            if (room.phase === "roam") {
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
            }

            state.setNearbyPrompt(best ? best.prompt : null);
            if (best && best.prompt.kind === "guest") {
              talkRing.visible = true;
              talkRing.position.set(best.wx, 0.09, best.wz);
              talkRing.scale.setScalar(1 + Math.sin(now * 0.008) * 0.08);
            } else {
              talkRing.visible = false;
            }
          } else {
            state.setNearbyPrompt(null);
            talkRing.visible = false;
          }
        }
      }

      // Prune departed players & dispose rigs cleanly
      for (const [id, node] of Array.from(guestNodes.entries())) {
        if (!validIds.has(id)) {
          node.rig.dispose();
          scene.remove(node.root);
          guestNodes.delete(id);
        }
      }

      // Advance footstep dust puffs
      for (let i = stepPuffs.length - 1; i >= 0; i--) {
        const pf = stepPuffs[i];
        pf.age += dt;
        if (pf.age >= pf.life) {
          scene.remove(pf.sprite);
          (pf.sprite.material as THREE.SpriteMaterial).dispose();
          stepPuffs.splice(i, 1);
          continue;
        }
        const k = pf.age / pf.life;
        pf.sprite.position.x += pf.vx * dt;
        pf.sprite.position.y += pf.vy * dt * (1 - k);
        pf.sprite.position.z += pf.vz * dt;
        pf.sprite.scale.setScalar(0.28 + k * 0.44);
        (pf.sprite.material as THREE.SpriteMaterial).opacity = (1 - k) * 0.45;
      }

      // Animate rings, gentle plant sway, candle flicker, dust motes & fireflies
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.005);
      for (const st of ERRAND_STATIONS) {
        const ring = stationRings.get(st.id);
        if (!ring) continue;
        ring.visible = room.phase === "roam";
        const mat = ring.material as THREE.MeshBasicMaterial;
        const done = room.myCompletedErrands.includes(st.id);
        mat.color.set(done ? "#51d5a4" : "#ffd984");
        mat.opacity = done ? 0.55 : 0.45 + pulse * 0.45;
      }
      bellRing.visible = room.phase === "roam";
      bellRing.scale.setScalar(0.95 + pulse * 0.12);

      for (const pl of swayingPlants) {
        pl.obj.rotation.x = useLowFx ? 0 : Math.sin(tSec * 1.4 + pl.phase) * 0.022;
      }

      dust.visible = !useLowFx;
      fireflies.visible = !useLowFx;
      if (!useLowFx) {
        dust.rotation.y = now * 0.000025;
        const fp = fireflyGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < flyCount; i++) {
          fp.setY(i, 0.8 + Math.sin(tSec * 1.1 + flySeeds[i]) * 0.45);
        }
        fp.needsUpdate = true;
      }

      for (let i = 0; i < candleLights.length; i++) {
        candleLights[i].intensity = useLowFx
          ? 2.7
          : 2.7 + Math.sin(now * 0.007 + i * 1.4) * 0.34;
      }
      for (const fs of flameSprites) {
        const flick = useLowFx ? 1 : 0.92 + Math.sin(now * 0.015 + fs.phase) * 0.16;
        fs.sprite.scale.set(0.9 * flick, 1.08 * flick, 1);
        fs.sprite.position.y = fs.baseY + (useLowFx ? 0 : Math.sin(now * 0.011 + fs.phase) * 0.025);
      }

      if (useLowFx) {
        renderer.render(scene, camera);
      } else {
        composer.render();
      }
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
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      for (const node of guestNodes.values()) node.rig.dispose();
      guestNodes.clear();
      for (const pf of stepPuffs) {
        scene.remove(pf.sprite);
        (pf.sprite.material as THREE.SpriteMaterial).dispose();
      }
      envCtrl.dispose();
      for (const wm of wallMatCache.values()) {
        wm.map?.dispose();
        wm.bumpMap?.dispose();
        wm.roughnessMap?.dispose();
        wm.dispose();
      }
      pbr.dispose();
      composer.dispose();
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
