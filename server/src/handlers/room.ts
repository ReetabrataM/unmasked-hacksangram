import {
  randomAppearance,
  appearanceKey,
  roomCreateSchema,
  roomJoinSchema,
  roomReadySchema,
  roomRejoinSchema,
  roomRematchSchema,
  roomSettingsSchema,
  roomStartSchema,
} from "@unmasked/shared";
import {
  assignSpecialRoles,
  createRoom,
  generateId,
  generateToken,
  hasDuplicateName,
  migrateHost,
  resetForRematch,
  verifyRejoin,
} from "../game/phases.js";
import { assignAIObjective } from "../game/objectives.js";
import { pickAINames, pickAIPersona } from "../ai/provider.js";
import {
  pickPromptForFormat,
  pickTopic,
  pickWordPair,
} from "../topics.js";
import { getDailyChallenge } from "../daily.js";
import type { ServerContext, TypedSocket } from "./context.js";

const MAX_ROOM_PLAYERS = 8;

function applySettingsToRoom(
  room: ReturnType<ServerContext["store"]["get"]>,
  data: Record<string, unknown>,
) {
  if (!room) return;
  if (data.difficulty) room.difficulty = data.difficulty as typeof room.difficulty;
  if (data.aiCount) room.aiCount = data.aiCount as 1 | 2;
  if (data.mode) room.mode = data.mode as typeof room.mode;
  if (data.experience) room.experience = data.experience as typeof room.experience;
  if (data.language) room.language = data.language as typeof room.language;
  if (data.roundFormat) room.roundFormat = data.roundFormat as typeof room.roundFormat;
  if (typeof data.rotateRounds === "boolean") room.rotateRounds = data.rotateRounds;
  if (typeof data.enableMole === "boolean") room.enableMole = data.enableMole;
  if (typeof data.enablePowers === "boolean") room.enablePowers = data.enablePowers;
  if (typeof data.enableDefense === "boolean") room.enableDefense = data.enableDefense;
  if (typeof data.isDailyChallenge === "boolean") {
    room.isDailyChallenge = data.isDailyChallenge;
  }
}

export function registerRoomHandlers(ctx: ServerContext, socket: TypedSocket): void {
  socket.on("room:create", (raw, ack) => {
    const parsed = roomCreateSchema.safeParse(raw);
    if (!parsed.success) {
      ack({ error: parsed.error.issues[0]?.message || "Invalid codename" });
      return;
    }
    const { room, host, token } = createRoom(parsed.data.name);
    // Keep the undercover identity in the lobby roster from the moment the room opens.
    // The public projection still hides `isAI` until reveal.
    const lobbyAIName = pickAINames(1, [host.name])[0];
    room.players.push({
      id: generateId("p_"),
      name: lobbyAIName,
      isAI: true,
      ready: true,
      connected: true,
      eliminated: false,
      role: "player",
      specialRole: "none",
      powerUsed: false,
      whisperBudget: 2,
      appearance: randomAppearance(
        room.players.map((p) => appearanceKey(p.appearance)),
      ),
      bellUsed: false,
      completedErrands: [],
    });
    ctx.store.set(room.code, room);
    ctx.world.spawnAll(room, "foyer");
    ctx.bindSocket(socket, room.code, host.id);
    ack({ code: room.code, playerId: host.id, token });
    ctx.emitRoom(room);
    ctx.emitWorldSnapshots(room);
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
      specialRole: "none",
      powerUsed: false,
      whisperBudget: 2,
      appearance: randomAppearance(
        room.players.map((p) => appearanceKey(p.appearance)),
      ),
      bellUsed: false,
      completedErrands: [],
      token,
    });
    room.scores[playerId] = room.scores[playerId] ?? 0;
    room.lastActiveAt = Date.now();
    ctx.world.ensurePlayer(room, playerId, room.phase === "lobby" ? "foyer" : "ballroom");
    ctx.bindSocket(socket, room.code, playerId);
    ack({ code: room.code, playerId, token });
    ctx.emitRoom(room);
    ctx.emitWorldSnapshots(room);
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
    ctx.emitWorldSnapshots(room);
  });

  socket.on("room:leave", (raw) => {
    const code = typeof raw?.code === "string" ? raw.code : "";
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== code) return;
    const room = ctx.store.get(code);
    if (!room) return;
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;
    player.connected = false;
    room.lastActiveAt = Date.now();
    ctx.world.removePlayer(code, player.id);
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

    applySettingsToRoom(room, parsed.data);
    if (
      parsed.data.topicCategory !== undefined ||
      parsed.data.customTopic !== undefined ||
      parsed.data.language !== undefined
    ) {
      const next = pickTopic(
        parsed.data.topicCategory ?? room.topicCategory,
        [],
        parsed.data.customTopic,
        room.language,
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

    applySettingsToRoom(room, parsed.data);

    // Daily Challenge locks topic, word pair, persona, language, difficulty, format
    let forcedPersona = undefined as ReturnType<typeof pickAIPersona> | undefined;
    if (room.isDailyChallenge) {
      const daily = getDailyChallenge();
      room.dailyDate = daily.date;
      room.topic = daily.topic;
      room.topicCategory = daily.topicCategory;
      room.language = daily.language;
      room.difficulty = daily.difficulty;
      room.roundFormat = daily.roundFormat;
      room.caseIntro = daily.caseIntro;
      room.humanWord = daily.wordPair.humanWord;
      room.aiWord = daily.wordPair.aiWord;
      room.mode = "undercover";
      forcedPersona = daily.persona;
    } else {
      if (parsed.data.topicCategory || parsed.data.customTopic || parsed.data.language) {
        const picked = pickTopic(
          parsed.data.topicCategory ?? room.topicCategory,
          room.usedTopics,
          parsed.data.customTopic,
          room.language,
        );
        room.topic = picked.topic;
        room.topicCategory = picked.category;
        if (!room.usedTopics.includes(picked.topic)) room.usedTopics.push(picked.topic);
      }

      if (room.mode === "undercover") {
        const pair = pickWordPair(room.language);
        room.humanWord = pair.humanWord;
        room.aiWord = pair.aiWord;
        room.topic = `Describe your secret word without saying it aloud! (${pair.category.toUpperCase()})`;
        room.topicCategory = pair.category;
      } else {
        room.humanWord = undefined;
        room.aiWord = undefined;
      }

      const formatPrompt = pickPromptForFormat(room.roundFormat, room.topic);
      room.topic = formatPrompt.topic;
      room.storyStarter = formatPrompt.storyStarter;
    }

    const lobbyAIPlayers = room.players.filter((p) => p.isAI);
    const humans = room.players.filter((p) => !p.isAI);
    const effectiveAiCount = room.aiCount === 2 && humans.length >= 3 ? 2 : 1;
    room.aiCount = effectiveAiCount;

    // Pick a style mimic target for hard difficulty
    room.mimicTargetId =
      humans.length > 0
        ? humans[Math.floor(Math.random() * humans.length)].id
        : null;

    assignSpecialRoles(room);

    const aiNames = [
      ...lobbyAIPlayers.slice(0, effectiveAiCount).map((p) => p.name),
      ...pickAINames(
        Math.max(0, effectiveAiCount - lobbyAIPlayers.length),
        room.players.map((p) => p.name),
      ),
    ];
    room.players = humans;
    room.aiIds = [];
    room.aiObjectives = [];
    room.aiTimeline = [];
    room.points = {};
    room.pointCooldowns = {};
    room.defenseQueue = [];
    room.defenseSpeakerId = null;
    room.whispers = [];

    for (const name of aiNames) {
      const existingLobbyAI = lobbyAIPlayers.find((p) => p.name === name);
      const aiId = generateId("p_");
      room.aiIds.push(aiId);
      room.aiSuspicion[aiId] = 0;
      room.aiStrategy[aiId] = "build_trust";
      room.aiPersona[aiId] = forcedPersona ?? pickAIPersona();
      room.aiBusy[aiId] = false;
      room.scores[aiId] = room.scores[aiId] ?? 0;
      const obj = assignAIObjective(room, aiId, name);
      room.aiObjectives.push(obj);
      const insertAt = Math.floor(Math.random() * (room.players.length + 1));
      room.players.splice(insertAt, 0, {
        id: aiId,
        name,
        isAI: true,
        ready: true,
        connected: true,
        eliminated: false,
        role: "player",
        specialRole: "none",
        powerUsed: false,
        whisperBudget: 2,
        appearance:
          existingLobbyAI?.appearance ??
          randomAppearance(
            room.players.map((p) => appearanceKey(p.appearance)),
          ),
        bellUsed: false,
        completedErrands: [],
      });
    }

    room.startedAt = Date.now();
    if (room.experience === "chat") {
      ctx.startMeeting(
        room,
        "host",
        "Chat Mode started — you can switch to 3D Manor anytime with all chat preserved.",
      );
    } else {
      ctx.startIntro(room);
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
    ctx.world.spawnAll(room, "foyer");
    ctx.emitRoom(room);
    ctx.emitWorldSnapshots(room);
  });

  socket.on("disconnect", () => {
    ctx.clearSocketRateLimit(socket.id);
    const session = ctx.playerBySocket.get(socket.id);
    if (!session) return;
    ctx.playerBySocket.delete(socket.id);

    const room = ctx.store.get(session.code);
    if (!room) return;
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
