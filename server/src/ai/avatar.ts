import {
  ERRAND_STATIONS,
  WAYPOINTS,
  type Room,
  type Waypoint,
} from "@unmasked/shared";
import type { WorldEngine } from "../world/engine.js";
import { completeErrand } from "../world/errands.js";

type BotNavState = {
  path: Array<{ x: number; y: number }>;
  state: "roaming" | "working" | "idle";
  stateUntil: number;
  targetStationId: string | null;
  speedJitter: number;
};

const navByKey = new Map<string, BotNavState>();

function botKey(code: string, botId: string): string {
  return `${code}:${botId}`;
}

export function clearBotNav(code: string): void {
  for (const k of Array.from(navByKey.keys())) {
    if (k.startsWith(`${code}:`)) navByKey.delete(k);
  }
}

function nearestWaypoint(x: number, y: number): Waypoint {
  let best = WAYPOINTS[0];
  let bestD = Infinity;
  for (const wp of WAYPOINTS) {
    const d = Math.hypot(wp.x - x, wp.y - y);
    if (d < bestD) {
      bestD = d;
      best = wp;
    }
  }
  return best;
}

function findWaypointPath(fromId: string, toId: string): Waypoint[] {
  if (fromId === toId) {
    const wp = WAYPOINTS.find((w) => w.id === fromId);
    return wp ? [wp] : [];
  }
  const byId = new Map(WAYPOINTS.map((w) => [w.id, w]));
  const queue: string[][] = [[fromId]];
  const visited = new Set([fromId]);

  while (queue.length > 0) {
    const pathIds = queue.shift()!;
    const lastId = pathIds[pathIds.length - 1];
    const node = byId.get(lastId);
    if (!node) continue;
    for (const nId of node.neighbors) {
      if (visited.has(nId)) continue;
      const next = [...pathIds, nId];
      if (nId === toId) {
        return next.map((id) => byId.get(id)!).filter(Boolean);
      }
      visited.add(nId);
      queue.push(next);
    }
  }
  return [];
}

function pickDestination(
  room: Room,
  botId: string,
  fromX: number,
  fromY: number,
): { path: Array<{ x: number; y: number }>; stationId: string | null } {
  const bot = room.players.find((p) => p.id === botId);
  const startWp = nearestWaypoint(fromX, fromY);

  // In lobby (Foyer), gently wander around the Foyer
  if (room.phase === "lobby") {
    const jitterX = (Math.random() - 0.5) * 180;
    const jitterY = (Math.random() - 0.5) * 90;
    return {
      path: [{ x: 19.5 * 32 + jitterX, y: 23.6 * 32 + jitterY }],
      stationId: null,
    };
  }

  // Prefer uncompleted errands so AI behaves authentically & contributes to meter
  const unfinished = ERRAND_STATIONS.filter(
    (s) => !bot?.completedErrands.includes(s.id),
  );
  if (unfinished.length > 0 && Math.random() < 0.72) {
    const station = unfinished[Math.floor(Math.random() * unfinished.length)];
    const goalWp = nearestWaypoint(station.x, station.y);
    const wpPath = findWaypointPath(startWp.id, goalWp.id);
    const path = wpPath.map((w) => ({
      x: w.x + (Math.random() - 0.5) * 20,
      y: w.y + (Math.random() - 0.5) * 20,
    }));
    path.push({ x: station.x, y: station.y });
    return { path, stationId: station.id };
  }

  // Occasionally linger near a random waypoint / room
  const goalWp = WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)];
  const wpPath = findWaypointPath(startWp.id, goalWp.id);
  return {
    path: wpPath.map((w) => ({
      x: w.x + (Math.random() - 0.5) * 28,
      y: w.y + (Math.random() - 0.5) * 28,
    })),
    stationId: null,
  };
}

/**
 * Steps all AI guests through the exact same movement & errand credit pipeline
 * as human players. Emits callbacks when the Evening Meter updates or fills.
 */
export function stepAIAvatars(
  room: Room,
  world: WorldEngine,
  now: number,
  onMeterUpdate: (value: number, goal: number, full: boolean) => void,
): void {
  if (room.phase !== "lobby" && room.phase !== "roam") return;

  for (const bot of room.players) {
    if (!bot.isAI || bot.eliminated) continue;
    const entity = world.ensurePlayer(
      room,
      bot.id,
      room.phase === "lobby" ? "foyer" : "ballroom",
    );
    const k = botKey(room.code, bot.id);
    let nav = navByKey.get(k);
    if (!nav) {
      nav = {
        path: [],
        state: "idle",
        stateUntil: now + 900 + Math.random() * 1400,
        targetStationId: null,
        speedJitter: 0.9 + Math.random() * 0.09,
      };
      navByKey.set(k, nav);
    }

    // Working on simulated errand
    if (nav.state === "working") {
      entity.inputDx = 0;
      entity.inputDy = 0;
      entity.anim = "errand";
      if (now >= nav.stateUntil) {
        if (nav.targetStationId && room.phase === "roam") {
          const res = completeErrand(room, world, bot.id, nav.targetStationId, now);
          if (res.ok) {
            onMeterUpdate(res.meter, res.goal, res.full);
          }
        }
        nav.targetStationId = null;
        nav.state = "idle";
        nav.stateUntil = now + 700 + Math.random() * 1600;
        world.setAnim(room.code, bot.id, "idle", 0, null);
      }
      continue;
    }

    // Idle pause like a real player checking screen / map
    if (nav.state === "idle") {
      entity.inputDx = 0;
      entity.inputDy = 0;
      if (now >= nav.stateUntil) {
        const dest = pickDestination(room, bot.id, entity.x, entity.y);
        nav.path = dest.path;
        nav.targetStationId = dest.stationId;
        nav.state = "roaming";
      }
      continue;
    }

    // Roaming toward next path point
    const nextPt = nav.path[0];
    if (!nextPt) {
      entity.inputDx = 0;
      entity.inputDy = 0;
      if (nav.targetStationId && room.phase === "roam") {
        nav.state = "working";
        const duration = 3500 + Math.random() * 4500;
        nav.stateUntil = now + duration;
        world.setAnim(room.code, bot.id, "errand", nav.stateUntil, nav.targetStationId);
      } else {
        nav.state = "idle";
        nav.stateUntil = now + 1200 + Math.random() * 2400;
      }
      continue;
    }

    const dx = nextPt.x - entity.x;
    const dy = nextPt.y - entity.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 14) {
      nav.path.shift();
      continue;
    }

    // Scale gently below human max speed with natural jitter
    const scale = nav.speedJitter;
    entity.inputDx = (dx / dist) * scale;
    entity.inputDy = (dy / dist) * scale;
    entity.lastInputAt = now;
  }
}
