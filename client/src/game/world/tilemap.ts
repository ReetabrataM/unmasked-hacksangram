import type Phaser from "phaser";
import {
  BELL_POSITION,
  CANDLES,
  ERRAND_STATIONS,
  MANOR_ROOMS,
  MOONLIGHT_WINDOWS,
  PROPS,
  TILE_SIZE,
  WALLS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type FloorStyle,
  type PropItem,
} from "@unmasked/shared";

function drawFloorRegion(
  ctx: CanvasRenderingContext2D,
  style: FloorStyle,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  for (let ty = y; ty < y + h; ty += TILE_SIZE) {
    for (let tx = x; tx < x + w; tx += TILE_SIZE) {
      const col = Math.floor(tx / TILE_SIZE);
      const row = Math.floor(ty / TILE_SIZE);
      const alt = (col + row) % 2 === 0;

      if (style === "marble") {
        ctx.fillStyle = alt ? "#2c2836" : "#3a3447";
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = "rgba(255,244,218,0.05)";
        ctx.strokeRect(tx + 0.5, ty + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      } else if (style === "wood") {
        ctx.fillStyle = row % 2 === 0 ? "#3c2b23" : "#34241d";
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(tx, ty + TILE_SIZE - 2, TILE_SIZE, 2);
        ctx.fillRect(tx + ((row * 13) % TILE_SIZE), ty, 1, TILE_SIZE);
      } else if (style === "stone") {
        ctx.fillStyle = alt ? "#292c34" : "#2e323c";
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.strokeRect(tx + 1, ty + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      } else if (style === "conservatory") {
        ctx.fillStyle = alt ? "#1f322e" : "#263d37";
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = "rgba(130,220,196,0.08)";
        ctx.strokeRect(tx + 0.5, ty + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      } else {
        // Foyer velvet carpet + border
        ctx.fillStyle = alt ? "#3d1e28" : "#44222d";
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = "rgba(216,178,106,0.06)";
        ctx.fillRect(tx + 8, ty + 8, 16, 16);
      }
    }
  }

  ctx.restore();
}

function drawProp(ctx: CanvasRenderingContext2D, prop: PropItem) {
  const { x, y, w, h } = prop;
  // Soft floor contact shadow
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 3, y + 5, w, h);

  switch (prop.kind) {
    case "bookshelf": {
      ctx.fillStyle = "#2b1c15";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#5c3d2e";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      const spines = ["#8f2d38", "#2d5a4f", "#3d4f8a", "#9c7835", "#69356e"];
      for (let bx = x + 6; bx < x + w - 8; bx += 9) {
        ctx.fillStyle = spines[(bx + y) % spines.length];
        ctx.fillRect(bx, y + 6, 7, h - 12);
      }
      break;
    }
    case "desk":
    case "table_long": {
      ctx.fillStyle = "#4d3324";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#6e4a35";
      ctx.fillRect(x + 3, y + 3, w - 6, h - 8);
      ctx.strokeStyle = "#c9a66b";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 10);
      // Tiny parchment & wax mark on desk
      ctx.fillStyle = "#ede2c8";
      ctx.fillRect(x + 14, y + 10, 14, 10);
      ctx.fillStyle = "#b53543";
      ctx.fillRect(x + w - 22, y + 12, 8, 8);
      break;
    }
    case "table_round": {
      ctx.fillStyle = "#543726";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#c9a66b";
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case "plant": {
      ctx.fillStyle = "#4a2f22";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w * 0.34, 0, Math.PI * 2);
      ctx.fill();
      const leafColors = ["#2d6a4f", "#40916c", "#1b4332"];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.fillStyle = leafColors[i % leafColors.length];
        ctx.beginPath();
        ctx.ellipse(
          x + w / 2 + Math.cos(a) * w * 0.24,
          y + h / 2 + Math.sin(a) * h * 0.24,
          w * 0.22,
          h * 0.12,
          a,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      break;
    }
    case "barrel": {
      ctx.fillStyle = "#4d3121";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#222024";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = "#c9a66b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "clock_case": {
      ctx.fillStyle = "#36251d";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#d8b26a";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      // Glowing clock dial
      ctx.fillStyle = "#f2e9d0";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 24, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1d1a1f";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + 24);
      ctx.lineTo(x + w / 2, y + 14);
      ctx.moveTo(x + w / 2, y + 24);
      ctx.lineTo(x + w / 2 + 8, y + 24);
      ctx.stroke();
      break;
    }
    case "pillar": {
      ctx.fillStyle = "#4e475c";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#706680";
      ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      ctx.strokeStyle = "#d8b26a";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      break;
    }
    case "sofa": {
      ctx.fillStyle = "#5c1f2e";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#7c2a3e";
      ctx.fillRect(x + 5, y + 8, w - 10, h - 12);
      ctx.strokeStyle = "#d8b26a";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      break;
    }
    case "foyer_door": {
      ctx.fillStyle = "#261714";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#d8b26a";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = "#d8b26a";
      ctx.fillRect(x + w / 2 - 2, y + 2, 4, h - 4);
      ctx.beginPath();
      ctx.arc(x + w / 2 - 12, y + h / 2, 4, 0, Math.PI * 2);
      ctx.arc(x + w / 2 + 12, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

/**
 * Generates the entire static Blackwood Manor background + walls + props
 * procedurally into a single cached Phaser CanvasTexture at boot.
 */
export function buildManorTexture(scene: Phaser.Scene, key = "manor_base"): void {
  if (scene.textures.exists(key)) return;

  const canvas = document.createElement("canvas");
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Base fill
  ctx.fillStyle = "#111019";
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Fill every room floor (extend slightly under doorway gaps)
  for (const room of MANOR_ROOMS) {
    drawFloorRegion(
      ctx,
      room.floor,
      room.bounds.x - TILE_SIZE / 2,
      room.bounds.y - TILE_SIZE / 2,
      room.bounds.w + TILE_SIZE,
      room.bounds.h + TILE_SIZE,
    );
  }

  // Grand Ballroom crimson-gold central carpet ring
  const bx = BELL_POSITION.x;
  const by = BELL_POSITION.y;
  ctx.save();
  ctx.fillStyle = "rgba(116, 26, 46, 0.58)";
  ctx.beginPath();
  ctx.ellipse(bx, by, 148, 112, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(216, 178, 106, 0.72)";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "rgba(216, 178, 106, 0.32)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(bx, by, 128, 92, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Foyer red runner leading to the Unmasking Door
  ctx.fillStyle = "rgba(130, 26, 44, 0.72)";
  ctx.fillRect(18 * TILE_SIZE, 19.5 * TILE_SIZE, 3 * TILE_SIZE, 7.2 * TILE_SIZE);
  ctx.strokeStyle = "rgba(216, 178, 106, 0.65)";
  ctx.lineWidth = 2;
  ctx.strokeRect(18 * TILE_SIZE + 4, 19.5 * TILE_SIZE, 3 * TILE_SIZE - 8, 7.2 * TILE_SIZE);

  // Moonlight window shafts
  for (const win of MOONLIGHT_WINDOWS) {
    const grad = ctx.createLinearGradient(win.x, win.y, win.x, win.y + win.h);
    grad.addColorStop(0, "rgba(155, 195, 255, 0.16)");
    grad.addColorStop(1, "rgba(155, 195, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(win.x, win.y, win.w, win.h);
  }

  // Room name plaques painted subtly on floor
  ctx.font = "600 13px 'DM Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(242, 232, 210, 0.28)";
  for (const room of MANOR_ROOMS) {
    ctx.fillText(room.name.toUpperCase(), room.labelAt.x, room.labelAt.y);
  }

  // Props
  for (const prop of PROPS) {
    drawProp(ctx, prop);
  }

  // Errand station floor pedestals
  for (const st of ERRAND_STATIONS) {
    ctx.fillStyle = "rgba(216, 178, 106, 0.16)";
    ctx.beginPath();
    ctx.arc(st.x, st.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(216, 178, 106, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Midnight Bell pedestal
  ctx.fillStyle = "#2b1d22";
  ctx.beginPath();
  ctx.arc(bx, by, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d8b26a";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Brass bell dome
  const bellGrad = ctx.createRadialGradient(bx - 4, by - 5, 3, bx, by, 18);
  bellGrad.addColorStop(0, "#ffe8a3");
  bellGrad.addColorStop(0.55, "#d8a642");
  bellGrad.addColorStop(1, "#6b4714");
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.arc(bx, by, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#2b1a06";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Walls with 2.5D top cap & wainscoting edge
  for (const wall of WALLS) {
    // Wall drop shadow
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(wall.x, wall.y + wall.h, wall.w, 8);
    // Wall face
    ctx.fillStyle = "#221a22";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    // Top cap trim
    ctx.fillStyle = "#352936";
    ctx.fillRect(wall.x, wall.y, wall.w, Math.max(8, wall.h * 0.48));
    // Gold-mahogany lip
    ctx.fillStyle = "#6c4838";
    ctx.fillRect(wall.x, wall.y + wall.h - 4, wall.w, 4);
    ctx.strokeStyle = "rgba(216,178,106,0.2)";
    ctx.lineWidth = 1;
    ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
  }

  // Subtle brass wall candles
  for (const c of CANDLES) {
    ctx.fillStyle = "#f7d786";
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 198, 92, 0.24)";
    ctx.beginPath();
    ctx.arc(c.x, c.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  scene.textures.addCanvas(key, canvas);
}
