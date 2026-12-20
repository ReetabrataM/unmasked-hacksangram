import * as THREE from "three";

export type PBRTextureSet = {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
};

/** Small deterministic PRNG so surface weathering never flickers across rebuilds. */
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

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function toTex(canvas: HTMLCanvasElement, repeat = true, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Veined marble diamond tiles with recessed grout lines and subtle specular variation. */
export function createMarblePBR(): PBRTextureSet {
  const S = 256;
  const rand = mulberry32(101);
  const [col, cCtx] = makeCanvas(S);
  const [bmp, bCtx] = makeCanvas(S);
  const [rgh, rCtx] = makeCanvas(S);

  const half = S / 2;
  for (let row = 0; row < 2; row++) {
    for (let cx = 0; cx < 2; cx++) {
      const dark = (row + cx) % 2 === 0;
      const x = cx * half;
      const y = row * half;
      cCtx.fillStyle = dark ? "#2a2538" : "#49425e";
      cCtx.fillRect(x, y, half, half);

      // Base bump and glossy roughness
      bCtx.fillStyle = "#c8c8c8";
      bCtx.fillRect(x, y, half, half);
      const baseR = dark ? 52 : 68;
      rCtx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
      rCtx.fillRect(x, y, half, half);

      // Subtle mineral mottling
      for (let i = 0; i < 18; i++) {
        const px = x + rand() * half;
        const py = y + rand() * half;
        const rad = 8 + rand() * 26;
        const grad = cCtx.createRadialGradient(px, py, 1, px, py, rad);
        grad.addColorStop(0, dark ? "rgba(95,86,125,0.16)" : "rgba(218,205,232,0.16)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        cCtx.fillStyle = grad;
        cCtx.fillRect(x, y, half, half);
      }

      // Organic marble veins
      cCtx.save();
      cCtx.beginPath();
      cCtx.rect(x, y, half, half);
      cCtx.clip();
      for (let v = 0; v < 4; v++) {
        cCtx.strokeStyle = dark
          ? `rgba(182, 166, 206, ${0.12 + rand() * 0.16})`
          : `rgba(246, 232, 212, ${0.18 + rand() * 0.18})`;
        cCtx.lineWidth = 0.8 + rand() * 1.8;
        cCtx.beginPath();
        let vx = x + rand() * half;
        let vy = y;
        cCtx.moveTo(vx, vy);
        for (let step = 1; step <= 6; step++) {
          vx += (rand() - 0.5) * 34;
          vy = y + (step / 6) * half;
          cCtx.lineTo(vx, vy);
        }
        cCtx.stroke();
      }
      cCtx.restore();

      // Grout seam bevels + crevice darkening + matte grout roughness
      cCtx.strokeStyle = "rgba(12, 10, 18, 0.72)";
      cCtx.lineWidth = 4;
      cCtx.strokeRect(x + 1, y + 1, half - 2, half - 2);
      cCtx.strokeStyle = "rgba(255, 240, 215, 0.08)";
      cCtx.lineWidth = 1;
      cCtx.strokeRect(x + 4, y + 4, half - 8, half - 8);

      bCtx.strokeStyle = "#3a3a3a";
      bCtx.lineWidth = 5;
      bCtx.strokeRect(x + 1, y + 1, half - 2, half - 2);

      rCtx.strokeStyle = "#d8d8d8";
      rCtx.lineWidth = 6;
      rCtx.strokeRect(x + 1, y + 1, half - 2, half - 2);

      // Tiny worn scuff marks
      for (let s = 0; s < 5; s++) {
        rCtx.fillStyle = `rgba(150,150,150,${0.12 + rand() * 0.14})`;
        rCtx.beginPath();
        rCtx.ellipse(
          x + rand() * half,
          y + rand() * half,
          6 + rand() * 14,
          2 + rand() * 5,
          rand() * Math.PI,
          0,
          Math.PI * 2,
        );
        rCtx.fill();
      }
    }
  }

  return { map: toTex(col), bumpMap: toTex(bmp, true, false), roughnessMap: toTex(rgh, true, false) };
}

/** Planked walnut oak floorboards with organic wood grain, knots, bevel AO & satin wear. */
export function createWoodPBR(): PBRTextureSet {
  const S = 256;
  const rand = mulberry32(202);
  const [col, cCtx] = makeCanvas(S);
  const [bmp, bCtx] = makeCanvas(S);
  const [rgh, rCtx] = makeCanvas(S);

  const planks = 6;
  const ph = S / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    const tone = (rand() - 0.5) * 18;
    const r = Math.round(78 + tone);
    const g = Math.round(50 + tone * 0.65);
    const b = Math.round(36 + tone * 0.45);
    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.fillRect(0, y, S, ph);

    const bBase = 175 + Math.round((rand() - 0.5) * 20);
    bCtx.fillStyle = `rgb(${bBase},${bBase},${bBase})`;
    bCtx.fillRect(0, y, S, ph);

    const rBase = 128 + Math.round((rand() - 0.5) * 28);
    rCtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    rCtx.fillRect(0, y, S, ph);

    // Fine horizontal wood grain fibers
    for (let l = 0; l < 24; l++) {
      const ly = y + 2 + rand() * (ph - 4);
      const dark = rand() > 0.35;
      cCtx.strokeStyle = dark
        ? `rgba(28, 16, 10, ${0.14 + rand() * 0.2})`
        : `rgba(148, 104, 70, ${0.08 + rand() * 0.14})`;
      cCtx.lineWidth = 0.8 + rand() * 1.4;
      cCtx.beginPath();
      cCtx.moveTo(0, ly);
      for (let x = 32; x <= S; x += 32) {
        cCtx.lineTo(x, ly + (rand() - 0.5) * 2.5);
      }
      cCtx.stroke();

      bCtx.strokeStyle = dark ? "rgba(95,95,95,0.3)" : "rgba(215,215,215,0.2)";
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(0, ly);
      bCtx.lineTo(S, ly);
      bCtx.stroke();
    }

    // Occasional knot
    if (rand() > 0.45) {
      const kx = 28 + rand() * (S - 56);
      const ky = y + ph * (0.3 + rand() * 0.4);
      cCtx.fillStyle = "rgba(32, 18, 12, 0.55)";
      cCtx.beginPath();
      cCtx.ellipse(kx, ky, 7 + rand() * 5, 3 + rand() * 2, 0, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = "rgba(70,70,70,0.5)";
      bCtx.beginPath();
      bCtx.ellipse(kx, ky, 6, 3, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Staggered butt joint + dark bevelled seam AO
    const jx = ((i * 89 + 40) % S);
    cCtx.fillStyle = "rgba(18, 10, 7, 0.78)";
    cCtx.fillRect(0, y, S, 2);
    cCtx.fillRect(jx, y, 2, ph);
    cCtx.fillStyle = "rgba(215, 175, 130, 0.08)";
    cCtx.fillRect(0, y + 2, S, 1);

    // Subtle nail dots near joint
    cCtx.fillStyle = "rgba(22, 16, 14, 0.7)";
    cCtx.fillRect(jx - 6, y + 8, 2, 2);
    cCtx.fillRect(jx - 6, y + ph - 10, 2, 2);
    cCtx.fillRect(jx + 6, y + 8, 2, 2);
    cCtx.fillRect(jx + 6, y + ph - 10, 2, 2);

    bCtx.fillStyle = "#2b2b2b";
    bCtx.fillRect(0, y, S, 3);
    bCtx.fillRect(jx, y, 3, ph);
    rCtx.fillStyle = "#eaeaea";
    rCtx.fillRect(0, y, S, 3);
    rCtx.fillRect(jx, y, 3, ph);
  }

  return { map: toTex(col), bumpMap: toTex(bmp, true, false), roughnessMap: toTex(rgh, true, false) };
}

/** Weathered flagstone slabs with mortar crevices, dampness patches, and subtle moss. */
export function createStonePBR(mossy = false): PBRTextureSet {
  const S = 256;
  const rand = mulberry32(mossy ? 303 : 304);
  const [col, cCtx] = makeCanvas(S);
  const [bmp, bCtx] = makeCanvas(S);
  const [rgh, rCtx] = makeCanvas(S);

  // Mortar base
  cCtx.fillStyle = mossy ? "#1d2d25" : "#1d2028";
  cCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = "#242424";
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = "#e8e8e8";
  rCtx.fillRect(0, 0, S, S);

  const rows = 4;
  const rh = S / rows;
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : 32;
    const cols = 4;
    const cw = S / cols;
    for (let cx = -1; cx <= cols; cx++) {
      const x = cx * cw + offset + 3;
      const y = row * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      const shade = Math.round((rand() - 0.5) * 20);
      const r = (mossy ? 44 : 58) + shade;
      const g = (mossy ? 68 : 62) + shade;
      const b = (mossy ? 60 : 74) + shade;

      cCtx.fillStyle = `rgb(${r},${g},${b})`;
      cCtx.beginPath();
      cCtx.roundRect(x, y, w, h, 5);
      cCtx.fill();

      const bVal = 165 + Math.round((rand() - 0.5) * 40);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.beginPath();
      bCtx.roundRect(x, y, w, h, 5);
      bCtx.fill();

      // Damp variation (smooth dark wet spots vs dry stone)
      const rVal = mossy ? 112 + Math.round(rand() * 55) : 165 + Math.round(rand() * 48);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.beginPath();
      rCtx.roundRect(x, y, w, h, 5);
      rCtx.fill();

      // Speckles & micro-pitting
      for (let s = 0; s < 22; s++) {
        const sx = x + rand() * w;
        const sy = y + rand() * h;
        const sr = 1 + rand() * 3.2;
        cCtx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.14)";
        cCtx.fillRect(sx, sy, sr, sr);
        bCtx.fillStyle = rand() > 0.5 ? "rgba(220,220,220,0.22)" : "rgba(65,65,65,0.28)";
        bCtx.fillRect(sx, sy, sr, sr);
      }

      // Crevice moss along slab edges in conservatory/courtyard
      if (mossy && rand() > 0.25) {
        cCtx.fillStyle = `rgba(52, 118, 72, ${0.28 + rand() * 0.3})`;
        cCtx.beginPath();
        cCtx.ellipse(
          x + (rand() > 0.5 ? 2 : w - 2),
          y + rand() * h,
          4 + rand() * 9,
          3 + rand() * 6,
          rand() * Math.PI,
          0,
          Math.PI * 2,
        );
        cCtx.fill();
      }

      // Bevel highlight on north/west edge
      cCtx.strokeStyle = "rgba(220, 232, 245, 0.08)";
      cCtx.lineWidth = 1;
      cCtx.beginPath();
      cCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 4);
      cCtx.stroke();
    }
  }

  return { map: toTex(col), bumpMap: toTex(bmp, true, false), roughnessMap: toTex(rgh, true, false) };
}

/** Woven crimson damask velvet carpet with subtle gold motifs and plush roughness. */
export function createCarpetPBR(): PBRTextureSet {
  const S = 256;
  const rand = mulberry32(404);
  const [col, cCtx] = makeCanvas(S);
  const [bmp, bCtx] = makeCanvas(S);
  const [rgh, rCtx] = makeCanvas(S);

  cCtx.fillStyle = "#5c1a2a";
  cCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = "#909090";
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = "#dedede";
  rCtx.fillRect(0, 0, S, S);

  // Subtle weave cross-hatch
  for (let y = 0; y < S; y += 4) {
    cCtx.fillStyle = y % 8 === 0 ? "rgba(0,0,0,0.08)" : "rgba(255,210,190,0.04)";
    cCtx.fillRect(0, y, S, 2);
    bCtx.fillStyle = y % 8 === 0 ? "#7a7a7a" : "#a6a6a6";
    bCtx.fillRect(0, y, S, 2);
  }
  for (let x = 0; x < S; x += 4) {
    cCtx.fillStyle = x % 8 === 0 ? "rgba(0,0,0,0.07)" : "rgba(255,210,190,0.03)";
    cCtx.fillRect(x, 0, 2, S);
  }

  // Damask diamond lattice
  cCtx.strokeStyle = "rgba(216, 178, 106, 0.24)";
  cCtx.lineWidth = 2;
  const step = 64;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      cCtx.beginPath();
      cCtx.moveTo(x + step / 2, y + 6);
      cCtx.lineTo(x + step - 6, y + step / 2);
      cCtx.lineTo(x + step / 2, y + step - 6);
      cCtx.lineTo(x + 6, y + step / 2);
      cCtx.closePath();
      cCtx.stroke();

      cCtx.fillStyle = "rgba(216, 178, 106, 0.22)";
      cCtx.beginPath();
      cCtx.arc(x + step / 2, y + step / 2, 5, 0, Math.PI * 2);
      cCtx.fill();

      // Gold embroidery is slightly raised & smoother
      bCtx.fillStyle = "#c8c8c8";
      bCtx.beginPath();
      bCtx.arc(x + step / 2, y + step / 2, 5, 0, Math.PI * 2);
      bCtx.fill();
      rCtx.fillStyle = "#a0a0a0";
      rCtx.beginPath();
      rCtx.arc(x + step / 2, y + step / 2, 5, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  for (let i = 0; i < 60; i++) {
    cCtx.fillStyle = "rgba(20, 4, 8, 0.08)";
    cCtx.fillRect(rand() * S, rand() * S, 6, 3);
  }

  return { map: toTex(col), bumpMap: toTex(bmp, true, false), roughnessMap: toTex(rgh, true, false) };
}

/** Victorian striped wallpaper + dark walnut wainscoting + floor AO darkening gradient. */
export function createWallPBR(): PBRTextureSet {
  const S = 256;
  const rand = mulberry32(505);
  const [col, cCtx] = makeCanvas(S);
  const [bmp, bCtx] = makeCanvas(S);
  const [rgh, rCtx] = makeCanvas(S);

  // Upper wallpaper zone
  cCtx.fillStyle = "#2d2230";
  cCtx.fillRect(0, 0, S, S * 0.62);
  bCtx.fillStyle = "#a0a0a0";
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = "#c8c8c8";
  rCtx.fillRect(0, 0, S, S);

  // Vertical damask stripes
  for (let x = 0; x < S; x += 24) {
    cCtx.fillStyle = "rgba(72, 48, 70, 0.42)";
    cCtx.fillRect(x, 0, 10, S * 0.62);
    cCtx.fillStyle = "rgba(216, 178, 106, 0.06)";
    cCtx.fillRect(x + 11, 0, 2, S * 0.62);
    bCtx.fillStyle = "#b8b8b8";
    bCtx.fillRect(x, 0, 10, S * 0.62);
  }

  // Lower walnut wainscoting panels
  const wainY = Math.round(S * 0.62);
  cCtx.fillStyle = "#3a251d";
  cCtx.fillRect(0, wainY, S, S - wainY);
  rCtx.fillStyle = "#8a8a8a";
  rCtx.fillRect(0, wainY, S, S - wainY);

  for (let x = 8; x < S; x += 64) {
    cCtx.fillStyle = "#2c1b15";
    cCtx.fillRect(x, wainY + 14, 48, S - wainY - 28);
    cCtx.strokeStyle = "#5c3d2d";
    cCtx.lineWidth = 3;
    cCtx.strokeRect(x, wainY + 14, 48, S - wainY - 28);
    bCtx.strokeStyle = "#dcdcdc";
    bCtx.lineWidth = 4;
    bCtx.strokeRect(x, wainY + 14, 48, S - wainY - 28);
  }

  // Dado rail trim
  cCtx.fillStyle = "#6e4b38";
  cCtx.fillRect(0, wainY - 4, S, 9);
  cCtx.fillStyle = "#c9a66a";
  cCtx.fillRect(0, wainY - 5, S, 2);
  bCtx.fillStyle = "#f0f0f0";
  bCtx.fillRect(0, wainY - 4, S, 9);

  // Baked vertical Ambient Occlusion (darkened at floor seam & top cap seam)
  const floorAO = cCtx.createLinearGradient(0, S - 42, 0, S);
  floorAO.addColorStop(0, "rgba(0,0,0,0)");
  floorAO.addColorStop(1, "rgba(4,2,8,0.68)");
  cCtx.fillStyle = floorAO;
  cCtx.fillRect(0, S - 42, S, 42);

  const topAO = cCtx.createLinearGradient(0, 0, 0, 26);
  topAO.addColorStop(0, "rgba(0,0,0,0.42)");
  topAO.addColorStop(1, "rgba(0,0,0,0)");
  cCtx.fillStyle = topAO;
  cCtx.fillRect(0, 0, S, 26);

  // Subtle aging speckles
  for (let i = 0; i < 80; i++) {
    cCtx.fillStyle = "rgba(0,0,0,0.08)";
    cCtx.fillRect(rand() * S, rand() * S, 2 + rand() * 3, 2 + rand() * 4);
  }

  return { map: toTex(col), bumpMap: toTex(bmp, true, false), roughnessMap: toTex(rgh, true, false) };
}

/** Damp moonlit exterior manor lawn / moss ground with organic soil variation. */
export function createGroundPBR(): PBRTextureSet {
  const S = 256;
  const rand = mulberry32(606);
  const [col, cCtx] = makeCanvas(S);
  const [bmp, bCtx] = makeCanvas(S);
  const [rgh, rCtx] = makeCanvas(S);

  cCtx.fillStyle = "#172420";
  cCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = "#d0d0d0";
  rCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 240; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 6 + rand() * 20;
    const g = rand();
    cCtx.fillStyle =
      g > 0.6
        ? "rgba(38, 66, 52, 0.28)"
        : g > 0.25
          ? "rgba(24, 38, 34, 0.3)"
          : "rgba(32, 28, 36, 0.24)";
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    const bVal = 90 + Math.round(rand() * 90);
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.3)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Tiny grass strokes
  for (let i = 0; i < 420; i++) {
    const x = rand() * S;
    const y = rand() * S;
    cCtx.strokeStyle = `rgba(${42 + Math.round(rand() * 24)}, ${78 + Math.round(rand() * 34)}, ${60 + Math.round(rand() * 20)}, 0.42)`;
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (rand() - 0.5) * 3, y - 3 - rand() * 4);
    cCtx.stroke();
  }

  return { map: toTex(col), bumpMap: toTex(bmp, true, false), roughnessMap: toTex(rgh, true, false) };
}

/** Smooth tileable dual-octave ripple normal map for calm reflecting pond water. */
export function createWaterNormalMap(): THREE.CanvasTexture {
  const S = 128;
  const heights = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x / S) * Math.PI * 2;
      const v = (y / S) * Math.PI * 2;
      const h =
        Math.sin(u * 2 + Math.cos(v * 2) * 0.7) * 0.45 +
        Math.cos(v * 3 - u * 2) * 0.35 +
        Math.sin(u * 5 + v * 4) * 0.16 +
        Math.cos(v * 6 - u * 5) * 0.1;
      heights[y * S + x] = h;
    }
  }

  const [canvas, ctx] = makeCanvas(S);
  const img = ctx.createImageData(S, S);
  const strength = 2.4;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const hL = heights[y * S + ((x - 1 + S) % S)];
      const hR = heights[y * S + ((x + 1) % S)];
      const hD = heights[((y - 1 + S) % S) * S + x];
      const hU = heights[((y + 1) % S) * S + x];
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * S + x) * 4;
      img.data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Soft radial glow sprite texture (for candle halos, bokeh dust motes, fireflies). */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const S = 64;
  const [c, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.65)");
  g.addColorStop(0.65, "rgba(255,255,255,0.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return toTex(c, false, true);
}

/** Dark soft contact-shadow Ambient Occlusion decal placed beneath props & guests. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 64;
  const [c, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(4,2,10,0.68)");
  g.addColorStop(0.55, "rgba(4,2,10,0.28)");
  g.addColorStop(1, "rgba(4,2,10,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return toTex(c, false, true);
}

export type ManorPBRBundle = {
  marble: PBRTextureSet;
  wood: PBRTextureSet;
  stone: PBRTextureSet;
  conservatory: PBRTextureSet;
  carpet: PBRTextureSet;
  wall: PBRTextureSet;
  ground: PBRTextureSet;
  waterNormal: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  contactAO: THREE.CanvasTexture;
  dispose: () => void;
};

export function createManorPBRBundle(): ManorPBRBundle {
  const marble = createMarblePBR();
  const wood = createWoodPBR();
  const stone = createStonePBR(false);
  const conservatory = createStonePBR(true);
  const carpet = createCarpetPBR();
  const wall = createWallPBR();
  const ground = createGroundPBR();
  const waterNormal = createWaterNormalMap();
  const softGlow = createSoftGlowTexture();
  const contactAO = createContactShadowTexture();

  const sets = [marble, wood, stone, conservatory, carpet, wall, ground];
  return {
    marble,
    wood,
    stone,
    conservatory,
    carpet,
    wall,
    ground,
    waterNormal,
    softGlow,
    contactAO,
    dispose: () => {
      for (const s of sets) {
        s.map.dispose();
        s.bumpMap.dispose();
        s.roughnessMap.dispose();
      }
      waterNormal.dispose();
      softGlow.dispose();
      contactAO.dispose();
    },
  };
}
