import {
  roomCreateSchema,
  roomJoinSchema,
  roomReadySchema,
  roomRejoinSchema,
  roomRematchSchema,
  roomSettingsSchema,
  roomStartSchema,
} from "@unmasked/shared";
import {
  createRoom,
  generateId,
  generateToken,
  hasDuplicateName,
  migrateHost,
  resetForRematch,
  transitionPhase,
  verifyRejoin,
} from "../game/phases.js";
import { DISCUSSION_DURATION_MS } from "../game/timers.js";
import { pickAINames, pickAIPersona } from "../ai/provider.js";
import { pickTopic } from "../topics.js";
import type { ServerContext, TypedSocket } from "./context.js";

const MAX_ROOM_PLAYERS = 8;

export function registerRoomHandlers(ctx: ServerContext, socket: TypedSocket): void {
  socket.on("room:create", (raw, ack) => {
    const parsed = roomCreateSchema.safeParse(raw);
    if (!parsed.success) {
      ack({ error: parsed.error.issues[0]?.message || "Invalid codename" });
      return;
    }
    const { room, host, token } = createRoom(parsed.data.name);
    ctx.store.set(room.code, room);
    ctx.bindSocket(socket, room.code, host.id);
    ack({ code: room.code, playerId: host.id, token });
    ctx.emitRoom(room);
  });

  socket.on("room:join", (raw, ack) => {
    const parsed = roomJoinSchema.safeParse(raw);
    if (!parsed.success) {
      ack({ error: parsed.error.issues[0]?.message || "Invalid room code or codename" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room) {
      ack({ error: "Room not found" });
      return;
    }
    if (room.players.filter((p) => !p.isAI).length >= MAX_ROOM_PLAYERS) {
      ack({ error: "Room is full" });
      return;
    }
    if (hasDuplicateName(room, parsed.data.name)) {
      ack({ error: "That codename is already taken in this room" });
      return;
    }

    const playerId = generateId("p_");
    const token = generateToken();
    const isLateJoin = room.phase !== "lobby";
    room.players.push({
      id: playerId,
      name: parsed.data.name,
      isAI: false,
      ready: false,
      connected: true,
      eliminated: false,
      role: isLateJoin ? "spectator" : "player",
      token,
    });
    room.scores[playerId] = room.scores[playerId] ?? 0;
    room.lastActiveAt = Date.now();
    ctx.bindSocket(socket, room.code, playerId);
    ack({ code: room.code, playerId, token });
    ctx.emitRoom(room);
  });

  socket.on("room:rejoin", (raw, ack) => {
    const parsed = roomRejoinSchema.safeParse(raw);
    if (!parsed.success) {
      ack({ error: "Invalid session credentials" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room) {
      ack({ error: "Room no longer exists" });
      return;
    }
    const player = verifyRejoin(room, parsed.data.playerId, parsed.data.token);
    if (!player) {
      ack({ error: "Session expired or invalid token" });
      return;
    }
    if (player.id === room.hostId) {
      ctx.timers.clearHostMigration(room.code);
    }
    ctx.bindSocket(socket, room.code, player.id);
    ack({ code: room.code, playerId: player.id, token: parsed.data.token });
    ctx.emitRoom(room);
  });

  socket.on("room:ready", (raw) => {
    const parsed = roomReadySchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "lobby") return;
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;
    player.ready = !player.ready;
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);
  });

  socket.on("room:settings", (raw) => {
    const parsed = roomSettingsSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "lobby" || room.hostId !== session.playerId) return;

    if (parsed.data.difficulty) room.difficulty = parsed.data.difficulty;
    if (parsed.data.aiCount) room.aiCount = parsed.data.aiCount;
    if (parsed.data.topicCategory !== undefined || parsed.data.customTopic !== undefined) {
      const next = pickTopic(
        parsed.data.topicCategory ?? room.topicCategory,
        [],
        parsed.data.customTopic,
      );
      room.topic = next.topic;
      room.topicCategory = next.category;
    }
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);
  });

  socket.on("room:start", (raw) => {
    const parsed = roomStartSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "lobby" || room.hostId !== session.playerId) return;

    if (parsed.data.difficulty) room.difficulty = parsed.data.difficulty;
    if (parsed.data.aiCount) room.aiCount = parsed.data.aiCount;
    if (parsed.data.topicCategory || parsed.data.customTopic) {
      const picked = pickTopic(
        parsed.data.topicCategory ?? room.topicCategory,
        room.usedTopics,
        parsed.data.customTopic,
      );
      room.topic = picked.topic;
      room.topicCategory = picked.category;
      if (!room.usedTopics.includes(picked.topic)) room.usedTopics.push(picked.topic);
    }

    const humanCount = room.players.filter((p) => !p.isAI).length;
    const effectiveAiCount = room.aiCount === 2 && humanCount >= 3 ? 2 : 1;
    room.aiCount = effectiveAiCount;

    const aiNames = pickAINames(
      effectiveAiCount,
      room.players.map((p) => p.name),
    );
    room.aiIds = [];
    for (const name of aiNames) {
      const aiId = generateId("p_");
      room.aiIds.push(aiId);
      room.aiSuspicion[aiId] = 0;
      room.aiStrategy[aiId] = "build_trust";
      room.aiPersona[aiId] = pickAIPersona();
      room.aiBusy[aiId] = false;
      room.scores[aiId] = room.scores[aiId] ?? 0;
      const insertAt = Math.floor(Math.random() * (room.players.length + 1));
      room.players.splice(insertAt, 0, {
        id: aiId,
        name,
        isAI: true,
        ready: true,
        connected: true,
        eliminated: false,
        role: "player",
      });
    }

    room.startedAt = Date.now();
    transitionPhase(room, "discussion", DISCUSSION_DURATION_MS);
    ctx.timers.schedulePhase(room.code, DISCUSSION_DURATION_MS, () => {
      const live = ctx.store.get(room.code);
      if (live && live.phase === "discussion") {
        ctx.advanceToVoting(live);
      }
    });
    ctx.emitRoom(room);

    // Trigger opening message from first AI using normal human-like delay & typing signal
    const openingBotId = room.aiIds[0];
    if (openingBotId) {
      void ctx.runBotReply(
        room,
        openingBotId,
        `Open the discussion about "${room.topic}" with a short, casual opinion.`,
      );
    }
  });

  socket.on("room:rematch", (raw) => {
    const parsed = roomRematchSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "reveal" || room.hostId !== session.playerId) return;

    ctx.timers.clearPhase(room.code);
    resetForRematch(room);
    ctx.emitRoom(room);
  });

  socket.on("disconnect", () => {
    ctx.clearSocketRateLimit(socket.id);
    const session = ctx.playerBySocket.get(socket.id);
    if (!session) return;
    ctx.playerBySocket.delete(socket.id);

    const room = ctx.store.get(session.code);
    if (!room) return;
    // Ignore stale socket disconnects if player already rejoined on a newer socket
    if (ctx.socketByPlayer.get(session.playerId) !== socket.id) return;
    ctx.socketByPlayer.delete(session.playerId);

    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;
    player.connected = false;
    room.lastActiveAt = Date.now();
    ctx.emitTyping(room.code, player.id, false);
    ctx.emitRoom(room);

    if (player.id === room.hostId) {
      ctx.timers.scheduleHostMigration(room.code, () => {
        const live = ctx.store.get(room.code);
        if (!live) return;
        const newHost = migrateHost(live);
        if (newHost) ctx.emitRoom(live);
      });
    }
  });
}
