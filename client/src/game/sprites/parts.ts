import {
  getPalette,
  type AccessoryType,
  type Appearance,
  type GuestPalette,
  type MaskType,
  type MoveDirection,
} from "@unmasked/shared";

export const SPRITE_W = 24;
export const SPRITE_H = 32;

function drawPx(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawMask(
  ctx: CanvasRenderingContext2D,
  mask: MaskType,
  palette: GuestPalette,
  dir: MoveDirection,
  offsetY: number,
) {
  if (dir === "up") return; // Back of head shows hair/hood only

  const isSide = dir === "right" || dir === "left";
  const mx = isSide ? 9 : 7;
  const my = 7 + offsetY;
  const eyeColor = "#121018";

  // Base mask plate by type
  switch (mask) {
    case "domino":
      drawPx(ctx, mx, my + 2, isSide ? 7 : 10, 4, palette.mask);
      drawPx(ctx, mx + 1, my + 3, 2, 2, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 3, 2, 2, eyeColor);
      drawPx(ctx, mx, my + 1, isSide ? 7 : 10, 1, palette.trim);
      break;
    case "fox":
      drawPx(ctx, mx, my + 1, isSide ? 7 : 10, 5, palette.mask);
      drawPx(ctx, mx, my - 1, 2, 2, palette.mask);
      if (!isSide) drawPx(ctx, mx + 8, my - 1, 2, 2, palette.mask);
      drawPx(ctx, mx + (isSide ? 2 : 3), my + 6, isSide ? 4 : 4, 2, palette.accent);
      drawPx(ctx, mx + 1, my + 3, 2, 1, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 3, 2, 1, eyeColor);
      break;
    case "owl":
      drawPx(ctx, mx - 1, my + 1, isSide ? 8 : 12, 6, palette.mask);
      drawPx(ctx, mx + 1, my + 2, 3, 3, palette.trim);
      drawPx(ctx, mx + 2, my + 3, 1, 1, eyeColor);
      if (!isSide) {
        drawPx(ctx, mx + 6, my + 2, 3, 3, palette.trim);
        drawPx(ctx, mx + 7, my + 3, 1, 1, eyeColor);
      }
      drawPx(ctx, mx + (isSide ? 5 : 4), my + 5, 2, 2, "#d8a642");
      break;
    case "moth":
      drawPx(ctx, mx - 1, my + 1, isSide ? 8 : 12, 5, palette.mask);
      drawPx(ctx, mx, my - 2, 1, 3, palette.trim);
      if (!isSide) drawPx(ctx, mx + 9, my - 2, 1, 3, palette.trim);
      drawPx(ctx, mx + 1, my + 2, 2, 2, palette.accent);
      if (!isSide) drawPx(ctx, mx + 7, my + 2, 2, 2, palette.accent);
      drawPx(ctx, mx + 1, my + 4, 2, 1, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 4, 2, 1, eyeColor);
      break;
    case "crescent":
      drawPx(ctx, mx, my + 1, isSide ? 7 : 10, 6, palette.mask);
      drawPx(ctx, mx + (isSide ? 4 : 4), my - 1, 2, 2, palette.trim);
      drawPx(ctx, mx + 1, my + 3, 2, 2, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 3, 2, 2, eyeColor);
      drawPx(ctx, mx + 2, my + 6, isSide ? 4 : 6, 1, palette.trim);
      break;
    case "harlequin":
      drawPx(ctx, mx, my + 1, isSide ? 7 : 10, 6, palette.mask);
      drawPx(ctx, mx, my + 1, 5, 6, palette.accent);
      drawPx(ctx, mx + 1, my + 3, 2, 2, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 3, 2, 2, eyeColor);
      drawPx(ctx, mx + 2, my + 1, 2, 1, palette.trim);
      if (!isSide) drawPx(ctx, mx + 6, my + 1, 2, 1, palette.trim);
      break;
    case "beak":
      drawPx(ctx, mx, my + 1, isSide ? 7 : 10, 5, palette.mask);
      drawPx(ctx, mx + (isSide ? 6 : 4), my + 4, isSide ? 5 : 2, 3, palette.trim);
      drawPx(ctx, mx + (isSide ? 9 : 4), my + 6, 2, 2, palette.mask);
      drawPx(ctx, mx + 1, my + 2, 2, 2, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 2, 2, 2, eyeColor);
      break;
    case "stag":
      drawPx(ctx, mx, my + 1, isSide ? 7 : 10, 6, palette.mask);
      // Antlers
      drawPx(ctx, mx - 2, my - 3, 2, 4, palette.trim);
      drawPx(ctx, mx - 4, my - 4, 2, 2, palette.trim);
      if (!isSide) {
        drawPx(ctx, mx + 10, my - 3, 2, 4, palette.trim);
        drawPx(ctx, mx + 12, my - 4, 2, 2, palette.trim);
      }
      drawPx(ctx, mx + 1, my + 3, 2, 2, eyeColor);
      if (!isSide) drawPx(ctx, mx + 7, my + 3, 2, 2, eyeColor);
      break;
  }
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  accessory: AccessoryType,
  palette: GuestPalette,
  offsetY: number,
) {
  switch (accessory) {
    case "tophat":
      drawPx(ctx, 5, 4 + offsetY, 14, 2, "#19151d");
      drawPx(ctx, 7, 0 + offsetY, 10, 4, "#241f29");
      drawPx(ctx, 7, 3 + offsetY, 10, 1, palette.trim);
      break;
    case "feather":
      drawPx(ctx, 16, 1 + offsetY, 2, 5, palette.accent);
      drawPx(ctx, 18, 0 + offsetY, 2, 4, palette.trim);
      break;
    case "rose":
      drawPx(ctx, 15, 16 + offsetY, 3, 3, "#d63b50");
      drawPx(ctx, 14, 18 + offsetY, 2, 1, "#3ba882");
      break;
    case "none":
      break;
  }
}

/**
 * Draws one 24x32 pixel-art humanoid masquerade guest frame directly onto
 * the provided 2D canvas context. Identical pipeline for every player and AI.
 */
export function drawGuestFrame(
  ctx: CanvasRenderingContext2D,
  appearance: Appearance,
  dir: MoveDirection,
  frame: "idle0" | "idle1" | "walk0" | "walk1" | "walk2" | "walk3" | "errand0" | "errand1" | "ghost",
): void {
  const palette = getPalette(appearance.paletteId);
  ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);

  ctx.save();
  if (frame === "ghost") {
    ctx.globalAlpha = 0.45;
  }

  // Flip horizontally for left-facing frames
  const renderDir = dir === "left" ? "right" : dir;
  if (dir === "left") {
    ctx.translate(SPRITE_W, 0);
    ctx.scale(-1, 1);
  }

  const bob =
    frame === "idle1" || frame === "walk1" || frame === "walk3" || frame === "errand1"
      ? 1
      : 0;
  const legStride =
    frame === "walk0" ? -2 : frame === "walk2" ? 2 : 0;
  const armReach =
    frame === "errand0" ? -2 : frame === "errand1" ? -4 : 0;

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.34)";
  ctx.beginPath();
  ctx.ellipse(12, 29, 7, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs / boots (coat vs gown)
  if (appearance.silhouette === "coat") {
    drawPx(ctx, 8, 25 + bob, 3, 5 + (legStride > 0 ? -1 : 0), "#1c1821");
    drawPx(ctx, 13, 25 + bob, 3, 5 + (legStride < 0 ? -1 : 0), "#1c1821");
    // Tall Victorian coat body
    drawPx(ctx, 6, 14 + bob, 12, 12, palette.coat);
    drawPx(ctx, 5, 16 + bob, 2, 9, palette.coatDark);
    drawPx(ctx, 17, 16 + bob, 2, 9, palette.coatDark);
    // Gold/trim lapel & buttons
    drawPx(ctx, 10, 14 + bob, 4, 2, palette.trim);
    drawPx(ctx, 11, 17 + bob, 2, 8, palette.coatDark);
    drawPx(ctx, 11, 19 + bob, 1, 1, palette.trim);
    drawPx(ctx, 12, 22 + bob, 1, 1, palette.trim);
  } else {
    // Long flowing masquerade gown
    drawPx(ctx, 7, 14 + bob, 10, 6, palette.coat);
    drawPx(ctx, 5, 19 + bob, 14, 9, palette.coat);
    drawPx(ctx, 4, 24 + bob, 16, 4 + (legStride !== 0 ? 1 : 0), palette.coatDark);
    drawPx(ctx, 6, 26 + bob, 12, 1, palette.trim);
    drawPx(ctx, 9, 14 + bob, 6, 2, palette.trim);
    drawPx(ctx, 10, 19 + bob, 4, 1, palette.trim);
  }

  // Arms / gloved hands
  drawPx(ctx, 4, 15 + bob + armReach, 2, 7, palette.coatDark);
  drawPx(ctx, 18, 15 + bob - armReach, 2, 7, palette.coatDark);
  drawPx(ctx, 4, 21 + bob + armReach, 2, 2, palette.mask);
  drawPx(ctx, 18, 21 + bob - armReach, 2, 2, palette.mask);

  // Head & hair/hood
  drawPx(ctx, 7, 6 + bob, 10, 8, "#261f29");
  drawPx(ctx, 6, 7 + bob, 12, 6, "#1f1924");
  if (renderDir === "up") {
    drawPx(ctx, 8, 8 + bob, 8, 5, "#332a36");
  }

  // Face mask & accessory
  drawMask(ctx, appearance.mask, palette, renderDir, bob);
  drawAccessory(ctx, appearance.accessory, palette, bob);

  // Subtle rim highlight
  ctx.fillStyle = "rgba(255,244,214,0.18)";
  ctx.fillRect(6, 14 + bob, 1, 8);

  ctx.restore();
}
