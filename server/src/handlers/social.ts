import {
  pointSchema,
  powerUseSchema,
  whisperSendSchema,
} from "@unmasked/shared";
import { generateId } from "../game/phases.js";
import {
  POINT_COOLDOWN_MS,
  SILENCE_DURATION_MS,
  SPOTLIGHT_DURATION_MS,
} from "../game/timers.js";
import type { ServerContext, TypedSocket } from "./context.js";

export function registerSocialHandlers(
  ctx: ServerContext,
  socket: TypedSocket,
): void {
  // Live accusation pointing with short cooldown
  socket.on("game:point", (raw) => {
    const parsed = pointSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "discussion") return;

    const actor = room.players.find((p) => p.id === session.playerId);
    const target = room.players.find(
      (p) => p.id === parsed.data.targetId && !p.eliminated && p.role === "player",
    );
    if (!actor || actor.eliminated || actor.role !== "player") return;
    if (!target || target.id === actor.id) return;

    const now = Date.now();
    const lastPointAt = room.pointCooldowns[actor.id] ?? 0;
    if (now - lastPointAt < POINT_COOLDOWN_MS) {
      const wait = Math.ceil((POINT_COOLDOWN_MS - (now - lastPointAt)) / 1000);
      socket.emit("room:error", {
        message: `Wait ${wait}s before pointing again`,
      });
      return;
    }

    if (room.points[actor.id] === target.id) {
      delete room.points[actor.id];
    } else {
      room.points[actor.id] = target.id;
    }
    room.pointCooldowns[actor.id] = now;
    room.lastActiveAt = now;
    ctx.emitRoom(room);

    // If pointed at an idle AI, trigger a defensive reply occasionally
    if (target.isAI && room.points[actor.id] === target.id && !room.aiBusy[target.id]) {
      void ctx.runBotReply(
        room,
        target.id,
        `${actor.name} just pointed at you as suspicious in front of everyone!`,
      );
    }
  });

  // Private whispers with 2-per-match budget
  socket.on("game:whisper", (raw, ack) => {
    const parsed = whisperSendSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid whisper message" });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack?.({ ok: false, error: "Not in this room" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room || (room.phase !== "roam" && room.phase !== "discussion" && room.phase !== "defense")) {
      ack?.({ ok: false, error: "Whispers are only open during roaming or meetings" });
      return;
    }

    const from = room.players.find((p) => p.id === session.playerId);
    const to = room.players.find(
      (p) => p.id === parsed.data.targetId && !p.eliminated && p.role === "player",
    );
    if (!from || from.eliminated || from.role !== "player") {
      ack?.({ ok: false, error: "Spectators cannot whisper" });
      return;
    }
    if (!to || to.id === from.id) {
      ack?.({ ok: false, error: "Invalid whisper target" });
      return;
    }
    if (from.whisperBudget <= 0) {
      ack?.({ ok: false, error: "Whisper budget exhausted (2/2 used)" });
      return;
    }

    from.whisperBudget -= 1;
    const whisper = {
      id: generateId("w_"),
      fromId: from.id,
      fromName: from.name,
      toId: to.id,
      toName: to.name,
      text: parsed.data.text,
      at: Date.now(),
    };
    room.whispers.push(whisper);
    room.lastActiveAt = Date.now();
    ctx.emitToPlayer(to.id, "whisper:incoming", whisper);
    ctx.emitRoom(room);
    ack?.({ ok: true, whisper });

    // AI can reply privately if whispered and still has budget
    if (to.isAI && to.whisperBudget > 0 && !room.aiBusy[to.id]) {
      to.whisperBudget -= 1;
      void ctx.runBotReply(room, to.id, parsed.data.text, {
        isWhisperReply: true,
        whisperFromId: from.id,
        whisperFromName: from.name,
      });
    }
  });

  // One-time role powers: Detective, Silencer, Spotlight
  socket.on("game:usePower", (raw, ack) => {
    const parsed = powerUseSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid power request" });
      return;
    }
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) {
      ack?.({ ok: false, error: "Not in this room" });
      return;
    }
    const room = ctx.store.get(parsed.data.code);
    if (!room || room.phase !== "discussion") {
      ack?.({ ok: false, error: "Powers can only be used during discussion" });
      return;
    }

    const actor = room.players.find((p) => p.id === session.playerId);
    const target = room.players.find(
      (p) => p.id === parsed.data.targetId && !p.eliminated && p.role === "player",
    );
    if (!actor || actor.eliminated || actor.role !== "player") {
      ack?.({ ok: false, error: "Cannot use power right now" });
      return;
    }
    if (actor.powerUsed) {
      ack?.({ ok: false, error: "Power already used this match" });
      return;
    }
    if (!target || target.id === actor.id) {
      ack?.({ ok: false, error: "Choose another active player" });
      return;
    }

    if (actor.specialRole === "detective") {
      actor.powerUsed = true;
      const result = {
        type: "detective" as const,
        targetId: target.id,
        targetName: target.name,
        isHuman: !target.isAI,
        message: target.isAI
          ? `SCAN RESULT: ${target.name} is NOT human — synthetic signature detected.`
          : `SCAN RESULT: ${target.name} verified HUMAN.`,
      };
      ctx.emitToPlayer(actor.id, "power:result", result);
      ctx.emitRoom(room);
      ack?.({ ok: true, result });
      return;
    }

    if (actor.specialRole === "silencer") {
      actor.powerUsed = true;
      target.mutedUntil = Date.now() + SILENCE_DURATION_MS;
      room.messages.push({
        id: generateId("m_"),
        playerId: "system",
        name: "SYSTEM",
        text: `SILENCER ACTIVE: ${target.name} is muted for 30 seconds.`,
        at: Date.now(),
      });
      const result = {
        type: "silencer" as const,
        targetId: target.id,
        targetName: target.name,
        message: `${target.name} has been silenced for 30s.`,
      };
      ctx.emitToPlayer(actor.id, "power:result", result);
      ctx.emitRoom(room);
      ack?.({ ok: true, result });
      return;
    }

    if (actor.specialRole === "spotlight") {
      actor.powerUsed = true;
      const promptText =
        parsed.data.text?.trim() ||
        "Answer right now: who at this table do you trust least and why?";
      const now = Date.now();
      const interrogation = {
        id: generateId("q_"),
        fromId: actor.id,
        fromName: actor.name,
        targetId: target.id,
        text: promptText,
        answered: false,
        createdAt: now,
        expiresAt: now + SPOTLIGHT_DURATION_MS,
        isSpotlight: true,
      };
      room.interrogations.push(interrogation);
      room.messages.push({
        id: generateId("m_"),
        playerId: "system",
        name: "SYSTEM",
        text: `SPOTLIGHT ON ${target.name.toUpperCase()}: "${promptText}" (20s to respond)`,
        at: now,
      });

      ctx.timers.scheduleInterrogation(
        interrogation.id,
        SPOTLIGHT_DURATION_MS,
        () => {
          const live = ctx.store.get(room.code);
          if (!live || live.phase !== "discussion") return;
          const q = live.interrogations.find((x) => x.id === interrogation.id);
          if (!q || q.answered) return;
          q.answered = true;
          live.messages.push({
            id: generateId("m_"),
            playerId: target.id,
            name: target.name,
            text: "[no answer]",
            at: Date.now(),
          });
          ctx.emitRoom(live);
        },
      );

      if (target.isAI) {
        void ctx.runBotReply(
          room,
          target.id,
          `SPOTLIGHT QUESTION (${actor.name} forced you to answer publicly): ${promptText}`,
          {
            onPosted: () => {
              interrogation.answered = true;
              ctx.timers.clearInterrogation(interrogation.id);
            },
          },
        );
      } else {
        ctx.emitToPlayer(target.id, "interrogate:prompt", interrogation);
      }

      const result = {
        type: "spotlight" as const,
        targetId: target.id,
        targetName: target.name,
        message: `Spotlight locked onto ${target.name} for 20s.`,
      };
      ctx.emitToPlayer(actor.id, "power:result", result);
      ctx.emitRoom(room);
      ack?.({ ok: true, result });
      return;
    }

    ack?.({ ok: false, error: "Your role does not have an active power" });
  });
}
