import {
  appearanceSetSchema,
  BELL_POSITION,
  bellRingSchema,
  errandCompleteSchema,
  errandStartSchema,
  isNearPoint,
  worldInputSchema,
} from "@unmasked/shared";
import { completeErrand, startErrand } from "../world/errands.js";
import { generateId } from "../game/phases.js";
import type { ServerContext, TypedSocket } from "./context.js";

export function registerWorldHandlers(
  ctx: ServerContext,
  socket: TypedSocket,
): void {
  socket.on("world:input", (raw) => {
    const parsed = worldInputSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room) return;
    if (room.phase !== "lobby" && room.phase !== "roam" && room.phase !== "discussion") return;

    ctx.world.setInput(
      room,
      session.playerId,
      parsed.data.seq,
      parsed.data.dx,
      parsed.data.dy,
    );
  });

  socket.on("appearance:set", (raw, ack) => {
    const parsed = appearanceSetSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid mask appearance" });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack?.({ ok: false, error: "Not in this room" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "lobby") {
      ack?.({ ok: false, error: "Masks can only be changed in the Foyer" });
      return;
    }
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) {
      ack?.({ ok: false, error: "Player not found" });
      return;
    }
    player.appearance = parsed.data.appearance;
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);
    ack?.({ ok: true });
  });

  socket.on("errand:start", (raw, ack) => {
    const parsed = errandStartSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid errand request" });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack?.({ ok: false, error: "Not in this room" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room) {
      ack?.({ ok: false, error: "Room not found" });
      return;
    }
    const res = startErrand(room, ctx.world, session.playerId, parsed.data.stationId);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    room.lastActiveAt = Date.now();
    ack?.(res);
  });

  socket.on("errand:complete", (raw, ack) => {
    const parsed = errandCompleteSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid errand completion" });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack?.({ ok: false, error: "Not in this room" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room) {
      ack?.({ ok: false, error: "Room not found" });
      return;
    }
    const res = completeErrand(room, ctx.world, session.playerId, parsed.data.stationId);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    ctx.io.to(room.code).emit("meter:update", {
      value: res.meter,
      goal: res.goal,
    });
    ctx.emitRoom(room);
    ack?.({ ok: true, meter: res.meter });

    if (res.full && room.phase === "roam") {
      ctx.startMeeting(room, "meter", "The clock strikes midnight! The Evening Meter is full.");
    }
  });

  socket.on("bell:ring", (raw, ack) => {
    const parsed = bellRingSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid bell ring" });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack?.({ ok: false, error: "Not in this room" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "roam") {
      ack?.({ ok: false, error: "The Midnight Bell can only be rung while roaming" });
      return;
    }
    const player = room.players.find(
      (p) => p.id === session.playerId && !p.eliminated && p.role === "player",
    );
    if (!player) {
      ack?.({ ok: false, error: "You cannot ring the bell" });
      return;
    }
    if (player.bellUsed) {
      ack?.({ ok: false, error: "You already rang the bell this match" });
      return;
    }
    const now = Date.now();
    if (room.bellCooldownUntil > now) {
      const secs = Math.ceil((room.bellCooldownUntil - now) / 1000);
      ack?.({ ok: false, error: `The bell is cooling down (${secs}s)` });
      return;
    }
    const entity = ctx.world.getEntity(room.code, session.playerId);
    if (
      !entity ||
      !isNearPoint(entity.x, entity.y, BELL_POSITION.x, BELL_POSITION.y, BELL_POSITION.radius + 18)
    ) {
      ack?.({ ok: false, error: "Stand next to the Midnight Bell in the Ballroom" });
      return;
    }

    player.bellUsed = true;
    room.messages.push({
      id: generateId("m_"),
      playerId: "system",
      name: "SYSTEM",
      text: `${player.name} rang the Midnight Bell! Everyone gather at the Table.`,
      at: now,
    });
    ack?.({ ok: true });
    ctx.startMeeting(room, "bell");
  });
}
