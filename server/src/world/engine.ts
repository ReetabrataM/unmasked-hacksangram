import {
  applyMove,
  BALLROOM_SPAWNS,
  FOYER_SPAWNS,
  getRoomAt,
  MOVE_SPEED,
  type MoveAnim,
  type MoveDirection,
  type Room,
  type RoomId,
  type WorldPlayerState,
  type WorldSnapshot,
} from "@unmasked/shared";

export type WorldEntity = {
  id: string;
  x: number;
  y: number;
  dir: MoveDirection;
  anim: MoveAnim;
  roomId: RoomId;
  inputDx: number;
  inputDy: number;
  lastSeq: number;
  lastInputAt: number;
  inputWindowStart: number;
  inputWindowCount: number;
  busyUntil: number;
  errandStationId: string | null;
};

const MAX_INPUTS_PER_SEC = 28; // slightly above 20 Hz to allow jitter

export class WorldEngine {
  private readonly entitiesByRoom = new Map<string, Map<string, WorldEntity>>();

  private ensureRoom(code: string): Map<string, WorldEntity> {
    let map = this.entitiesByRoom.get(code);
    if (!map) {
      map = new Map();
      this.entitiesByRoom.set(code, map);
    }
    return map;
  }

  deleteRoom(code: string): void {
    this.entitiesByRoom.delete(code);
  }

  getRoomEntities(code: string): Map<string, WorldEntity> {
    return this.ensureRoom(code);
  }

  getEntity(code: string, playerId: string): WorldEntity | undefined {
    return this.entitiesByRoom.get(code)?.get(playerId);
  }

  ensurePlayer(
    room: Room,
    playerId: string,
    zone: "foyer" | "ballroom" = room.phase === "lobby" ? "foyer" : "ballroom",
  ): WorldEntity {
    const map = this.ensureRoom(room.code);
    const existing = map.get(playerId);
    if (existing) return existing;

    const spawns = zone === "foyer" ? FOYER_SPAWNS : BALLROOM_SPAWNS;
    const idx = Math.max(
      0,
      room.players.findIndex((p) => p.id === playerId),
    );
    const spot = spawns[idx % spawns.length];
    const entity: WorldEntity = {
      id: playerId,
      x: spot.x,
      y: spot.y,
      dir: "down",
      anim: "idle",
      roomId: getRoomAt(spot.x, spot.y),
      inputDx: 0,
      inputDy: 0,
      lastSeq: 0,
      lastInputAt: Date.now(),
      inputWindowStart: Date.now(),
      inputWindowCount: 0,
      busyUntil: 0,
      errandStationId: null,
    };
    map.set(playerId, entity);
    return entity;
  }

  removePlayer(code: string, playerId: string): void {
    this.entitiesByRoom.get(code)?.delete(playerId);
  }

  spawnAll(room: Room, zone: "foyer" | "ballroom"): void {
    const map = this.ensureRoom(room.code);
    // Keep only current room players
    const validIds = new Set(room.players.map((p) => p.id));
    for (const id of Array.from(map.keys())) {
      if (!validIds.has(id)) map.delete(id);
    }

    const spawns = zone === "foyer" ? FOYER_SPAWNS : BALLROOM_SPAWNS;
    room.players.forEach((p, idx) => {
      const spot = spawns[idx % spawns.length];
      map.set(p.id, {
        id: p.id,
        x: spot.x,
        y: spot.y,
        dir: zone === "ballroom" ? (spot.y > 14 * 32 ? "up" : "down") : "down",
        anim: p.eliminated ? "ghost" : "idle",
        roomId: getRoomAt(spot.x, spot.y),
        inputDx: 0,
        inputDy: 0,
        lastSeq: map.get(p.id)?.lastSeq ?? 0,
        lastInputAt: Date.now(),
        inputWindowStart: Date.now(),
        inputWindowCount: 0,
        busyUntil: 0,
        errandStationId: null,
      });
    });
  }

  setInput(
    room: Room,
    playerId: string,
    seq: number,
    dx: number,
    dy: number,
    now = Date.now(),
  ): boolean {
    const entity = this.ensurePlayer(room, playerId);
    // Ignore stale out-of-order inputs
    if (seq < entity.lastSeq && entity.lastSeq - seq < 10_000) return false;

    // Rate limit 20 Hz (with burst tolerance)
    if (now - entity.inputWindowStart >= 1000) {
      entity.inputWindowStart = now;
      entity.inputWindowCount = 0;
    }
    entity.inputWindowCount += 1;
    if (entity.inputWindowCount > MAX_INPUTS_PER_SEC) return false;

    entity.lastSeq = seq;
    entity.lastInputAt = now;
    entity.inputDx = dx;
    entity.inputDy = dy;
    return true;
  }

  setAnim(
    code: string,
    playerId: string,
    anim: MoveAnim,
    busyUntil = 0,
    errandStationId: string | null = null,
  ): void {
    const e = this.getEntity(code, playerId);
    if (!e) return;
    e.anim = anim;
    e.busyUntil = busyUntil;
    e.errandStationId = errandStationId;
  }

  stepRoom(room: Room, dtSeconds: number, now = Date.now()): void {
    const map = this.ensureRoom(room.code);
    const movable = room.phase === "lobby" || room.phase === "roam";

    for (const p of room.players) {
      const entity = this.ensurePlayer(
        room,
        p.id,
        room.phase === "lobby" ? "foyer" : "ballroom",
      );

      if (!movable) {
        entity.inputDx = 0;
        entity.inputDy = 0;
        entity.anim = p.eliminated ? "ghost" : "idle";
        continue;
      }

      // Stop stale inputs if client stopped sending (tab blur / disconnect)
      if (!p.isAI && now - entity.lastInputAt > 350) {
        entity.inputDx = 0;
        entity.inputDy = 0;
      }

      if (entity.busyUntil > now) {
        entity.inputDx = 0;
        entity.inputDy = 0;
        entity.anim = p.eliminated ? "ghost" : "errand";
        continue;
      } else if (entity.errandStationId) {
        entity.errandStationId = null;
      }

      const res = applyMove(
        { x: entity.x, y: entity.y, dir: entity.dir },
        { dx: entity.inputDx, dy: entity.inputDy },
        dtSeconds,
        MOVE_SPEED,
      );
      entity.x = res.x;
      entity.y = res.y;
      entity.dir = res.dir;
      entity.roomId = res.roomId;
      entity.anim = p.eliminated ? "ghost" : res.moved ? "walk" : "idle";
    }

    // Prune entities for removed players
    const valid = new Set(room.players.map((p) => p.id));
    for (const id of Array.from(map.keys())) {
      if (!valid.has(id)) map.delete(id);
    }
  }

  /**
   * Produces a strictly uniform snapshot payload where human and AI entries
   * have the exact same keys and value types.
   */
  buildSnapshot(room: Room, viewerId?: string, now = Date.now()): WorldSnapshot {
    const map = this.ensureRoom(room.code);
    const players: WorldPlayerState[] = [];
    let ackSeq: number | undefined;

    for (const p of room.players) {
      const e = map.get(p.id);
      if (!e) continue;
      if (viewerId && p.id === viewerId) {
        ackSeq = e.lastSeq;
      }
      players.push({
        id: e.id,
        x: Math.round(e.x * 10) / 10,
        y: Math.round(e.y * 10) / 10,
        dir: e.dir,
        anim: e.anim,
        roomId: e.roomId,
      });
    }

    const snap: WorldSnapshot = { t: now, players };
    if (ackSeq !== undefined) snap.ackSeq = ackSeq;
    return snap;
  }
}
