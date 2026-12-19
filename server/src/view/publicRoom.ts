import type { PublicRoom, Room } from "@unmasked/shared";

/**
 * Strict allow-list projection of internal Room state for a specific viewer.
 * Private fields (isAI, aiId, aiIds, aiSuspicion, aiStrategy, aiPersona, aiBusy,
 * player tokens, and other players' votes) are omitted until phase === "reveal".
 */
export function publicRoom(r: Room, viewerId: string): PublicRoom {
  const reveal = r.phase === "reveal";
  const pendingInterrogation =
    r.interrogations.find(
      (q) => !q.answered && q.targetId === viewerId && q.expiresAt > Date.now(),
    ) ?? null;

  const result: PublicRoom = {
    code: r.code,
    topic: r.topic,
    topicCategory: r.topicCategory,
    phase: r.phase,
    round: r.round,
    hostId: r.hostId,
    players: r.players.map((p) => {
      const player: PublicRoom["players"][number] = {
        id: p.id,
        name: p.name,
        ready: p.ready,
        connected: p.connected,
        eliminated: p.eliminated,
        role: p.role,
      };
      if (r.phase === "voting") {
        player.hasVoted = p.id in r.votes;
      }
      if (reveal) {
        player.isAI = p.isAI;
      }
      return player;
    }),
    messages: r.messages.map(({ id, playerId, name, text, at }) => ({
      id,
      playerId,
      name,
      text,
      at,
    })),
    myVote: r.votes[viewerId],
    runoffIds: r.runoffIds,
    pins: [...r.pins],
    reactions: structuredClone(r.reactions),
    scores: { ...r.scores },
    pendingInterrogation,
    startedAt: r.startedAt,
    phaseEndsAt: r.phaseEndsAt,
  };

  if (reveal) {
    result.votes = { ...r.votes };
    result.aiIds = [...r.aiIds];
    result.aiId = r.aiIds[0];
    result.difficulty = r.difficulty;
    result.aiCount = r.aiCount;
    result.outcome = r.outcome;
  }

  return result;
}
