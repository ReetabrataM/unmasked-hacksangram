import type { Outcome, Room } from "@unmasked/shared";

export type VoteValidationResult =
  | { ok: true }
  | { ok: false; error: string };

export function eligibleVoters(room: Room) {
  return room.players.filter(
    (p) => !p.isAI && p.connected && !p.eliminated && p.role === "player",
  );
}

export function eligibleTargets(room: Room) {
  return room.players.filter((p) => {
    if (p.eliminated || p.role === "spectator") return false;
    if (room.runoffIds && room.runoffIds.length > 0) {
      return room.runoffIds.includes(p.id);
    }
    return true;
  });
}

export function validateVote(
  room: Room,
  voterId: string,
  targetId: string,
): VoteValidationResult {
  if (room.phase !== "voting") {
    return { ok: false, error: "Voting is not open right now" };
  }
  const voter = room.players.find((p) => p.id === voterId);
  if (!voter || voter.isAI || voter.eliminated || voter.role !== "player") {
    return { ok: false, error: "You cannot vote in this round" };
  }
  if (targetId === voterId) {
    return { ok: false, error: "You cannot vote for yourself" };
  }
  const target = eligibleTargets(room).find((p) => p.id === targetId);
  if (!target) {
    return { ok: false, error: "Invalid vote target" };
  }
  return { ok: true };
}

export function isVotingComplete(room: Room): boolean {
  const voters = eligibleVoters(room);
  if (voters.length === 0) return true;
  return voters.every((p) => p.id in room.votes);
}

export function tallyVotes(room: Room): Record<string, number> {
  const tally: Record<string, number> = {};
  const validIds = new Set(eligibleTargets(room).map((p) => p.id));
  for (const [voterId, targetId] of Object.entries(room.votes)) {
    const voter = room.players.find((p) => p.id === voterId);
    if (!voter || voter.isAI || voter.eliminated || voter.role !== "player") continue;
    if (!validIds.has(targetId)) continue;
    tally[targetId] = (tally[targetId] || 0) + 1;
  }
  return tally;
}

export type VoteResolution =
  | { type: "runoff"; tiedIds: string[]; tally: Record<string, number> }
  | { type: "continue_round"; eliminatedId: string; tally: Record<string, number> }
  | { type: "reveal"; outcome: Outcome };

export function resolveVotes(room: Room): VoteResolution {
  const tally = tallyVotes(room);
  const moleIds = room.players
    .filter((p) => !p.isAI && p.specialRole === "mole")
    .map((p) => p.id);
  const entries = Object.entries(tally).sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    return {
      type: "reveal",
      outcome: {
        humansWin: false,
        caughtIds: [],
        eliminatedId: null,
        reason: "tie_escape",
        tally,
        moleIds,
        moleWins: moleIds.length > 0,
      },
    };
  }

  const maxVotes = entries[0][1];
  const topIds = entries.filter(([, count]) => count === maxVotes).map(([id]) => id);

  if (topIds.length > 1) {
    if (!room.runoffUsed) {
      return { type: "runoff", tiedIds: topIds, tally };
    }
    return {
      type: "reveal",
      outcome: {
        humansWin: false,
        caughtIds: [],
        eliminatedId: null,
        reason: "tie_escape",
        tally,
        moleIds,
        moleWins: moleIds.length > 0,
      },
    };
  }

  const eliminatedId = topIds[0];
  const eliminatedPlayer = room.players.find((p) => p.id === eliminatedId);
  const reason: Outcome["reason"] = room.runoffUsed
    ? "runoff_plurality"
    : "plurality";

  if (eliminatedPlayer) {
    const remainingActive = room.players.filter(
      (p) => p.id !== eliminatedId && !p.eliminated && p.role === "player",
    );
    const remainingAI = remainingActive.filter((p) => p.isAI);
    const remainingHumans = remainingActive.filter(
      (p) => !p.isAI && p.specialRole !== "mole",
    );

    if (eliminatedPlayer.isAI) {
      const caughtIds = room.players
        .filter((p) => p.isAI && (p.id === eliminatedId || p.eliminated))
        .map((p) => p.id);
      if (remainingAI.length === 0) {
        return {
          type: "reveal",
          outcome: {
            humansWin: true,
            caughtIds,
            eliminatedId,
            reason,
            tally,
            moleIds,
            moleWins: false,
          },
        };
      }
      return { type: "continue_round", eliminatedId, tally };
    }

    if (remainingHumans.length <= remainingAI.length) {
      const caughtIds = room.players
        .filter((p) => p.isAI && p.eliminated)
        .map((p) => p.id);
      return {
        type: "reveal",
        outcome: {
          humansWin: false,
          caughtIds,
          eliminatedId,
          reason: "eliminated_humans",
          tally,
          moleIds,
          moleWins: moleIds.length > 0,
        },
      };
    }

    if (remainingHumans.length > remainingAI.length && room.players.length >= 4) {
      return { type: "continue_round", eliminatedId, tally };
    }

    return {
      type: "reveal",
      outcome: {
        humansWin: false,
        caughtIds: [],
        eliminatedId,
        reason,
        tally,
        moleIds,
        moleWins: moleIds.length > 0,
      },
    };
  }

  return {
    type: "reveal",
    outcome: {
      humansWin: false,
      caughtIds: [],
      eliminatedId: null,
      reason: "tie_escape",
      tally,
      moleIds,
      moleWins: moleIds.length > 0,
    },
  };
}

export function applyScores(room: Room, outcome: Outcome): void {
  const aiSet = new Set(room.aiIds);
  const moleSet = new Set(outcome.moleIds);

  for (const [voterId, targetId] of Object.entries(room.votes)) {
    const voter = room.players.find((p) => p.id === voterId);
    if (!voter || voter.isAI) continue;
    if (moleSet.has(voterId)) continue; // Mole is scored separately
    if (aiSet.has(targetId)) {
      room.scores[voterId] = (room.scores[voterId] || 0) + 1;
    } else {
      for (const aiId of room.aiIds) {
        room.scores[aiId] = (room.scores[aiId] || 0) + 1;
      }
    }
  }

  // Mole wins bonus if AI survives
  if (outcome.moleWins) {
    for (const moleId of outcome.moleIds) {
      room.scores[moleId] = (room.scores[moleId] || 0) + 2;
    }
  }

  for (const p of room.players) {
    if (!(p.id in room.scores)) {
      room.scores[p.id] = 0;
    }
  }
}
