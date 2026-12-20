import {
  MANOR_ROOMS,
  SOLID_OBSTACLES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type Rect,
  type RoomId,
} from "./world.js";

export const PLAYER_RADIUS = 12;
export const MOVE_SPEED = 165; // px / second — identical for humans and AI

export type MoveDirection = "down" | "up" | "left" | "right";
export type MoveAnim = "idle" | "walk" | "errand" | "ghost";

export function clampUnitVector(dx: number, dy: number): { dx: number; dy: number } {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { dx: 0, dy: 0 };
  const mag = Math.hypot(dx, dy);
  if (mag < 0.001) return { dx: 0, dy: 0 };
  if (mag <= 1) return { dx, dy };
  return { dx: dx / mag, dy: dy / mag };
}

function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rect: Rect,
): boolean {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const distX = cx - closestX;
  const distY = cy - closestY;
  return distX * distX + distY * distY < r * r;
}

export function resolveCircleRect(
  cx: number,
  cy: number,
  r: number,
  rect: Rect,
): { x: number; y: number } {
  if (!circleIntersectsRect(cx, cy, r, rect)) return { x: cx, y: cy };

  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  let dx = cx - closestX;
  let dy = cy - closestY;
  const dist = Math.hypot(dx, dy);

  if (dist > 0.0001) {
    const push = r - dist;
    return { x: cx + (dx / dist) * push, y: cy + (dy / dist) * push };
  }

  // Center is inside rect: push out along shallowest axis
  const leftPen = cx - rect.x + r;
  const rightPen = rect.x + rect.w - cx + r;
  const topPen = cy - rect.y + r;
  const bottomPen = rect.y + rect.h - cy + r;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
  if (minPen === leftPen) return { x: rect.x - r, y: cy };
  if (minPen === rightPen) return { x: rect.x + rect.w + r, y: cy };
  if (minPen === topPen) return { x: cx, y: rect.y - r };
  return { x: cx, y: rect.y + rect.h + r };
}

export function resolveWallCollision(
  x: number,
  y: number,
  radius = PLAYER_RADIUS,
): { x: number; y: number } {
  let nx = Math.max(radius, Math.min(WORLD_WIDTH - radius, x));
  let ny = Math.max(radius, Math.min(WORLD_HEIGHT - radius, y));

  for (let pass = 0; pass < 3; pass++) {
    for (const rect of SOLID_OBSTACLES) {
      const resolved = resolveCircleRect(nx, ny, radius, rect);
      nx = resolved.x;
      ny = resolved.y;
    }
  }

  nx = Math.max(radius, Math.min(WORLD_WIDTH - radius, nx));
  ny = Math.max(radius, Math.min(WORLD_HEIGHT - radius, ny));
  return { x: nx, y: ny };
}

export function directionFromVector(
  dx: number,
  dy: number,
  fallback: MoveDirection = "down",
): MoveDirection {
  if (Math.hypot(dx, dy) < 0.05) return fallback;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

export function getRoomAt(x: number, y: number): RoomId {
  for (const room of MANOR_ROOMS) {
    const b = room.bounds;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return room.id;
    }
  }
  // Fallback nearest room center
  let best: RoomId = "ballroom";
  let bestDist = Infinity;
  for (const room of MANOR_ROOMS) {
    const cx = room.bounds.x + room.bounds.w / 2;
    const cy = room.bounds.y + room.bounds.h / 2;
    const d = Math.hypot(x - cx, y - cy);
    if (d < bestDist) {
      bestDist = d;
      best = room.id;
    }
  }
  return best;
}

export function isNearPoint(
  px: number,
  py: number,
  tx: number,
  ty: number,
  range: number,
): boolean {
  return Math.hypot(px - tx, py - ty) <= range;
}

/**
 * Shared authoritative movement step used by BOTH server (humans & AI) and
 * client-side prediction.
 */
export function applyMove(
  current: { x: number; y: number; dir: MoveDirection },
  input: { dx: number; dy: number },
  dtSeconds: number,
  speed = MOVE_SPEED,
): { x: number; y: number; dir: MoveDirection; moved: boolean; roomId: RoomId } {
  const clampedDt = Math.max(0, Math.min(0.1, dtSeconds));
  const vec = clampUnitVector(input.dx, input.dy);
  const moving = Math.hypot(vec.dx, vec.dy) > 0.001;

  if (!moving) {
    return {
      x: current.x,
      y: current.y,
      dir: current.dir,
      moved: false,
      roomId: getRoomAt(current.x, current.y),
    };
  }

  const targetX = current.x + vec.dx * speed * clampedDt;
  const targetY = current.y + vec.dy * speed * clampedDt;
  const resolved = resolveWallCollision(targetX, targetY, PLAYER_RADIUS);
  const dir = directionFromVector(vec.dx, vec.dy, current.dir);

  return {
    x: resolved.x,
    y: resolved.y,
    dir,
    moved: Math.hypot(resolved.x - current.x, resolved.y - current.y) > 0.01,
    roomId: getRoomAt(resolved.x, resolved.y),
  };
}
