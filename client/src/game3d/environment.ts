import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  FOYER_DOOR,
  MOONLIGHT_WINDOWS,
  PROPS,
  WALLS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "@unmasked/shared";
import type { ManorPBRBundle } from "./textures";

const SCALE = 1 / 32;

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

export type EnvironmentController = {
  update: (nowMs: number, reducedEffects: boolean, cameraZ?: number) => void;
  dispose: () => void;
};

/**
 * Builds Blackwood Manor's layered exterior depth, planar-reflecting moonlit pond,
 * volumetric moonlight god rays, gothic windows, wall-floor Ambient Occlusion strips,
 * bevelled fluted pillars, grand foyer double doors, and instanced swaying trees/pebbles.
 */
export function buildManorEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  pbr: ManorPBRBundle,
): EnvironmentController {
  const rand = mulberry32(909);

  // 1. Subtle PMREM HDRI-style environment map for realistic brass/marble specular reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  // 2. Exterior moonlit grounds & layered depth backdrop
  const groundMat = new THREE.MeshStandardMaterial({
    map: pbr.ground.map,
    bumpMap: pbr.ground.bumpMap,
    bumpScale: 0.14,
    roughnessMap: pbr.ground.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  pbr.ground.map.repeat.set(16, 14);
  pbr.ground.bumpMap.repeat.set(16, 14);
  pbr.ground.roughnessMap.repeat.set(16, 14);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 110), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WORLD_WIDTH * SCALE * 0.5, -0.06, WORLD_HEIGHT * SCALE * 0.5);
  ground.receiveShadow = true;
  scene.add(ground);

  // Stone foundation terrace / apron blending manor walls cleanly into the grounds
  const terraceMat = new THREE.MeshStandardMaterial({
    map: pbr.stone.map.clone(),
    bumpMap: pbr.stone.bumpMap.clone(),
    bumpScale: 0.09,
    roughnessMap: pbr.stone.roughnessMap.clone(),
    color: "#8c92a4",
    roughness: 0.88,
  });
  terraceMat.map!.repeat.set(10, 7);
  terraceMat.bumpMap!.repeat.set(10, 7);
  terraceMat.roughnessMap!.repeat.set(10, 7);
  terraceMat.map!.needsUpdate = true;

  const terrace = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD_WIDTH * SCALE + 2.8, 0.24, WORLD_HEIGHT * SCALE + 2.8),
    terraceMat,
  );
  terrace.position.set(WORLD_WIDTH * SCALE * 0.5, -0.13, WORLD_HEIGHT * SCALE * 0.5);
  terrace.receiveShadow = true;
  scene.add(terrace);

  // Distant rolling misty hills framing the horizon for aerial perspective
  const hillMat = new THREE.MeshStandardMaterial({
    color: "#151929",
    roughness: 0.98,
    metalness: 0.0,
  });
  for (let i = 0; i < 14; i++) {
    const angle = Math.PI + (i / 13) * Math.PI * 1.15 - 0.07;
    const dist = 36 + rand() * 14;
    const rx = WORLD_WIDTH * SCALE * 0.5 + Math.cos(angle) * dist;
    const rz = WORLD_HEIGHT * SCALE * 0.35 + Math.sin(angle) * dist;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(9 + rand() * 7, 16, 10),
      hillMat,
    );
    hill.scale.set(1.8 + rand() * 0.8, 0.42 + rand() * 0.26, 1.1);
    hill.position.set(rx, -1.6, rz);
    scene.add(hill);
  }

  // Glowing full moon & subtle night stars visible in the reflecting pond!
  const moonPos = new THREE.Vector3(19.5, 19.5, -30);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 24, 24),
    new THREE.MeshBasicMaterial({ color: "#dce8ff", fog: false }),
  );
  moon.position.copy(moonPos);
  scene.add(moon);

  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: pbr.softGlow,
      color: "#9dbdff",
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  moonHalo.position.copy(moonPos);
  moonHalo.scale.set(18, 18, 1);
  scene.add(moonHalo);

  // Sparse starfield behind north ridge
  const starGeo = new THREE.BufferGeometry();
  const starCount = 140;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = -25 + rand() * 90;
    starPos[i * 3 + 1] = 8 + rand() * 26;
    starPos[i * 3 + 2] = -36 - rand() * 14;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: "#d7e4ff", size: 0.26, transparent: true, opacity: 0.72, fog: false }),
  );
  scene.add(stars);

  // 3. Moonlit Reflecting Pond along the north courtyard behind the Conservatory
  const pondX = 19.5;
  const pondZ = -6.2;
  const pondW = 19.5;
  const pondD = 8.4;

  // Recessed dark pond floor for shallow-to-deep depth tint
  const basinGeo = new THREE.PlaneGeometry(pondW, pondD);
  const basin = new THREE.Mesh(
    basinGeo,
    new THREE.MeshBasicMaterial({ color: "#09151e" }),
  );
  basin.rotation.x = -Math.PI / 2;
  basin.position.set(pondX, -0.05, pondZ);
  scene.add(basin);

  // True planar reflection via Three.js Reflector (256x128 for fast ripple fillrate; culled when offscreen)
  const reflector = new Reflector(new THREE.PlaneGeometry(pondW - 0.6, pondD - 0.6), {
    clipBias: 0.003,
    textureWidth: 256,
    textureHeight: 128,
    color: 0x5c7594,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(pondX, -0.015, pondZ);
  scene.add(reflector);

  // Animated normal-rippled translucent water surface layered slightly above Reflector
  const waterNormal = pbr.waterNormal.clone();
  waterNormal.needsUpdate = true;
  waterNormal.repeat.set(5, 3);

  const waterSurfaceMat = new THREE.MeshStandardMaterial({
    color: "#1b3a4a",
    emissive: "#0a1d2a",
    emissiveIntensity: 0.38,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.14,
    metalness: 0.32,
    transparent: true,
    opacity: 0.48,
  });
  const waterSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(pondW - 0.4, pondD - 0.4, 8, 4),
    waterSurfaceMat,
  );
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(pondX, 0.012, pondZ);
  scene.add(waterSurface);

  // Wet darkened shoreline foam rim & animated ripple rings
  const foamRingMat = new THREE.MeshBasicMaterial({
    color: "#c8e6f8",
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const foamRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.65 + i * 0.55, 0.78 + i * 0.55, 28), foamRingMat.clone());
    r.rotation.x = -Math.PI / 2;
    r.position.set(pondX + (i - 1) * 4.2, 0.025, pondZ + (i % 2 === 0 ? -0.8 : 0.7));
    scene.add(r);
    foamRings.push(r);
  }

  // Mossy shoreline boulders & instanced pebbles framing the pond seamlessly
  const boulderGeo = new THREE.DodecahedronGeometry(0.55, 1);
  const boulderMat = new THREE.MeshStandardMaterial({
    map: pbr.conservatory.map,
    bumpMap: pbr.conservatory.bumpMap,
    bumpScale: 0.14,
    roughness: 0.78,
    color: "#5f706a",
  });
  const boulderCount = 46;
  const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  boulders.castShadow = true;
  boulders.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  for (let i = 0; i < boulderCount; i++) {
    const t = i / boulderCount;
    const perim = t * (pondW * 2 + pondD * 2);
    let bx = pondX;
    let bz = pondZ;
    if (perim < pondW) {
      bx = pondX - pondW / 2 + perim;
      bz = pondZ - pondD / 2;
    } else if (perim < pondW + pondD) {
      bx = pondX + pondW / 2;
      bz = pondZ - pondD / 2 + (perim - pondW);
    } else if (perim < pondW * 2 + pondD) {
      bx = pondX + pondW / 2 - (perim - pondW - pondD);
      bz = pondZ + pondD / 2;
    } else {
      bx = pondX - pondW / 2;
      bz = pondZ + pondD / 2 - (perim - pondW * 2 - pondD);
    }
    bx += (rand() - 0.5) * 0.65;
    bz += (rand() - 0.5) * 0.55;
    dummy.position.set(bx, 0.08 + rand() * 0.1, bz);
    dummy.rotation.set(rand() * 1.4, rand() * Math.PI * 2, rand() * 0.8);
    dummy.scale.set(0.65 + rand() * 0.85, 0.35 + rand() * 0.45, 0.6 + rand() * 0.75);
    dummy.updateMatrix();
    boulders.setMatrixAt(i, dummy.matrix);
    colorTmp.setHSL(0.42 + (rand() - 0.5) * 0.08, 0.16, 0.28 + rand() * 0.14);
    boulders.setColorAt(i, colorTmp);
  }
  boulders.instanceMatrix.needsUpdate = true;
  if (boulders.instanceColor) boulders.instanceColor.needsUpdate = true;
  scene.add(boulders);

  // 4. Exterior wrought-iron fence posts + instanced grass tufts/pebbles around manor walls
  const ironMat = new THREE.MeshStandardMaterial({ color: "#1d1c24", roughness: 0.48, metalness: 0.78 });
  const postGeo = new THREE.BoxGeometry(0.16, 1.35, 0.16);
  const railGeo = new THREE.BoxGeometry(WORLD_WIDTH * SCALE + 10, 0.07, 0.07);
  const postCount = 26;
  const posts = new THREE.InstancedMesh(postGeo, ironMat, postCount);
  posts.castShadow = true;
  for (let i = 0; i < postCount; i++) {
    const px = -4.5 + (i / (postCount - 1)) * (WORLD_WIDTH * SCALE + 9);
    dummy.position.set(px, 0.68, -11.4);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
  scene.add(posts);

  const topRail = new THREE.Mesh(railGeo, ironMat);
  topRail.position.set(WORLD_WIDTH * SCALE * 0.5, 1.18, -11.4);
  scene.add(topRail);

  // Instanced scattered exterior swaying trees with unique silhouettes & canopy clusters
  const treeAnchors: Array<[number, number, number]> = [
    [-4.8, -5.5, 1.15],
    [-6.2, 2.5, 1.35],
    [-5.0, 11.2, 1.0],
    [-6.8, 19.8, 1.25],
    [-4.2, 27.6, 0.95],
    [44.8, -4.6, 1.2],
    [46.0, 3.8, 1.4],
    [44.6, 12.6, 1.08],
    [46.4, 21.0, 1.3],
    [43.8, 28.2, 0.98],
    [4.5, -13.2, 1.45],
    [11.8, -14.8, 1.22],
    [27.2, -14.4, 1.32],
    [35.4, -13.0, 1.18],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({
    map: pbr.wood.map,
    bumpMap: pbr.wood.bumpMap,
    bumpScale: 0.12,
    color: "#3d2f28",
    roughness: 0.92,
  });
  const canopyMatBase = new THREE.MeshStandardMaterial({
    color: "#223f35",
    roughness: 0.88,
    metalness: 0.02,
  });
  const swayingTrees: Array<{ group: THREE.Group; phase: number; speed: number }> = [];
  for (let i = 0; i < treeAnchors.length; i++) {
    const [tx, tz, ts] = treeAnchors[i];
    const tg = new THREE.Group();
    tg.position.set(tx, -0.05, tz);

    // Tapered slightly curved trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * ts, 0.34 * ts, 2.6 * ts, 7),
      trunkMat,
    );
    trunk.position.y = 1.25 * ts;
    trunk.rotation.z = (rand() - 0.5) * 0.14;
    trunk.castShadow = true;
    tg.add(trunk);

    // Multi-lobe varied foliage crown (never identical single cones)
    const canopyTint = new THREE.Color().setHSL(0.41 + (rand() - 0.5) * 0.08, 0.32, 0.16 + rand() * 0.09);
    const cm = canopyMatBase.clone();
    cm.color.copy(canopyTint);
    const lobes = 2 + Math.floor(rand() * 2);
    for (let l = 0; l < lobes; l++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry((1.55 - l * 0.28) * ts, (2.3 - l * 0.25) * ts, 7 + (l % 2)),
        cm,
      );
      cone.position.set((rand() - 0.5) * 0.45, (2.8 + l * 1.15) * ts, (rand() - 0.5) * 0.45);
      cone.rotation.y = rand() * Math.PI * 2;
      cone.rotation.z = (rand() - 0.5) * 0.1;
      cone.castShadow = true;
      tg.add(cone);
    }

    // Contact shadow AO disc under tree
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4 * ts, 3.4 * ts),
      new THREE.MeshBasicMaterial({ map: pbr.contactAO, transparent: true, opacity: 0.65, depthWrite: false }),
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.02;
    tg.add(ao);

    scene.add(tg);
    swayingTrees.push({ group: tg, phase: rand() * Math.PI * 2, speed: 0.6 + rand() * 0.6 });
  }

  // Instanced grass tufts scattered around manor terrace edges
  const tuftGeo = new THREE.ConeGeometry(0.14, 0.46, 4);
  const tuftMat = new THREE.MeshStandardMaterial({ color: "#2b523e", roughness: 0.85 });
  const tuftCount = 90;
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    const side = i % 3;
    let gx = 0;
    let gz = 0;
    if (side === 0) {
      gx = -1.6 - rand() * 4.5;
      gz = -2 + rand() * (WORLD_HEIGHT * SCALE + 4);
    } else if (side === 1) {
      gx = WORLD_WIDTH * SCALE + 1.6 + rand() * 4.5;
      gz = -2 + rand() * (WORLD_HEIGHT * SCALE + 4);
    } else {
      gx = -2 + rand() * (WORLD_WIDTH * SCALE + 4);
      gz = -1.4 - rand() * 1.4;
    }
    dummy.position.set(gx, 0.16, gz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.set(0.7 + rand() * 0.9, 0.6 + rand() * 1.1, 0.7 + rand() * 0.9);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  tufts.instanceMatrix.needsUpdate = true;
  scene.add(tufts);

  // 5. Ambient Occlusion grounding strips + walnut baseboards along every interior wall seam
  const aoStripMat = new THREE.MeshBasicMaterial({
    color: "#06040a",
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: "#221612",
    roughness: 0.62,
    metalness: 0.12,
  });
  for (const w of WALLS) {
    const ww = w.w * SCALE;
    const wd = w.h * SCALE;
    const cx = (w.x + w.w / 2) * SCALE;
    const cz = (w.y + w.h / 2) * SCALE;
    const isSouthPerimeter = w.y >= WORLD_HEIGHT - 36;
    if (isSouthPerimeter) continue;

    // Grounded contact AO apron slightly wider than the wall footprint
    const aoApron = new THREE.Mesh(new THREE.PlaneGeometry(ww + 0.55, wd + 0.55), aoStripMat);
    aoApron.rotation.x = -Math.PI / 2;
    aoApron.position.set(cx, 0.015, cz);
    scene.add(aoApron);

    // Subtle protruding baseboard trim for crisp 3DS architectural silhouette
    const base = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.06, 0.16, wd + 0.06), baseboardMat);
    base.position.set(cx, 0.08, cz);
    base.receiveShadow = true;
    scene.add(base);
  }

  // 6. Fluted marble ballroom pillars with bevelled plinths, capitals & contact AO
  const pillarMarbleMat = new THREE.MeshStandardMaterial({
    map: pbr.marble.map,
    bumpMap: pbr.marble.bumpMap,
    bumpScale: 0.05,
    color: "#cfc6da",
    roughness: 0.36,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#d8b26a",
    roughness: 0.32,
    metalness: 0.78,
  });
  for (const p of PROPS) {
    const cx = (p.x + p.w / 2) * SCALE;
    const cz = (p.y + p.h / 2) * SCALE;

    if (p.kind === "pillar") {
      const pg = new THREE.Group();
      pg.position.set(cx, 0, cz);
      const pw = p.w * SCALE;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(pw * 1.16, 0.3, pw * 1.16), pillarMarbleMat);
      plinth.position.y = 0.15;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      pg.add(plinth);

      const trimBottom = new THREE.Mesh(new THREE.BoxGeometry(pw * 1.06, 0.08, pw * 1.06), brassMat);
      trimBottom.position.y = 0.34;
      pg.add(trimBottom);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(pw * 0.42, pw * 0.48, 2.05, 12),
        pillarMarbleMat,
      );
      shaft.position.y = 1.38;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pg.add(shaft);

      const capRing = new THREE.Mesh(new THREE.BoxGeometry(pw * 1.12, 0.12, pw * 1.12), brassMat);
      capRing.position.y = 2.42;
      pg.add(capRing);

      const capital = new THREE.Mesh(new THREE.BoxGeometry(pw * 1.24, 0.24, pw * 1.24), pillarMarbleMat);
      capital.position.y = 2.58;
      capital.castShadow = true;
      pg.add(capital);

      const pAO = new THREE.Mesh(
        new THREE.PlaneGeometry(pw * 1.9, pw * 1.9),
        new THREE.MeshBasicMaterial({ map: pbr.contactAO, transparent: true, opacity: 0.65, depthWrite: false }),
      );
      pAO.rotation.x = -Math.PI / 2;
      pAO.position.y = 0.02;
      pg.add(pAO);

      scene.add(pg);
    } else if (p.kind === "table_round") {
      // Render previously missing Wine Cellar tasting table with wood grain + AO
      const tg = new THREE.Group();
      tg.position.set(cx, 0, cz);
      const tWood = new THREE.MeshStandardMaterial({
        map: pbr.wood.map,
        bumpMap: pbr.wood.bumpMap,
        bumpScale: 0.06,
        roughness: 0.56,
        color: "#a8795b",
      });
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.12, 16), tWood);
      top.position.y = 0.78;
      top.castShadow = true;
      top.receiveShadow = true;
      tg.add(top);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.74, 10), tWood);
      stem.position.y = 0.37;
      stem.castShadow = true;
      tg.add(stem);
      const tAO = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 2.1),
        new THREE.MeshBasicMaterial({ map: pbr.contactAO, transparent: true, opacity: 0.62, depthWrite: false }),
      );
      tAO.rotation.x = -Math.PI / 2;
      tAO.position.y = 0.02;
      tg.add(tAO);
      scene.add(tg);
    }
  }

  // Grand arched double entrance doors at FOYER_DOOR
  const doorMat = new THREE.MeshStandardMaterial({
    map: pbr.wood.map,
    bumpMap: pbr.wood.bumpMap,
    bumpScale: 0.08,
    color: "#6a3c2b",
    roughness: 0.52,
  });
  const doorFrame = new THREE.Group();
  doorFrame.position.set(FOYER_DOOR.x * SCALE, 0, (WORLD_HEIGHT - 24) * SCALE);
  const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 0.68), doorMat);
  doorSlab.position.y = 0.09;
  doorFrame.add(doorSlab);
  const thresholdBrass = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.05, 0.16), brassMat);
  thresholdBrass.position.set(0, 0.025, -0.35);
  doorFrame.add(thresholdBrass);
  scene.add(doorFrame);

  // 7. Volumetric Diagonal Moonlight God Rays aligned to MOONLIGHT_WINDOWS
  const godRayUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.22 } };
  const godRayMat = new THREE.ShaderMaterial({
    uniforms: godRayUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float vertical = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.1, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(uTime * 1.4 + vUv.y * 8.0 + vUv.x * 5.0);
        float alpha = edge * vertical * uOpacity * shimmer;
        vec3 col = mix(vec3(0.55, 0.72, 1.0), vec3(0.84, 0.92, 1.0), vUv.y);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const windowGlowMat = new THREE.MeshBasicMaterial({
    color: "#9ec5ff",
    transparent: true,
    opacity: 0.62,
  });

  for (const mw of MOONLIGHT_WINDOWS) {
    const wx = (mw.x + mw.w / 2) * SCALE;
    const wz = mw.y * SCALE;
    const ww = mw.w * SCALE;

    // Arched glowing window pane on north walls
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww * 0.92, 1.35), windowGlowMat);
    pane.position.set(wx, 1.15, wz - 0.15);
    scene.add(pane);

    // Diagonal hazy moonlight shaft angling into the room
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(ww * 1.18, mw.h * SCALE * 1.25), godRayMat);
    shaft.rotation.x = -Math.PI * 0.36;
    shaft.position.set(wx, 0.95, wz + mw.h * SCALE * 0.48);
    scene.add(shaft);

    // Soft cool pool of moonlight on the floor beneath the window
    const floorPool = new THREE.Mesh(
      new THREE.PlaneGeometry(ww * 1.45, mw.h * SCALE * 0.95),
      new THREE.MeshBasicMaterial({
        map: pbr.softGlow,
        color: "#7da8ff",
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    floorPool.rotation.x = -Math.PI / 2;
    floorPool.position.set(wx, 0.03, wz + mw.h * SCALE * 0.56);
    scene.add(floorPool);
  }

  // 8. Low-lying atmospheric mist wisps drifting over the reflecting pond
  const mistWisps: Array<{ sprite: THREE.Sprite; baseX: number; speed: number; phase: number }> = [];
  const mistMatBase = new THREE.SpriteMaterial({
    map: pbr.softGlow,
    color: "#9db4d8",
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(mistMatBase.clone());
    const bx = pondX - pondW * 0.42 + (i / 7) * pondW * 0.84;
    sp.position.set(bx, 0.55 + rand() * 0.65, pondZ + (rand() - 0.5) * 4.5);
    sp.scale.set(5.5 + rand() * 3.5, 2.2 + rand() * 1.0, 1);
    scene.add(sp);
    mistWisps.push({ sprite: sp, baseX: bx, speed: 0.25 + rand() * 0.25, phase: rand() * Math.PI * 2 });
  }

  return {
    update: (nowMs: number, reducedEffects: boolean, cameraZ = 10) => {
      const t = nowMs * 0.001;
      godRayUniforms.uTime.value = t;
      godRayUniforms.uOpacity.value = reducedEffects ? 0.1 : 0.24;

      // Skip Reflector's second full-scene render pass whenever the north pond is offscreen!
      const pondInRange = !reducedEffects && cameraZ < 17;
      reflector.visible = pondInRange;

      // Animate water ripple normal offsets
      if (cameraZ < 22) {
        waterNormal.offset.x = (t * 0.025) % 1;
        waterNormal.offset.y = (t * 0.018) % 1;

        for (let i = 0; i < foamRings.length; i++) {
          const ring = foamRings[i];
          const phase = (t * 0.45 + i * 0.33) % 1;
          ring.scale.setScalar(0.85 + phase * 1.4);
          (ring.material as THREE.MeshBasicMaterial).opacity = reducedEffects ? 0.1 : (1 - phase) * 0.28;
        }
      }

      // Subtle foliage wind sway
      for (const tree of swayingTrees) {
        tree.group.rotation.z = reducedEffects
          ? 0
          : Math.sin(t * tree.speed + tree.phase) * 0.025;
      }

      // Drift low-lying pond mist wisps
      for (const w of mistWisps) {
        w.sprite.visible = pondInRange;
        if (w.sprite.visible) {
          w.sprite.position.x = w.baseX + Math.sin(t * w.speed + w.phase) * 1.8;
          (w.sprite.material as THREE.SpriteMaterial).opacity =
            0.1 + 0.05 * Math.sin(t * 0.6 + w.phase);
        }
      }
    },
    dispose: () => {
      envTarget.dispose();
      waterNormal.dispose();
      reflector.dispose();
      godRayMat.dispose();
      pbr.ground.map.repeat.set(1, 1);
    },
  };
}
