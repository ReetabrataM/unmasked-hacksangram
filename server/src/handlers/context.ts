import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  Room,
  ServerToClientEvents,
} from "@unmasked/shared";
import type { RoomStore } from "../store/RoomStore.js";
import { publicRoom } from "../view/publicRoom.js";
import {
  aiChain,
  computeReplyDelayMs,
} from "../ai/provider.js";
import { generateId, transitionPhase } from "../game/phases.js";
import { applyScores, resolveVotes } from "../game/voting.js";
import {
  DISCUSSION_DURATION_MS,
  RUNOFF_DURATION_MS,
  VOTING_DURATION_MS,
  type RoomTimers,
} from "../game/timers.js";
import { recordMatchHistory } from "../history.js";

export type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const CHAT_RATE_LIMIT_MAX = 5;
const CHAT_RATE_LIMIT_WINDOW_MS = 10_000;

export class ServerContext {
  readonly socketByPlayer = new Map<string, string>();
  readonly playerBySocket = new Map<string, { code: string; playerId: string }>();
  private readonly chatTimestamps = new Map<string, number[]>();

  constructor(
    readonly io: TypedIO,
    readonly store: RoomStore,
    readonly timers: RoomTimers,
  ) {}

  getPlayerSession(socket: TypedSocket): { code: string; playerId: string } | undefined {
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

  async runBotReply(
    room: Room,
    botId: string,
    latestOverride?: string,
    onPosted?: (text: string) => void,
  ): Promise<void> {
    if (room.phase !== "discussion") return;
    const bot = room.players.find((p) => p.id === botId && p.isAI && !p.eliminated);
    if (!bot || room.aiBusy[botId]) return;

    room.aiBusy[botId] = true;
    const transcript = room.messages
      .slice(-24)
      .map((m) => `${m.name}: ${m.text}`)
      .join("\n");
    const lastMsg = room.messages[room.messages.length - 1];
    const latestMessage =
      latestOverride || lastMsg?.text || "Open the discussion with a short take.";
    const recentHumanMessages = room.messages
      .filter((m) => !m.isAI)
      .slice(-6)
      .map((m) => m.text);
    const recentAIMessages = room.messages
      .filter((m) => m.playerId === bot.id)
      .slice(-5)
      .map((m) => m.text);

    this.emitTyping(room.code, bot.id, true);

    try {
      const result = await aiChain.reply({
        name: bot.name,
        topic: room.topic,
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

      const delayMs = computeReplyDelayMs(result.reply);
      await new Promise((r) => setTimeout(r, delayMs));

      // Guard if phase changed or room was deleted/reset during delay
      const live = this.store.get(room.code);
      if (!live || live.phase !== "discussion" || !live.players.some((p) => p.id === bot.id && !p.eliminated)) {
        return;
      }

      live.aiSuspicion[bot.id] = result.suspicion;
      live.aiStrategy[bot.id] = result.strategy;
      live.messages.push({
        id: generateId("m_"),
        playerId: bot.id,
        name: bot.name,
        text: result.reply,
        at: Date.now(),
        isAI: true,
      });
      live.lastActiveAt = Date.now();
      onPosted?.(result.reply);
      this.emitRoom(live);
    } catch (error) {
      console.error("[botReply] Failed:", error);
    } finally {
      room.aiBusy[botId] = false;
      this.emitTyping(room.code, bot.id, false);
    }
  }

  advanceToVoting(room: Room): void {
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
      const eliminated = room.players.find((p) => p.id === resolution.eliminatedId);
      if (eliminated) {
        eliminated.eliminated = true;
        eliminated.role = "spectator";
      }
      room.messages.push({
        id: generateId("m_"),
        playerId: "system",
        name: "SYSTEM",
        text: `${eliminated?.name ?? "A player"} was voted out. Round ${room.round + 1} begins.`,
        at: Date.now(),
      });
      room.round += 1;
      room.votes = {};
      room.runoffIds = null;
      room.runoffUsed = false;
      transitionPhase(room, "discussion", DISCUSSION_DURATION_MS);
      this.timers.schedulePhase(room.code, DISCUSSION_DURATION_MS, () => {
        const live = this.store.get(room.code);
        if (live && live.phase === "discussion") {
          this.advanceToVoting(live);
        }
      });
      this.emitRoom(room);
      return;
    }

    // Reveal
    if (resolution.outcome.eliminatedId) {
      const elim = room.players.find((p) => p.id === resolution.outcome.eliminatedId);
      if (elim) elim.eliminated = true;
    }
    room.outcome = resolution.outcome;
    applyScores(room, resolution.outcome);
    transitionPhase(room, "reveal");
    this.emitRoom(room);
    void recordMatchHistory(room);
  }
}
