import {
  boardPinSchema,
  boardReactSchema,
  chatSendSchema,
  sideOpContradictionSchema,
  sideOpMemorySchema,
  typingSchema,
} from "@unmasked/shared";
import { generateId } from "../game/phases.js";
import { shouldBotReply } from "../ai/provider.js";
import type { ServerContext, TypedSocket } from "./context.js";

export function registerChatHandlers(ctx: ServerContext, socket: TypedSocket): void {
  socket.on("chat:send", (raw) => {
    const parsed = chatSendSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || (room.phase !== "roam" && room.phase !== "discussion" && room.phase !== "defense")) return;

    const player = room.players.find((p) => p.id === session.playerId);
    if (!player || player.eliminated || player.role !== "player") {
      socket.emit("room:error", { message: "Spectators cannot send messages" });
      return;
    }

    if (player.mutedUntil && player.mutedUntil > Date.now()) {
      const secs = Math.ceil((player.mutedUntil - Date.now()) / 1000);
      socket.emit("room:error", { message: `You are silenced for ${secs}s` });
      return;
    }

    if (room.phase === "defense" && room.defenseSpeakerId !== player.id) {
      socket.emit("room:error", {
        message: "Only the player on the defense stand can speak right now",
      });
      return;
    }

    if (!ctx.checkChatRateLimit(socket.id)) {
      socket.emit("room:error", {
        message: "Slow down — max 5 messages every 10 seconds",
      });
      return;
    }

    room.messages.push({
      id: generateId("m_"),
      playerId: player.id,
      name: player.name,
      text: parsed.data.text,
      at: Date.now(),
      isAI: false,
      stance: parsed.data.stance,
      isDefense: room.phase === "defense",
    });
    room.lastActiveAt = Date.now();
    ctx.emitTyping(room.code, player.id, false);
    ctx.emitRoom(room);

    if (room.phase === "defense") return;

    // Choose at most one idle active AI to respond
    const activeBots = room.players.filter(
      (p) =>
        p.isAI &&
        !p.eliminated &&
        !room.aiBusy[p.id] &&
        !(p.mutedUntil && p.mutedUntil > Date.now()),
    );
    const matchingBot =
      activeBots.find((b) =>
        parsed.data.text.toLowerCase().includes(b.name.toLowerCase()),
      ) ??
      activeBots.find((b) => {
        const pointedAt = Object.values(room.points).filter(
          (id) => id === b.id,
        ).length;
        return shouldBotReply(
          b.name,
          parsed.data.text,
          room.difficulty,
          pointedAt,
        );
      });

    if (matchingBot) {
      void ctx.runBotReply(room, matchingBot.id, parsed.data.text);
    }
  });

  socket.on("player:typing", (raw) => {
    const parsed = typingSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || (room.phase !== "roam" && room.phase !== "discussion" && room.phase !== "defense")) return;
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player || player.eliminated || player.role !== "player") return;
    if (player.mutedUntil && player.mutedUntil > Date.now()) return;
    ctx.emitTyping(room.code, player.id, parsed.data.typing);
  });

  socket.on("board:pin", (raw) => {
    const parsed = boardPinSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || !room.messages.some((m) => m.id === parsed.data.messageId)) return;

    if (room.pins.includes(parsed.data.messageId)) {
      room.pins = room.pins.filter((id) => id !== parsed.data.messageId);
    } else {
      room.pins.push(parsed.data.messageId);
    }
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);
  });

  socket.on("board:react", (raw) => {
    const parsed = boardReactSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || !room.messages.some((m) => m.id === parsed.data.messageId)) return;

    const msgReactions = room.reactions[parsed.data.messageId] ?? {};
    const users = msgReactions[parsed.data.emoji] ?? [];
    if (users.includes(session.playerId)) {
      msgReactions[parsed.data.emoji] = users.filter((id) => id !== session.playerId);
      if (msgReactions[parsed.data.emoji].length === 0) {
        delete msgReactions[parsed.data.emoji];
      }
    } else {
      msgReactions[parsed.data.emoji] = [...users, session.playerId];
    }
    room.reactions[parsed.data.messageId] = msgReactions;
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);
  });

  socket.on("sideop:memory", (raw, ack) => {
    const parsed = sideOpMemorySchema.safeParse(raw);
    if (!parsed.success) {
      ack({ ok: false, message: "Enter a short recall of an earlier claim." });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack({ ok: false, message: "Not in this room." });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.messages.length === 0) {
      ack({ ok: false, message: "No statements in the transcript yet." });
      return;
    }
    const words = parsed.data.answer
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-z0-9]/g, ""))
      .filter((w) => w.length >= 4);
    const match = [...room.messages]
      .reverse()
      .find(
        (m) =>
          m.playerId !== "system" &&
          words.some((w) => m.text.toLowerCase().includes(w)),
      );
    ack(
      match
        ? {
            ok: true,
            message: `MATCH FOUND · ${match.name.toUpperCase()} SAID: "${match.text.slice(0, 90)}"`,
          }
        : {
            ok: false,
            message: "NO DIRECT MATCH · CHECK THE TRANSCRIPT OR ASK THEM TO CLARIFY",
          },
    );
  });

  socket.on("sideop:contradiction", (raw, ack) => {
    const parsed = sideOpContradictionSchema.safeParse(raw);
    if (!parsed.success) {
      ack({ ok: false, message: "Invalid room." });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack({ ok: false, message: "Not in this room." });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room) {
      ack({ ok: false, message: "Room not found." });
      return;
    }
    const recent = [...room.messages]
      .reverse()
      .find((m) => m.playerId !== session.playerId && m.playerId !== "system");
    if (!recent) {
      ack({ ok: false, message: "No other player statements to scan yet." });
      return;
    }
    ack({
      ok: true,
      message: `Suggested prompt: You said "${recent.text.slice(0, 100)}" — what would change your mind?`,
    });
  });
}
