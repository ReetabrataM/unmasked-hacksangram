import * as THREE from "three";
import { getPalette, type Appearance } from "@unmasked/shared";

export type CharacterAnimState = "idle" | "walk" | "errand" | "ghost";

export type ArticulatedGuestRig = {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  skirtOrTail: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  gaitPhase: number;
  lastStepHalf: number;
  blendWalk: number;
  blendErrand: number;
  swayLag: number;
  idleSeed: number;
  dispose: () => void;
};

/**
 * Shared Blender GLB offsets so exported masks & accessories sit flush
 * on the articulated ORAS-proportioned head pivot (which is centered at y = 0).
 * Blender exported head center at Y = 1.12 in glTF Y-up space.
 */
const BLENDER_HEAD_Y = 1.12;

function applyGuestTint(
  obj: THREE.Object3D,
  pal: ReturnType<typeof getPalette>,
  eliminated: boolean,
) {
  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    const cloned = mats.map((m) => {
      const nm = m.clone();
      if (nm instanceof THREE.MeshStandardMaterial) {
        if (nm.name.startsWith("CoatMat")) {
          nm.color.set(pal.coat);
          nm.roughness = 0.68;
        } else if (nm.name.startsWith("TrimMat")) {
          nm.color.set(pal.trim);
          nm.roughness = 0.3;
          nm.metalness = 0.68;
        } else if (nm.name.startsWith("MaskMat")) {
          nm.color.set(pal.mask);
          nm.roughness = 0.34;
          nm.metalness = 0.1;
        } else if (nm.name.startsWith("AccentMat")) {
          nm.color.set(pal.accent);
          nm.roughness = 0.42;
        }
        if (eliminated) {
          nm.transparent = true;
          nm.opacity = 0.44;
        }
      }
      return nm;
    });
    child.material = cloned.length === 1 ? cloned[0] : cloned;
  });
}

function makeMat(
  color: string,
  opts: {
    roughness?: number;
    metalness?: number;
    eliminated?: boolean;
    emissive?: string;
    emissiveIntensity?: number;
  } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0.04,
    transparent: Boolean(opts.eliminated),
    opacity: opts.eliminated ? 0.44 : 1,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color("#000000"),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

/**
 * Builds an articulated Nintendo 3DS / Pokémon ORAS-proportioned guest rig
 * with anatomical pivot joints (hips, torso, head, shoulders, elbows, knees,
 * flowing coat-tail/skirt) and attaches Blender-exported masks & accessories.
 */
export function buildArticulatedGuestRig(
  appearance: Appearance,
  eliminated: boolean,
  modelCache: Map<string, THREE.Group>,
  seed: number,
): ArticulatedGuestRig {
  const pal = getPalette(appearance.paletteId);
  const isGown = appearance.silhouette === "gown";
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const coatMat = track(makeMat(pal.coat, { roughness: 0.66, eliminated }));
  const coatDarkColor = new THREE.Color(pal.coat).multiplyScalar(0.72).getStyle();
  const coatDarkMat = track(makeMat(coatDarkColor, { roughness: 0.74, eliminated }));
  const trimMat = track(makeMat(pal.trim, { roughness: 0.28, metalness: 0.74, eliminated }));
  const accentMat = track(makeMat(pal.accent, { roughness: 0.42, eliminated }));
  const gloveMat = track(makeMat("#f4ece0", { roughness: 0.52, eliminated }));
  const bootMat = track(makeMat("#1a151c", { roughness: 0.46, metalness: 0.14, eliminated }));
  const headMat = track(makeMat("#261e2a", { roughness: 0.72, eliminated }));

  const root = new THREE.Group();

  // Hip pivot sits at anatomical pelvis height
  const hips = new THREE.Group();
  hips.position.y = 0.54;
  root.add(hips);

  // Pelvis block so waist/thigh transitions never show gaps
  const pelvisGeo = track(new THREE.CylinderGeometry(isGown ? 0.22 : 0.21, isGown ? 0.26 : 0.24, 0.16, 14));
  const pelvis = new THREE.Mesh(pelvisGeo, coatDarkMat);
  pelvis.position.y = -0.02;
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  hips.add(pelvis);

  // Torso pivot (breathes, leans forward during stride, counter-rotates against hips)
  const torso = new THREE.Group();
  torso.position.y = 0.04;
  hips.add(torso);

  // Sculpted upper torso with subtle chest taper
  const torsoGeo = track(
    new THREE.CylinderGeometry(
      isGown ? 0.23 : 0.255,
      isGown ? 0.165 : 0.2,
      isGown ? 0.44 : 0.48,
      14,
    ),
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, coatMat);
  torsoMesh.position.y = isGown ? 0.22 : 0.24;
  torsoMesh.scale.set(1.06, 1, 0.84);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Tailored waist sash / belt with brass buckle
  const sashGeo = track(new THREE.TorusGeometry(isGown ? 0.185 : 0.215, 0.032, 8, 18));
  const sash = new THREE.Mesh(sashGeo, isGown ? trimMat : accentMat);
  sash.rotation.x = Math.PI / 2;
  sash.scale.set(1.04, 0.86, 1);
  sash.position.y = 0.03;
  torso.add(sash);

  const buckleGeo = track(new THREE.BoxGeometry(0.085, 0.07, 0.05));
  const buckle = new THREE.Mesh(buckleGeo, trimMat);
  buckle.position.set(0, 0.03, isGown ? 0.165 : 0.19);
  torso.add(buckle);

  // High Victorian collar lapels + gold cravat/buttons
  const collarGeo = track(new THREE.TorusGeometry(0.18, 0.044, 10, 18));
  const collar = new THREE.Mesh(collarGeo, trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.05, 0.88, 1.0);
  collar.position.y = isGown ? 0.44 : 0.48;
  torso.add(collar);

  const cravatGeo = track(new THREE.ConeGeometry(0.095, 0.18, 6));
  const cravat = new THREE.Mesh(cravatGeo, gloveMat);
  cravat.rotation.x = Math.PI;
  cravat.position.set(0, isGown ? 0.34 : 0.37, 0.19);
  cravat.scale.set(1, 1, 0.5);
  torso.add(cravat);

  const btnGeo = track(new THREE.SphereGeometry(0.024, 8, 6));
  for (const by of [0.16, 0.25, 0.34]) {
    const btn = new THREE.Mesh(btnGeo, trimMat);
    btn.position.set(0, by, isGown ? 0.18 : 0.215);
    torso.add(btn);
  }

  // Secondary-motion coat tail or layered Victorian ballgown skirt
  const skirtOrTail = new THREE.Group();
  skirtOrTail.position.y = 0.02;
  hips.add(skirtOrTail);

  if (isGown) {
    const outerSkirtGeo = track(new THREE.CylinderGeometry(0.2, 0.47, 0.48, 18, 1, false));
    const outerSkirt = new THREE.Mesh(outerSkirtGeo, coatMat);
    outerSkirt.position.y = -0.22;
    outerSkirt.scale.set(1.04, 1, 0.96);
    outerSkirt.castShadow = true;
    outerSkirt.receiveShadow = true;
    skirtOrTail.add(outerSkirt);

    const hemTrimGeo = track(new THREE.TorusGeometry(0.455, 0.032, 8, 22));
    const hemTrim = new THREE.Mesh(hemTrimGeo, trimMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.04, 0.96, 1);
    hemTrim.position.y = -0.45;
    skirtOrTail.add(hemTrim);

    // Subtle bustle ribbon in back
    const bowGeo = track(new THREE.BoxGeometry(0.22, 0.1, 0.1));
    const bow = new THREE.Mesh(bowGeo, accentMat);
    bow.position.set(0, -0.04, -0.24);
    skirtOrTail.add(bow);
  } else {
    // Swept double-vented Victorian coat tails behind hips + short side flaps
    const tailGeo = track(new THREE.BoxGeometry(0.36, 0.38, 0.07));
    const tail = new THREE.Mesh(tailGeo, coatMat);
    tail.position.set(0, -0.19, -0.19);
    tail.rotation.x = 0.16;
    tail.castShadow = true;
    skirtOrTail.add(tail);

    const tailTrimGeo = track(new THREE.BoxGeometry(0.38, 0.05, 0.08));
    const tailTrim = new THREE.Mesh(tailTrimGeo, trimMat);
    tailTrim.position.set(0, -0.37, -0.22);
    tailTrim.rotation.x = 0.16;
    skirtOrTail.add(tailTrim);

    const lapelBackGeo = track(new THREE.CylinderGeometry(0.22, 0.29, 0.24, 12, 1, true, Math.PI * 0.65, Math.PI * 0.7));
    const flap = new THREE.Mesh(lapelBackGeo, coatDarkMat);
    flap.position.y = -0.1;
    flap.material.side = THREE.DoubleSide;
    skirtOrTail.add(flap);
  }

  // Articulated Head Pivot (ORAS slightly oversized charming head!)
  const head = new THREE.Group();
  head.position.y = isGown ? 0.54 : 0.58;
  torso.add(head);

  const neckGeo = track(new THREE.CylinderGeometry(0.085, 0.1, 0.12, 10));
  const neck = new THREE.Mesh(neckGeo, headMat);
  neck.position.y = -0.05;
  head.add(neck);

  // Oversized smooth stylized head centered at local y = 0.18
  const HEAD_CENTER_Y = 0.18;
  const craniumGeo = track(new THREE.SphereGeometry(0.275, 20, 16));
  const cranium = new THREE.Mesh(craniumGeo, headMat);
  cranium.position.y = HEAD_CENTER_Y;
  cranium.scale.set(1.02, 1.03, 0.96);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  head.add(cranium);

  // Subtle back-of-head coiffure/hood sheen rim so silhouettes pop from behind!
  const hoodGeo = track(new THREE.SphereGeometry(0.285, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6));
  const hood = new THREE.Mesh(hoodGeo, coatDarkMat);
  hood.position.set(0, HEAD_CENTER_Y + 0.02, -0.02);
  hood.rotation.x = -0.35;
  hood.castShadow = true;
  head.add(hood);

  // Attach Blender-exported Mask GLB aligned flush on face front
  const maskTemplate = modelCache.get(`mask_${appearance.mask}.glb`);
  if (maskTemplate) {
    const mask = maskTemplate.clone(true);
    applyGuestTint(mask, pal, eliminated);
    mask.position.set(0, HEAD_CENTER_Y - BLENDER_HEAD_Y, 0.015);
    head.add(mask);
  }

  // Attach Blender-exported Accessory GLB (tophat/feather move with head; rose pins to lapel)
  if (appearance.accessory !== "none") {
    const accTemplate = modelCache.get(`acc_${appearance.accessory}.glb`);
    if (accTemplate) {
      const acc = accTemplate.clone(true);
      applyGuestTint(acc, pal, eliminated);
      if (appearance.accessory === "rose") {
        acc.position.set(-0.02, -0.44, 0.02);
        torso.add(acc);
      } else {
        acc.position.set(0, HEAD_CENTER_Y - BLENDER_HEAD_Y + 0.01, 0);
        head.add(acc);
      }
    }
  }

  // Helper: build two-segment articulated arm (shoulder -> upperArm -> elbow -> forearm -> cuff -> hand)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isGown ? 0.25 : 0.285), isGown ? 0.37 : 0.4, 0);
    torso.add(shoulder);

    // Rounded puffed Victorian shoulder cap
    const capGeo = track(new THREE.SphereGeometry(isGown ? 0.088 : 0.092, 12, 10));
    const cap = new THREE.Mesh(capGeo, coatMat);
    cap.castShadow = true;
    shoulder.add(cap);

    const upperGeo = track(new THREE.CylinderGeometry(0.068, 0.06, 0.22, 10));
    const upper = new THREE.Mesh(upperGeo, coatMat);
    upper.position.y = -0.11;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.22;
    shoulder.add(elbow);

    const foreGeo = track(new THREE.CylinderGeometry(0.06, 0.056, 0.2, 10));
    const fore = new THREE.Mesh(foreGeo, coatMat);
    fore.position.y = -0.1;
    fore.castShadow = true;
    elbow.add(fore);

    const cuffGeo = track(new THREE.CylinderGeometry(0.064, 0.068, 0.055, 10));
    const cuff = new THREE.Mesh(cuffGeo, trimMat);
    cuff.position.y = -0.185;
    elbow.add(cuff);

    // Gloved hand with tiny thumb sphere for unmistakable 3DS character charm
    const handGeo = track(new THREE.SphereGeometry(0.062, 10, 8));
    const hand = new THREE.Mesh(handGeo, gloveMat);
    hand.position.y = -0.24;
    hand.scale.set(0.95, 1.05, 0.85);
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Helper: build two-segment articulated leg (hip -> thigh -> knee -> shin -> boot + toe cap)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.06, 0);
    hips.add(hip);

    const thighGeo = track(new THREE.CylinderGeometry(0.072, 0.062, 0.22, 10));
    const thigh = new THREE.Mesh(thighGeo, coatDarkMat);
    thigh.position.y = -0.11;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.22;
    hip.add(knee);

    const shinGeo = track(new THREE.CylinderGeometry(0.06, 0.054, 0.2, 10));
    const shin = new THREE.Mesh(shinGeo, bootMat);
    shin.position.y = -0.1;
    shin.castShadow = true;
    knee.add(shin);

    // Rounded laced boot foot with forward toe cap
    const footGeo = track(new THREE.BoxGeometry(0.11, 0.085, 0.19));
    const foot = new THREE.Mesh(footGeo, bootMat);
    foot.position.set(0, -0.21, 0.045);
    foot.castShadow = true;
    foot.receiveShadow = true;
    knee.add(foot);

    const toeGeo = track(new THREE.SphereGeometry(0.056, 8, 6));
    const toe = new THREE.Mesh(toeGeo, bootMat);
    toe.position.set(0, -0.215, 0.125);
    toe.scale.set(0.95, 0.72, 1.0);
    knee.add(toe);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  root.scale.setScalar(1.18);

  return {
    root,
    hips,
    torso,
    head,
    skirtOrTail,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    gaitPhase: seed * Math.PI * 2,
    lastStepHalf: 0,
    blendWalk: 0,
    blendErrand: 0,
    swayLag: 0,
    idleSeed: seed * 10,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Updates biomechanical joint angles every frame.
 * Returns `stepTriggered: true` on each heel-strike so Manor3D can emit a subtle footstep dust puff!
 */
export function updateRigBiomechanics(
  rig: ArticulatedGuestRig,
  dt: number,
  nowSec: number,
  speedUnitsPerSec: number,
  turnDelta: number,
  animState: CharacterAnimState,
  lookAtNearTargetYaw: number | null,
): boolean {
  const safeDt = Math.min(0.06, Math.max(0.001, dt));
  const targetWalk = animState === "walk" ? Math.min(1, 0.4 + speedUnitsPerSec * 0.16) : 0;
  const targetErrand = animState === "errand" ? 1 : 0;
  rig.blendWalk += (targetWalk - rig.blendWalk) * Math.min(1, safeDt * 12);
  rig.blendErrand += (targetErrand - rig.blendErrand) * Math.min(1, safeDt * 9);

  // Advance gait strictly by actual horizontal movement speed (prevents foot sliding!)
  let stepTriggered = false;
  if (rig.blendWalk > 0.04) {
    const strideFreq = Math.max(3.8, Math.min(11.5, speedUnitsPerSec * 2.15 + 3.2));
    rig.gaitPhase += safeDt * strideFreq;
    const stepHalf = Math.floor(rig.gaitPhase / Math.PI);
    if (stepHalf !== rig.lastStepHalf) {
      rig.lastStepHalf = stepHalf;
      stepTriggered = animState === "walk" && speedUnitsPerSec > 0.5;
    }
  }

  const p = rig.gaitPhase;
  const w = rig.blendWalk;
  const e = rig.blendErrand;
  const idleT = nowSec + rig.idleSeed;

  // Smooth spring lag for turn banking & skirt/coattail trailing sway
  const clampedTurn = Math.max(-0.5, Math.min(0.5, turnDelta));
  rig.swayLag += (clampedTurn - rig.swayLag) * Math.min(1, safeDt * 8);

  if (animState === "ghost") {
    // Graceful floating spirit pose
    rig.hips.position.y = 0.72 + Math.sin(idleT * 2.2) * 0.1;
    rig.hips.rotation.set(0.14, Math.sin(idleT * 0.9) * 0.08, Math.sin(idleT * 1.4) * 0.05);
    rig.torso.rotation.set(0.12, 0, 0);
    rig.leftHip.rotation.x = 0.35;
    rig.rightHip.rotation.x = 0.48;
    rig.leftKnee.rotation.x = 0.3;
    rig.rightKnee.rotation.x = 0.2;
    rig.leftShoulder.rotation.set(0.32, 0, -0.34);
    rig.rightShoulder.rotation.set(0.32, 0, 0.34);
    rig.leftElbow.rotation.x = -0.35;
    rig.rightElbow.rotation.x = -0.35;
    rig.skirtOrTail.rotation.x = 0.35 + Math.sin(idleT * 3.0) * 0.08;
    rig.head.rotation.set(-0.08, Math.sin(idleT * 1.2) * 0.1, 0);
    return false;
  }

  // --- Idle baseline (subtle respiratory breathing + gentle weight shift) ---
  const breath = Math.sin(idleT * 2.1);
  const idleShiftX = Math.sin(idleT * 0.95) * 0.015;
  const idleHeadYaw = Math.sin(idleT * 0.7) * 0.12;
  const idleHeadTilt = Math.sin(idleT * 0.55) * 0.035;

  // --- Walking bipedal gait cycle ---
  const sL = Math.sin(p);
  const sR = Math.sin(p + Math.PI);
  const legLiftL = Math.max(0, Math.cos(p));
  const legLiftR = Math.max(0, Math.cos(p + Math.PI));

  // Double-frequency pelvic vertical bounce (highest on passing, lowest at contact)
  const bob = Math.abs(Math.sin(p)) * 0.095 * w;
  const pelvicRoll = Math.sin(p) * 0.065 * w;
  const pelvicYaw = Math.sin(p) * 0.11 * w;

  rig.hips.position.y = 0.54 + bob + breath * 0.009 * (1 - w);
  rig.hips.position.x = idleShiftX * (1 - w) + Math.sin(p) * 0.025 * w;
  rig.hips.rotation.set(0.05 * w, pelvicYaw, pelvicRoll + rig.swayLag * 0.25);

  // Thoracic counter-rotation (contrapposto!) + forward momentum lean
  rig.torso.rotation.set(
    0.11 * w + 0.18 * e + breath * 0.02,
    -pelvicYaw * 1.15,
    -pelvicRoll * 0.55,
  );
  rig.torso.scale.set(
    1 + breath * 0.012,
    1 + breath * 0.014,
    1 + breath * 0.012,
  );

  // Leg swing + knee flexion on lift phase (negative X rotates thigh forward)
  rig.leftHip.rotation.x = -sL * 0.58 * w;
  rig.rightHip.rotation.x = -sR * 0.58 * w;
  rig.leftKnee.rotation.x = legLiftL * 0.72 * w + (sL > 0 ? sL * 0.12 * w : 0);
  rig.rightKnee.rotation.x = legLiftR * 0.72 * w + (sR > 0 ? sR * 0.12 * w : 0);

  // Opposite shoulder counter-swing + natural forward elbow curl
  rig.leftShoulder.rotation.set(
    -sR * 0.54 * w + e * (-0.75 + Math.sin(nowSec * 6.5) * 0.18),
    0,
    -0.14 - w * 0.04,
  );
  rig.rightShoulder.rotation.set(
    -sL * 0.54 * w + e * (-0.75 - Math.sin(nowSec * 6.5) * 0.18),
    0,
    0.14 + w * 0.04,
  );
  rig.leftElbow.rotation.x = -(0.22 + Math.max(0, sR) * 0.55 * w + e * 0.65);
  rig.rightElbow.rotation.x = -(0.22 + Math.max(0, sL) * 0.55 * w + e * 0.65);

  // Secondary motion on flowing coat tails / ballgown skirt
  rig.skirtOrTail.rotation.x = 0.22 * w + Math.abs(Math.sin(p * 2)) * 0.08 * w;
  rig.skirtOrTail.rotation.z = -rig.swayLag * 0.45 + Math.sin(p) * 0.06 * w;

  // Head subtle stabilization, curiosity tilt & glance toward nearby guest
  const targetHeadYaw =
    lookAtNearTargetYaw !== null
      ? Math.max(-0.55, Math.min(0.55, lookAtNearTargetYaw))
      : idleHeadYaw * (1 - w * 0.65);
  rig.head.rotation.y += (targetHeadYaw - rig.head.rotation.y) * Math.min(1, safeDt * 7);
  rig.head.rotation.x = -0.04 * w + e * 0.24 + Math.sin(idleT * 4) * 0.04 * e;
  rig.head.rotation.z = idleHeadTilt * (1 - w * 0.5) + (lookAtNearTargetYaw !== null ? 0.06 : 0);

  return stepTriggered;
}
