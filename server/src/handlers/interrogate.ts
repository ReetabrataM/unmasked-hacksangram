import { interrogateAnswerSchema, interrogateSchema } from "@unmasked/shared";
import { generateId } from "../game/phases.js";
import { INTERROGATION_TIMEOUT_MS } from "../game/timers.js";
import type { ServerContext, TypedSocket } from "./context.js";

export function registerInterrogateHandlers(
  ctx: ServerContext,
  socket: TypedSocket,
): void {
  socket.on("game:interrogate", (raw) => {
    const parsed = interrogateSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || (room.phase !== "roam" && room.phase !== "discussion")) return;

    const from = room.players.find((p) => p.id === session.playerId);
    const target = room.players.find(
      (p) => p.id === parsed.data.targetId && !p.eliminated && p.role === "player",
    );
    if (!from || from.eliminated || from.role !== "player") return;
    if (!target || target.id === from.id) return;

    const now = Date.now();
    const interrogation = {
      id: generateId("q_"),
      fromId: from.id,
      fromName: from.name,
      targetId: target.id,
      text: parsed.data.text,
      answered: false,
      createdAt: now,
      expiresAt: now + INTERROGATION_TIMEOUT_MS,
    };
    room.interrogations.push(interrogation);

    room.messages.push({
      id: generateId("m_"),
      playerId: from.id,
      name: from.name,
      text: `@${target.name}: ${parsed.data.text}`,
      at: now,
      isAI: false,
    });
    room.lastActiveAt = now;
    ctx.emitRoom(room);

    ctx.timers.scheduleInterrogation(
      interrogation.id,
      INTERROGATION_TIMEOUT_MS,
      () => {
        const live = ctx.store.get(room.code);
        if (!live || (live.phase !== "roam" && live.phase !== "discussion")) return;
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
        live.lastActiveAt = Date.now();
        ctx.emitRoom(live);
      },
    );

    if (target.isAI) {
      void ctx.runBotReply(
        room,
        target.id,
        `${from.name} directly asks you: ${parsed.data.text}`,
        {
          onPosted: () => {
            interrogation.answered = true;
            ctx.timers.clearInterrogation(interrogation.id);
          },
        },
      );
    } else {
      ctx.emitToPlayer(target.id, "interrogate:prompt", interrogation);
      ctx.emitRoom(room);
    }
  });

  socket.on("game:interrogateAnswer", (raw) => {
    const parsed = interrogateAnswerSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || (room.phase !== "roam" && room.phase !== "discussion")) return;

    const q = room.interrogations.find(
      (x) =>
        x.id === parsed.data.interrogationId &&
        x.targetId === session.playerId &&
        !x.answered,
    );
    if (!q) return;

    const target = room.players.find((p) => p.id === session.playerId);
    if (!target || target.eliminated || target.role !== "player") return;

    q.answered = true;
    ctx.timers.clearInterrogation(q.id);
    room.messages.push({
      id: generateId("m_"),
      playerId: target.id,
      name: target.name,
      text: parsed.data.text,
      at: Date.now(),
      isAI: false,
    });
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);
  });
}
