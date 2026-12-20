import { MANOR_ROOMS, type Room, type Sighting } from "@unmasked/shared";
import { generateId } from "../game/phases.js";
import type { WorldEntity } from "./engine.js";

const MAX_SIGHTINGS_PER_PLAYER = 18;

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getRoomName(roomId: string): string {
  return MANOR_ROOMS.find((r) => r.id === roomId)?.name ?? roomId;
}

/**
 * Records per-viewer room sightings during roam. Each player receives only
 * their own sightings list, preserving secrecy and fueling the Alibi Board.
 */
export function recordSightings(
  room: Room,
  entities: Map<string, WorldEntity>,
  now = Date.now(),
): string[] {
  if (room.phase !== "roam") return [];

  const updatedViewers: string[] = [];
  const elapsedMs = room.roamStartedAt ? now - room.roamStartedAt : 0;
  const elapsedLabel = formatElapsed(elapsedMs);

  const activePlayers = room.players.filter(
    (p) => !p.eliminated && p.role === "player",
  );

  for (const viewer of activePlayers) {
    const vEntity = entities.get(viewer.id);
    if (!vEntity) continue;
    const list: Sighting[] = room.sightingsByPlayer[viewer.id] ?? [];

    let changed = false;
    for (const other of activePlayers) {
      if (other.id === viewer.id) continue;
      const oEntity = entities.get(other.id);
      if (!oEntity || oEntity.roomId !== vEntity.roomId) continue;

      // Avoid spamming duplicate sightings for the same room & guest within 8s
      const recentDup = list.some(
        (s) =>
          s.otherId === other.id &&
          s.roomId === vEntity.roomId &&
          now - s.at < 8000,
      );
      if (recentDup) continue;

      list.push({
        id: generateId("sg_"),
        otherId: other.id,
        otherName: other.name,
        roomId: vEntity.roomId,
        roomName: getRoomName(vEntity.roomId),
        at: now,
        elapsedLabel,
      });
      changed = true;
    }

    if (changed) {
      if (list.length > MAX_SIGHTINGS_PER_PLAYER) {
        list.splice(0, list.length - MAX_SIGHTINGS_PER_PLAYER);
      }
      room.sightingsByPlayer[viewer.id] = list;
      updatedViewers.push(viewer.id);
    }
  }

  return updatedViewers;
}
