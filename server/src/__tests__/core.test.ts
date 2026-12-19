import { describe, expect, it, vi } from "vitest";
import { publicRoom } from "../view/publicRoom.js";
import {
  assignSpecialRoles,
  canTransition,
  createRoom,
  generateId,
  generateToken,
  selectDefenseQueue,
  transitionPhase,
  verifyRejoin,
} from "../game/phases.js";
import { evaluateAIObjectives } from "../game/objectives.js";
import {
  isVotingComplete,
  resolveVotes,
  validateVote,
} from "../game/voting.js";
import { RoomTimers } from "../game/timers.js";
import {
  nextRoundFormat,
  pickTopic,
  pickWordPair,
} from "../topics.js";
import {
  getDailyChallenge,
  getDailyLeaderboard,
  recordDailyResult,
} from "../daily.js";

function collectKeys(obj: unknown, found = new Set<string>()): Set<string> {
  if (!obj || typeof obj !== "object") return found;
  if (Array.isArray(obj)) {
    for (const item of obj) collectKeys(item, found);
    return found;
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    found.add(key);
    collectKeys(value, found);
  }
  return found;
}

function makeActiveMatch() {
  const { room, host, token } = createRoom("Alice");
  const bobId = generateId("p_");
  const bobToken = generateToken();
  const carolId = generateId("p_");
  const carolToken = generateToken();
  const aiId = generateId("p_");

  room.players.push(
    {
      id: bobId,
      name: "Bob",
      isAI: false,
      ready: true,
      connected: true,
      eliminated: false,
      role: "player",
      specialRole: "mole",
      powerUsed: false,
      whisperBudget: 2,
      token: bobToken,
    },
    {
      id: carolId,
      name: "Carol",
      isAI: false,
      ready: true,
      connected: true,
      eliminated: false,
      role: "player",
      specialRole: "detective",
      powerUsed: false,
      whisperBudget: 2,
      token: carolToken,
    },
    {
      id: aiId,
      name: "Kieran",
      isAI: true,
      ready: true,
      connected: true,
      eliminated: false,
      role: "player",
      specialRole: "none",
      powerUsed: false,
      whisperBudget: 2,
    },
  );
  room.aiIds = [aiId];
  room.aiSuspicion[aiId] = 42;
  room.aiStrategy[aiId] = "accuse";
  room.aiPersona[aiId] = "joker";
  room.aiBusy[aiId] = true;
  room.mimicTargetId = host.id;
  room.mode = "undercover";
  room.humanWord = "Cricket";
  room.aiWord = "Baseball";
  room.aiObjectives = [
    {
      botId: aiId,
      botName: "Kieran",
      type: "say_word",
      description: 'Steer the conversation so a human says "trust".',
      targetWord: "trust",
      achieved: false,
    },
  ];
  room.aiTimeline = [
    {
      id: "t_1",
      messageId: "m_2",
      botId: aiId,
      botName: "Kieran",
      at: Date.now(),
      suspicion: 42,
      strategy: "accuse",
      excerpt: "idk feels easy to say that until rent is due",
      closestCall: false,
    },
  ];
  room.messages.push(
    {
      id: "m_1",
      playerId: host.id,
      name: host.name,
      text: "I really trust bowlers more in this sport.",
      at: Date.now(),
      isAI: false,
    },
    {
      id: "m_2",
      playerId: aiId,
      name: "Kieran",
      text: "idk feels easy to say that until rent is due",
      at: Date.now(),
      isAI: true,
    },
  );
  room.whispers = [
    {
      id: "w_1",
      fromId: host.id,
      fromName: "Alice",
      toId: carolId,
      toName: "Carol",
      text: "I think Kieran is sus",
      at: Date.now(),
    },
  ];
  room.phase = "discussion";
  room.startedAt = Date.now() - 45_000;
  return { room, host, hostToken: token, bobId, bobToken, carolId, aiId };
}

describe("publicRoom() strict secrecy", () => {
  it("contains zero forbidden keys for a regular human before reveal", () => {
    const { room, host } = makeActiveMatch();
    const view = publicRoom(room, host.id);
    const keys = collectKeys(view);

    for (const forbidden of [
      "isAI",
      "aiId",
      "aiIds",
      "aiSuspicion",
      "aiStrategy",
      "aiPersona",
      "aiBusy",
      "aiObjectives",
      "aiTimeline",
      "mimicTargetId",
      "humanWord",
      "aiWord",
      "wordPair",
      "token",
      "votes",
      "myMoleAllyIds",
      "specialRole",
    ]) {
      expect(keys.has(forbidden)).toBe(false);
    }

    // Undercover mode shows viewer only their own word
    expect(view.myWord).toBe("Cricket");
  });

  it("scopes Mole ally info strictly to the Mole", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    const hostView = publicRoom(room, host.id);
    expect(hostView.myMoleAllyIds).toBeUndefined();

    const moleView = publicRoom(room, bobId);
    expect(moleView.mySpecialRole).toBe("mole");
    expect(moleView.myMoleAllyIds).toEqual([aiId]);
  });

  it("scopes whispers strictly to sender and recipient", () => {
    const { room, host, bobId, carolId } = makeActiveMatch();
    expect(publicRoom(room, host.id).myWhispers).toHaveLength(1);
    expect(publicRoom(room, carolId).myWhispers).toHaveLength(1);
    expect(publicRoom(room, bobId).myWhispers).toHaveLength(0);
  });

  it("exposes AI info, wordPair, objectives, timeline, and Mole at reveal", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    room.phase = "reveal";
    const view = publicRoom(room, host.id);

    expect(view.aiId).toBe(aiId);
    expect(view.aiIds).toEqual([aiId]);
    expect(view.wordPair).toEqual({
      humanWord: "Cricket",
      aiWord: "Baseball",
      category: room.topicCategory,
    });
    expect(view.aiObjectives).toHaveLength(1);
    expect(view.aiTimeline).toHaveLength(1);
    expect(view.players.find((p) => p.id === aiId)?.isAI).toBe(true);
    expect(view.players.find((p) => p.id === bobId)?.specialRole).toBe("mole");
  });
});

describe("objectives, roles, and defense queue", () => {
  it("evaluates say_word, frame_player, and stay_quiet_early objectives", () => {
    const { room, host, aiId } = makeActiveMatch();
    room.aiObjectives.push(
      {
        botId: aiId,
        botName: "Kieran",
        type: "frame_player",
        description: "Frame Alice",
        targetPlayerId: host.id,
        targetPlayerName: "Alice",
        achieved: false,
      },
      {
        botId: aiId,
        botName: "Kieran",
        type: "stay_quiet_early",
        description: "Stay quiet early",
        achieved: false,
      },
    );
    room.points[room.players[1].id] = host.id;
    evaluateAIObjectives(room);

    expect(room.aiObjectives[0].achieved).toBe(true); // Alice said "trust"
    expect(room.aiObjectives[1].achieved).toBe(true); // Alice was pointed at
    expect(room.aiObjectives[2].achieved).toBe(true); // Kieran spoke after 45s
  });

  it("assigns Mole and one-time power roles when enough humans play", () => {
    const { room } = makeActiveMatch();
    room.enableMole = true;
    room.enablePowers = true;
    assignSpecialRoles(room);

    const humans = room.players.filter((p) => !p.isAI);
    expect(humans.filter((p) => p.specialRole === "mole")).toHaveLength(1);
    expect(
      humans.filter((p) =>
        ["detective", "silencer", "spotlight"].includes(p.specialRole),
      ).length,
    ).toBe(2);
  });

  it("selects top 2 pointed players for defense speeches", () => {
    const { room, host, bobId, carolId, aiId } = makeActiveMatch();
    room.points[host.id] = aiId;
    room.points[carolId] = aiId;
    room.points[bobId] = host.id;
    const queue = selectDefenseQueue(room);
    expect(queue).toEqual([aiId, host.id]);
  });
});

describe("topics, language packs, and daily challenge", () => {
  it("supports rotating round formats and regional packs", () => {
    expect(nextRoundFormat("free_chat")).toBe("one_sentence");
    expect(nextRoundFormat("rapid_fire")).toBe("free_chat");
    expect(pickTopic("any", [], undefined, "hinglish").language).toBe("hinglish");
    expect(pickTopic("any", [], undefined, "banglish").language).toBe("banglish");
    expect(pickWordPair("hinglish").humanWord).toBeTruthy();
    expect(pickWordPair("banglish").humanWord).toBeTruthy();
  });

  it("returns deterministic daily challenge and records leaderboard", () => {
    const c1 = getDailyChallenge("2026-12-20");
    const c2 = getDailyChallenge("2026-12-20");
    expect(c1).toEqual(c2);

    recordDailyResult({
      name: "TestSleuth",
      score: 5,
      streak: 2,
      date: "2026-12-20",
      won: true,
    });
    const board = getDailyLeaderboard("2026-12-20");
    expect(board.some((e) => e.name === "TestSleuth" && e.score === 5)).toBe(true);
  });
});

describe("vote resolution, phases, and rejoin", () => {
  it("resolves plurality win when AI has strictly most votes and Mole loses", () => {
    const { room, host, bobId, carolId, aiId } = makeActiveMatch();
    room.phase = "voting";
    room.votes[host.id] = aiId;
    room.votes[carolId] = aiId;
    room.votes[bobId] = host.id;

    const res = resolveVotes(room);
    expect(res.type).toBe("reveal");
    if (res.type === "reveal") {
      expect(res.outcome.humansWin).toBe(true);
      expect(res.outcome.moleWins).toBe(false);
    }
  });

  it("gives Mole win when tie causes AI escape", () => {
    const { room, host, bobId, carolId, aiId } = makeActiveMatch();
    room.phase = "voting";
    room.votes[host.id] = aiId;
    room.votes[carolId] = host.id;
    room.votes[bobId] = host.id;
    // Wait: 2 votes on host vs 1 on ai -> remove carol vote for true tie
    delete room.votes[carolId];

    const first = resolveVotes(room);
    expect(first.type).toBe("runoff");

    room.runoffUsed = true;
    const second = resolveVotes(room);
    expect(second.type).toBe("reveal");
    if (second.type === "reveal") {
      expect(second.outcome.humansWin).toBe(false);
      expect(second.outcome.moleWins).toBe(true);
    }
  });

  it("rejects self-vote and ignores disconnected players for completion", () => {
    const { room, host, bobId, carolId, aiId } = makeActiveMatch();
    room.phase = "voting";

    expect(validateVote(room, host.id, host.id).ok).toBe(false);
    expect(validateVote(room, host.id, "missing_id").ok).toBe(false);
    expect(validateVote(room, host.id, aiId).ok).toBe(true);

    room.players.find((p) => p.id === bobId)!.connected = false;
    room.players.find((p) => p.id === carolId)!.connected = false;
    room.votes[host.id] = aiId;
    expect(isVotingComplete(room)).toBe(true);
  });

  it("allows legal defense transition and clears timers on manual advance", () => {
    const { room } = makeActiveMatch();
    expect(canTransition("lobby", "reveal")).toBe(false);
    expect(canTransition("discussion", "defense")).toBe(true);
    expect(canTransition("defense", "voting")).toBe(true);
    expect(transitionPhase(room, "defense", 20_000)).toBe(true);
    expect(transitionPhase(room, "voting", 60_000)).toBe(true);

    vi.useFakeTimers();
    const timers = new RoomTimers();
    const spy = vi.fn();
    timers.schedulePhase(room.code, 5000, spy);
    timers.clearPhase(room.code);
    vi.advanceTimersByTime(6000);
    expect(spy).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("rejects wrong rejoin token and restores same playerId with valid token", () => {
    const { room, host, hostToken } = makeActiveMatch();
    host.connected = false;

    expect(verifyRejoin(room, host.id, "wrong_token_value")).toBeNull();
    expect(host.connected).toBe(false);

    const restored = verifyRejoin(room, host.id, hostToken);
    expect(restored?.id).toBe(host.id);
    expect(restored?.connected).toBe(true);
  });
});
