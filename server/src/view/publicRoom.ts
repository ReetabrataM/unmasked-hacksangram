import type { PublicRoom, Room } from "@unmasked/shared";

/**
 * Strict allow-list projection of internal Room state for a specific viewer.
 * Private fields (isAI, aiId, aiIds, aiSuspicion, aiStrategy, aiPersona, aiBusy,
 * aiObjectives, aiTimeline, mimicTargetId, humanWord, aiWord, player tokens,
 * other players' specialRole, other players' votes, and other players' whispers)
 * are omitted until phase === "reveal" (or scoped strictly to the authorized viewer).
 */
export function publicRoom(r: Room, viewerId: string): PublicRoom {
  const reveal = r.phase === "reveal";
  const now = Date.now();
  const viewer = r.players.find((p) => p.id === viewerId);
  const viewerIsMole = viewer?.specialRole === "mole" && !viewer.isAI;

  const pointedCounts: Record<string, number> = {};
  for (const targetId of Object.values(r.points)) {
    pointedCounts[targetId] = (pointedCounts[targetId] ?? 0) + 1;
  }

  const pendingInterrogation =
    r.interrogations.find(
      (q) => !q.answered && q.targetId === viewerId && q.expiresAt > now,
    ) ?? null;

  // Strictly scoped whispers: sender or recipient only
  const myWhispers = r.whispers.filter(
    (w) => w.fromId === viewerId || w.toId === viewerId,
  );

  // Determine closest call flags on timeline for reveal
  const result: PublicRoom = {
    code: r.code,
    topic: r.topic,
    topicCategory: r.topicCategory,
    phase: r.phase,
    round: r.round,
    hostId: r.hostId,
    mode: r.mode,
    experience: r.experience,
    language: r.language,
    roundFormat: r.roundFormat,
    rotateRounds: r.rotateRounds,
    storyStarter: r.storyStarter,
    enableMole: r.enableMole,
    enablePowers: r.enablePowers,
    enableDefense: r.enableDefense,
    isDailyChallenge: r.isDailyChallenge,
    dailyDate: r.dailyDate,
    caseIntro: r.caseIntro,
    players: r.players.map((p) => {
      const player: PublicRoom["players"][number] = {
        id: p.id,
        name: p.name,
        ready: p.ready,
        connected: p.connected,
        eliminated: p.eliminated,
        role: p.role,
        appearance: p.appearance,
        pointedCount: pointedCounts[p.id] ?? 0,
      };
      if (p.mutedUntil && p.mutedUntil > now) {
        player.mutedUntil = p.mutedUntil;
      }
      if (r.phase === "voting") {
        player.hasVoted = p.id in r.votes;
      }
      if (reveal) {
        player.isAI = p.isAI;
        if (!p.isAI && p.specialRole !== "none") {
          player.specialRole = p.specialRole;
        }
      }
      return player;
    }),
    messages: r.messages.map(
      ({ id, playerId, name, text, at, stance, isDefense }) => {
        const msg: PublicRoom["messages"][number] = {
          id,
          playerId,
          name,
          text,
          at,
        };
        if (stance) msg.stance = stance;
        if (isDefense) msg.isDefense = isDefense;
        return msg;
      },
    ),
    myVote: r.votes[viewerId],
    myPointTargetId: r.points[viewerId],
    myWhispers,
    defenseQueue: [...r.defenseQueue],
    defenseSpeakerId: r.defenseSpeakerId,
    points: { ...r.points },
    runoffIds: r.runoffIds,
    pins: [...r.pins],
    reactions: structuredClone(r.reactions),
    scores: { ...r.scores },
    pendingInterrogation,
    eveningMeter: r.eveningMeter,
    eveningGoal: r.eveningGoal,
    bellCooldownUntil: r.bellCooldownUntil,
    myCompletedErrands: viewer ? [...viewer.completedErrands] : [],
    mySightings: viewer ? [...(r.sightingsByPlayer[viewerId] ?? [])] : [],
    meetingTriggerReason: r.meetingTriggerReason,
    unmasking: r.unmasking ? { ...r.unmasking } : null,
    startedAt: r.startedAt,
    roamStartedAt: r.roamStartedAt,
    phaseEndsAt: r.phaseEndsAt,
  };

  if (r.mode === "undercover" && r.phase !== "lobby" && !reveal) {
    result.myWord = r.humanWord;
  }
  if (viewer && r.phase !== "lobby") {
    result.mySpecialRole = viewer.specialRole;
  }
  if (viewer) {
    result.myPowerUsed = viewer.powerUsed;
    result.myWhisperBudget = viewer.whisperBudget;
    result.myBellUsed = viewer.bellUsed;
  }
  if (viewerIsMole && r.phase !== "lobby") {
    result.myMoleAllyIds = [...r.aiIds];
  }

  if (reveal) {
    result.votes = { ...r.votes };
    result.aiIds = [...r.aiIds];
    result.aiId = r.aiIds[0];
    result.aiObjectives = r.aiObjectives.map((o) => ({ ...o }));
    result.aiTimeline = r.aiTimeline.map((t) => ({ ...t }));
    if (r.mode === "undercover" && r.humanWord && r.aiWord) {
      result.wordPair = {
        humanWord: r.humanWord,
        aiWord: r.aiWord,
        category: r.topicCategory,
      };
    }
    result.difficulty = r.difficulty;
    result.aiCount = r.aiCount;
    result.outcome = r.outcome;
  }

  return result;
}
