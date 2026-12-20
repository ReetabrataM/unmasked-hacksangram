import {
  ERRAND_STATIONS,
  isNearPoint,
  type Room,
} from "@unmasked/shared";
import type { WorldEngine } from "./engine.js";
import { addMeterCredit } from "./meter.js";

const activeErrands = new Map<string, { stationId: string; startedAt: number }>();

function key(code: string, playerId: string): string {
  return `${code}:${playerId}`;
}

export function clearRoomErrands(code: string): void {
  for (const k of Array.from(activeErrands.keys())) {
    if (k.startsWith(`${code}:`)) activeErrands.delete(k);
  }
}

export function startErrand(
  room: Room,
  world: WorldEngine,
  playerId: string,
  stationId: string,
  now = Date.now(),
): { ok: true; startedAt: number } | { ok: false; error: string } {
  if (room.phase !== "roam") {
    return { ok: false, error: "Errands are only available while roaming" };
  }
  const player = room.players.find(
    (p) => p.id === playerId && !p.eliminated && p.role === "player",
  );
  if (!player) return { ok: false, error: "You cannot perform errands" };

  if (player.completedErrands.includes(stationId)) {
    return { ok: false, error: "You already completed this errand" };
  }

  const station = ERRAND_STATIONS.find((s) => s.id === stationId);
  if (!station) return { ok: false, error: "Unknown errand station" };

  const entity = world.getEntity(room.code, playerId);
  if (!entity || !isNearPoint(entity.x, entity.y, station.x, station.y, station.radius + 26)) {
    return { ok: false, error: "Move closer to the errand station" };
  }

  activeErrands.set(key(room.code, playerId), { stationId, startedAt: now });
  world.setAnim(room.code, playerId, "errand", now + 25_000, stationId);
  return { ok: true, startedAt: now };
}

export function completeErrand(
  room: Room,
  world: WorldEngine,
  playerId: string,
  stationId: string,
  now = Date.now(),
):
  | { ok: true; meter: number; goal: number; full: boolean }
  | { ok: false; error: string } {
  const player = room.players.find(
    (p) => p.id === playerId && !p.eliminated && p.role === "player",
  );
  if (!player) return { ok: false, error: "Player unavailable" };

  const station = ERRAND_STATIONS.find((s) => s.id === stationId);
  if (!station) return { ok: false, error: "Unknown errand station" };

  if (player.completedErrands.includes(stationId)) {
    return { ok: false, error: "Errand already completed" };
  }

  // Human completions require start record & minimum duration; AI uses same helper
  const rec = activeErrands.get(key(room.code, playerId));
  if (!player.isAI) {
    if (!rec || rec.stationId !== stationId) {
      return { ok: false, error: "Errand was not started" };
    }
    if (now - rec.startedAt < station.minDurationMs) {
      return { ok: false, error: "Errand completed too quickly" };
    }
  }

  activeErrands.delete(key(room.code, playerId));
  world.setAnim(room.code, playerId, "idle", 0, null);
  player.completedErrands.push(stationId);
  const credited = addMeterCredit(room);
  return {
    ok: true,
    meter: credited.value,
    goal: credited.goal,
    full: credited.full,
  };
}

export function cancelErrand(roomCode: string, playerId: string, world: WorldEngine): void {
  activeErrands.delete(key(roomCode, playerId));
  world.setAnim(roomCode, playerId, "idle", 0, null);
}
