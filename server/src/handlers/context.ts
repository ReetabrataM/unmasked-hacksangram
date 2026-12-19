import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  Room,
  ServerToClientEvents,
} from "@unmasked/shared";
import type { RoomStore } from "../store/RoomStore.js";
import { publicRoom } from "../view/publicRoom.js";
import { aiChain, computeReplyDelayMs } from "../ai/provider.js";
import {
  generateId,
  selectDefenseQueue,
  transitionPhase,
} from "../game/phases.js";
import { evaluateAIObjectives } from "../game/objectives.js";
import { applyScores, resolveVotes } from "../game/voting.js";
import {
  DEFENSE_DURATION_MS,
  DISCUSSION_DURATION_MS,
  RUNOFF_DURATION_MS,
  VOTING_DURATION_MS,
  type RoomTimers,
} from "../game/timers.js";
import { recordMatchHistory } from "../history.js";
import { nextRoundFormat, pickPromptForFormat } from "../topics.js";
import { recordDailyResult, todayDateKey } from "../daily.js";

export type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const CHAT_RATE_LIMIT_MAX = 5;
const CHAT_RATE_LIMIT_WINDOW_MS = 10_000;

export class ServerContext {
  readonly socketByPlayer = new Map<string, string>();
  readonly playerBySocket = new Map<
    string,
    { code: string; playerId: string }
  >();
  private readonly chatTimestamps = new Map<string, number[]>();

  constructor(
    readonly io: TypedIO,
    readonly store: RoomStore,
    readonly timers: RoomTimers,
  ) {}

  getPlayerSession(
    socket: TypedSocket,
  ): { code: string; playerId: string } | undefined {
    return this.playerBySocket.get(socket.id);
  }

  bindSocket(socket: TypedSocket, code: string, playerId: string): void {
    const prevSocketId = this.socketByPlayer.get(playerId);
    if (prevSocketId && prevSocketId !== socket.id) {
      this.playerBySocket.delete(prevSocketId);
    }
    this.socketByPlayer.set(playerId, socket.id);
    this.playerBySocket.set(socket.id, { code, playerId });
    socket.join(code);
  }

  emitToPlayer<E extends keyof ServerToClientEvents>(
    playerId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    const socketId = this.socketByPlayer.get(playerId);
    if (!socketId) return;
    this.io.to(socketId).emit(event, ...args);
  }

  emitRoom(room: Room): void {
    for (const p of room.players) {
      if (p.isAI) continue;
      this.emitToPlayer(p.id, "room:state", publicRoom(room, p.id));
    }
  }

  emitTyping(roomCode: string, playerId: string, typing: boolean): void {
    this.io.to(roomCode).emit("player:typing", { playerId, typing });
  }

  checkChatRateLimit(socketId: string, now = Date.now()): boolean {
    const prev = this.chatTimestamps.get(socketId) ?? [];
    const recent = prev.filter((t) => now - t < CHAT_RATE_LIMIT_WINDOW_MS);
    if (recent.length >= CHAT_RATE_LIMIT_MAX) {
      this.chatTimestamps.set(socketId, recent);
      return false;
    }
    recent.push(now);
    this.chatTimestamps.set(socketId, recent);
    return true;
  }

  clearSocketRateLimit(socketId: string): void {
    this.chatTimestamps.delete(socketId);
  }

  private pointedSummary(room: Room): string {
    const counts = new Map<string, number>();
    for (const targetId of Object.values(room.points)) {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
    const parts: string[] = [];
    for (const [id, count] of counts.entries()) {
      const name = room.players.find((p) => p.id === id)?.name;
      if (name && count > 0) parts.push(`${name}: ${count} point(s)`);
    }
    return parts.length > 0 ? parts.join(", ") : "none";
  }

  async runBotReply(
    room: Room,
    botId: string,
    latestOverride?: string,
    options?: {
      isDefense?: boolean;
      isWhisperReply?: boolean;
      whisperFromId?: string;
      whisperFromName?: string;
      onPosted?: (text: string) => void;
    },
  ): Promise<void> {
    const isDefense = Boolean(options?.isDefense);
    const isWhisper = Boolean(options?.isWhisperReply);
    if (!isDefense && room.phase !== "discussion") return;
    if (isDefense && room.phase !== "defense") return;

    const bot = room.players.find(
      (p) => p.id === botId && p.isAI && !p.eliminated,
    );
    if (!bot || room.aiBusy[botId]) return;
    if (!isWhisper && bot.mutedUntil && bot.mutedUntil > Date.now()) return;

    const objective = room.aiObjectives.find((o) => o.botId === botId);
    // Honor stay_quiet_early objective for unprompted early chat
    if (
      !isDefense &&
      !isWhisper &&
      !latestOverride &&
      objective?.type === "stay_quiet_early" &&
      room.startedAt &&
      Date.now() - room.startedAt < 30_000
    ) {
      return;
    }

    room.aiBusy[botId] = true;
    const transcript = room.messages
      .slice(-24)
      .map((m) => `${m.name}: ${m.text}`)
      .join("\n");
    const lastMsg = room.messages[room.messages.length - 1];
    const latestMessage =
      latestOverride ||
      lastMsg?.text ||
      "Open the discussion with a short take.";
    const recentHumanMessages = room.messages
      .filter((m) => !m.isAI && m.playerId !== "system")
      .slice(-6)
      .map((m) => m.text);
    const recentAIMessages = room.messages
      .filter((m) => m.playerId === bot.id)
      .slice(-5)
      .map((m) => m.text);
    const mimicSamples = room.mimicTargetId
      ? room.messages
          .filter((m) => m.playerId === room.mimicTargetId)
          .slice(-4)
          .map((m) => m.text)
      : [];
    const pointedAtMe = Object.values(room.points).filter(
      (id) => id === bot.id,
    ).length;

    if (!isWhisper) this.emitTyping(room.code, bot.id, true);

    try {
      const result = await aiChain.reply({
        name: bot.name,
        topic: room.topic,
        mode: room.mode,
        secretWord: room.mode === "undercover" ? room.aiWord : undefined,
        language: room.language,
        roundFormat: room.roundFormat,
        objective,
        pointedAtMe,
        pointedSummary: this.pointedSummary(room),
        isDefense,
        isWhisperReply: isWhisper,
        whisperFromName: options?.whisperFromName,
        mimicSamples,
        transcript,
        latestMessage,
        recentHumanMessages,
        recentAIMessages,
        players: room.players.filter((p) => !p.eliminated).map((p) => p.name),
        suspicion: room.aiSuspicion[bot.id] ?? 0,
        priorStrategy: room.aiStrategy[bot.id] ?? "build_trust",
        persona: room.aiPersona[bot.id] ?? "chatty",
        difficulty: room.difficulty,
      });

      const delayMs = isDefense
        ? Math.min(3200, computeReplyDelayMs(result.reply))
        : computeReplyDelayMs(result.reply);
      await new Promise((r) => setTimeout(r, delayMs));

      const live = this.store.get(room.code);
      if (!live) return;
      if (!isDefense && live.phase !== "discussion") return;
      if (isDefense && (live.phase !== "defense" || live.defenseSpeakerId !== bot.id)) return;
      if (!live.players.some((p) => p.id === bot.id && !p.eliminated)) return;

      const prevSusp = live.aiSuspicion[bot.id] ?? 0;
      live.aiSuspicion[bot.id] = result.suspicion;
      live.aiStrategy[bot.id] = result.strategy;

      if (isWhisper && options?.whisperFromId && options.whisperFromName) {
        const w = {
          id: generateId("w_"),
          fromId: bot.id,
          fromName: bot.name,
          toId: options.whisperFromId,
          toName: options.whisperFromName,
          text: result.reply,
          at: Date.now(),
        };
        live.whispers.push(w);
        this.emitToPlayer(options.whisperFromId, "whisper:incoming", w);
        this.emitRoom(live);
        return;
      }

      const msgId = generateId("m_");
      live.messages.push({
        id: msgId,
        playerId: bot.id,
        name: bot.name,
        text: result.reply,
        at: Date.now(),
        isAI: true,
        isDefense,
      });

      // Record suspicion timeline snapshot for post-match replay
      const delta = result.suspicion - prevSusp;
      live.aiTimeline.push({
        id: generateId("t_"),
        messageId: msgId,
        botId: bot.id,
        botName: bot.name,
        at: Date.now(),
        suspicion: result.suspicion,
        strategy: result.strategy,
        excerpt: result.reply.slice(0, 80),
        closestCall: result.suspicion >= 65 || delta >= 18 || pointedAtMe > 0,
      });

      live.lastActiveAt = Date.now();
      options?.onPosted?.(result.reply);
      this.emitRoom(live);
    } catch (error) {
      console.error("[botReply] Failed:", error);
    } finally {
      room.aiBusy[botId] = false;
      if (!isWhisper) this.emitTyping(room.code, bot.id, false);
    }
  }

  startDefenseOrVoting(room: Room): void {
    this.timers.clearPhase(room.code);
    if (room.enableDefense) {
      const queue = selectDefenseQueue(room);
      if (queue.length >= 2) {
        room.defenseQueue = queue;
        room.defenseSpeakerId = null;
        this.advanceDefenseSpeaker(room);
        return;
      }
    }
    this.advanceToVoting(room);
  }

  advanceDefenseSpeaker(room: Room): void {
    this.timers.clearPhase(room.code);
    const nextSpeakerId = room.defenseQueue.shift();
    if (!nextSpeakerId) {
      room.defenseSpeakerId = null;
      this.advanceToVoting(room);
      return;
    }

    room.defenseSpeakerId = nextSpeakerId;
    const speaker = room.players.find((p) => p.id === nextSpeakerId);
    transitionPhase(room, "defense", DEFENSE_DURATION_MS);
    room.messages.push({
      id: generateId("m_"),
      playerId: "system",
      name: "SYSTEM",
      text: `DEFENSE STAND: ${speaker?.name ?? "Suspect"} has 20s to defend themselves.`,
      at: Date.now(),
    });
    this.timers.schedulePhase(room.code, DEFENSE_DURATION_MS, () => {
      const live = this.store.get(room.code);
      if (live && live.phase === "defense") {
        this.advanceDefenseSpeaker(live);
      }
    });
    this.emitRoom(room);

    if (speaker?.isAI) {
      void this.runBotReply(
        room,
        speaker.id,
        "You are on the defense stand right now! Convince the room not to vote you out.",
        { isDefense: true },
      );
    }
  }

  advanceToVoting(room: Room): void {
    room.defenseQueue = [];
    room.defenseSpeakerId = null;
    if (!transitionPhase(room, "voting", VOTING_DURATION_MS)) return;
    room.votes = {};
    room.runoffIds = null;
    room.runoffUsed = false;
    this.timers.schedulePhase(room.code, VOTING_DURATION_MS, () => {
      const live = this.store.get(room.code);
      if (live && live.phase === "voting") {
        this.finalizeVoting(live);
      }
    });
    this.emitRoom(room);
  }

  finalizeVoting(room: Room): void {
    this.timers.clearPhase(room.code);
    const resolution = resolveVotes(room);

    if (resolution.type === "runoff") {
      room.runoffUsed = true;
      room.runoffIds = resolution.tiedIds;
      room.votes = {};
      room.phaseEndsAt = Date.now() + RUNOFF_DURATION_MS;
      room.lastActiveAt = Date.now();
      this.timers.schedulePhase(room.code, RUNOFF_DURATION_MS, () => {
        const live = this.store.get(room.code);
        if (live && live.phase === "voting") {
          this.finalizeVoting(live);
        }
      });
      this.emitRoom(room);
      return;
    }

    if (resolution.type === "continue_round") {
      const eliminated = room.players.find(
        (p) => p.id === resolution.eliminatedId,
      );
      if (eliminated) {
        eliminated.eliminated = true;
        eliminated.role = "spectator";
      }
      room.round += 1;
      if (room.rotateRounds) {
        room.roundFormat = nextRoundFormat(room.roundFormat);
        const prompt = pickPromptForFormat(room.roundFormat, room.topic);
        room.topic = prompt.topic;
        room.storyStarter = prompt.storyStarter;
      }
      room.messages.push({
        id: generateId("m_"),
        playerId: "system",
        name: "SYSTEM",
        text: `${eliminated?.name ?? "A player"} was voted out. Round ${room.round} begins (${room.roundFormat.replace("_", " ").toUpperCase()}).`,
        at: Date.now(),
      });
      room.votes = {};
      room.points = {};
      room.runoffIds = null;
      room.runoffUsed = false;
      room.defenseQueue = [];
      room.defenseSpeakerId = null;
      transitionPhase(room, "discussion", DISCUSSION_DURATION_MS);
      this.timers.schedulePhase(room.code, DISCUSSION_DURATION_MS, () => {
        const live = this.store.get(room.code);
        if (live && live.phase === "discussion") {
          this.startDefenseOrVoting(live);
        }
      });
      this.emitRoom(room);
      return;
    }

    // Reveal
    if (resolution.outcome.eliminatedId) {
      const elim = room.players.find(
        (p) => p.id === resolution.outcome.eliminatedId,
      );
      if (elim) elim.eliminated = true;
    }
    room.outcome = resolution.outcome;
    evaluateAIObjectives(room);
    applyScores(room, resolution.outcome);
    transitionPhase(room, "reveal");
    this.emitRoom(room);
    void recordMatchHistory(room);

    if (room.isDailyChallenge) {
      const dateKey = room.dailyDate ?? todayDateKey();
      for (const p of room.players) {
        if (p.isAI) continue;
        recordDailyResult({
          name: p.name,
          score: room.scores[p.id] ?? 0,
          streak: resolution.outcome.humansWin ? 1 : 0,
          date: dateKey,
          won: resolution.outcome.humansWin,
        });
      }
    }
  }
}
