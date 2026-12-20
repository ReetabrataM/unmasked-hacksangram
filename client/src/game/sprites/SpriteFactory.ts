import type Phaser from "phaser";
import {
  appearanceKey,
  type Appearance,
  type MoveDirection,
} from "@unmasked/shared";
import { drawGuestFrame, SPRITE_H, SPRITE_W } from "./parts";

const DIRS: MoveDirection[] = ["down", "up", "left", "right"];
const FRAMES = [
  "idle0",
  "idle1",
  "walk0",
  "walk1",
  "walk2",
  "walk3",
  "errand0",
  "errand1",
  "ghost",
] as const;

export type SpriteFrameName = (typeof FRAMES)[number];

const portraitCache = new Map<string, string>();
const registeredKeys = new Set<string>();

export function guestTextureKey(
  appearance: Appearance,
  dir: MoveDirection,
  frame: SpriteFrameName,
): string {
  return `guest_${appearanceKey(appearance)}_${dir}_${frame}`;
}

export function ensureGuestTextures(
  scene: Phaser.Scene,
  appearance: Appearance,
): void {
  const baseKey = appearanceKey(appearance);
  if (registeredKeys.has(baseKey)) return;

  for (const dir of DIRS) {
    for (const frame of FRAMES) {
      const texKey = guestTextureKey(appearance, dir, frame);
      if (scene.textures.exists(texKey)) continue;

      const canvas = document.createElement("canvas");
      canvas.width = SPRITE_W;
      canvas.height = SPRITE_H;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = false;
      drawGuestFrame(ctx, appearance, dir, frame);
      scene.textures.addCanvas(texKey, canvas);
    }
  }
  registeredKeys.add(baseKey);
}

export function clearRegisteredTextureCache(): void {
  registeredKeys.clear();
}

/**
 * Generates a crisp nearest-neighbour PNG data URL of a guest for React UI
 * (CustomizeMask, IntroCinematic, MeetingTable, Unmasking).
 */
export function renderPortraitDataUrl(
  appearance: Appearance,
  scale = 3,
): string {
  const key = `${appearanceKey(appearance)}@${scale}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = SPRITE_W * scale;
  canvas.height = SPRITE_H * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = false;
  ctx.scale(scale, scale);
  drawGuestFrame(ctx, appearance, "down", "idle0");
  const url = canvas.toDataURL("image/png");
  portraitCache.set(key, url);
  return url;
}
