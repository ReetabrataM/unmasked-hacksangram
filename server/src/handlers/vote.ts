import { beginVoteSchema, voteSchema } from "@unmasked/shared";
import { isVotingComplete, validateVote } from "../game/voting.js";
import type { ServerContext, TypedSocket } from "./context.js";

export function registerVoteHandlers(ctx: ServerContext, socket: TypedSocket): void {
  socket.on("game:beginVote", (raw) => {
    const parsed = beginVoteSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room || (room.phase !== "roam" && room.phase !== "discussion" && room.phase !== "defense")) return;
    if (room.phase === "roam") {
      ctx.startMeeting(
        room,
        "host",
        session.playerId === room.hostId
          ? "The host called everyone to the Table."
          : "A player requested a vote. Everyone gather at the Table.",
      );
    } else if (room.phase === "discussion") {
      ctx.startDefenseOrVoting(room);
    } else {
      ctx.advanceToVoting(room);
    }
  });

  socket.on("game:vote", (raw) => {
    const parsed = voteSchema.safeParse(raw);
    if (!parsed.success) return;
    const session = ctx.getPlayerSession(socket);
    if (!session || session.code !== parsed.data.code) return;
    const room = ctx.store.get(parsed.data.code);
    if (!room) return;

    const validation = validateVote(room, session.playerId, parsed.data.targetId);
    if (!validation.ok) {
      socket.emit("room:error", { message: validation.error });
      return;
    }

    room.votes[session.playerId] = parsed.data.targetId;
    room.lastActiveAt = Date.now();
    ctx.emitRoom(room);

    if (isVotingComplete(room)) {
      ctx.finalizeVoting(room);
    }
  });
}
