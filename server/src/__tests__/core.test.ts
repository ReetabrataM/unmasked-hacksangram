import { describe, expect, it, vi } from "vitest";
import {
  applyMove,
  DEFAULT_APPEARANCE,
  ERRAND_STATIONS,
  MOVE_SPEED,
  randomAppearance,
  resolveWallCollision,
  WALLS,
} from "@unmasked/shared";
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
import { WorldEngine } from "../world/engine.js";
import { recordSightings } from "../world/sightings.js";
import { completeErrand, startErrand } from "../world/errands.js";
import { addMeterCredit, resetMeter } from "../world/meter.js";
import { nextRoundFormat, pickTopic, pickWordPair } from "../topics.js";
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
      appearance: randomAppearance(),
      bellUsed: false,
      completedErrands: [],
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
      appearance: randomAppearance(),
      bellUsed: false,
      completedErrands: [],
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
      appearance: { ...DEFAULT_APPEARANCE, mask: "fox" },
      bellUsed: false,
      completedErrands: [],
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
      text: "I think Kieran is hiding something",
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
      "sightingsByPlayer",
      "completedErrands",
    ]) {
      expect(keys.has(forbidden)).toBe(false);
    }

    expect(view.myWord).toBe("Cricket");
  });

  it("scopes Mole ally info strictly to the Mole", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    expect(publicRoom(room, host.id).myMoleAllyIds).toBeUndefined();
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

describe("masquerade world: movement, collision, snapshots & fairness", () => {
  it("world:snapshot gives AI and human entries identical keys and zero AI flags", () => {
    const { room, host, aiId } = makeActiveMatch();
    const engine = new WorldEngine();
    engine.spawnAll(room, "ballroom");
    const snap = engine.buildSnapshot(room, host.id);

    const humanEntry = snap.players.find((p) => p.id === host.id)!;
    const aiEntry = snap.players.find((p) => p.id === aiId)!;

    expect(Object.keys(humanEntry).sort()).toEqual(Object.keys(aiEntry).sort());
    const keys = collectKeys(snap);
    expect(keys.has("isAI")).toBe(false);
    expect(keys.has("aiId")).toBe(false);
    expect(keys.has("aiStrategy")).toBe(false);
  });

  it("rejects teleporting via speed cap and prevents wall clipping", () => {
    // Trying to send huge input vector still caps movement at MOVE_SPEED * dt
    const start = { x: 19.5 * 32, y: 14 * 32, dir: "down" as const };
    const step = applyMove(start, { dx: 999, dy: 999 }, 0.05);
    const movedDist = Math.hypot(step.x - start.x, step.y - start.y);
    expect(movedDist).toBeLessThanOrEqual(MOVE_SPEED * 0.05 + 0.01);

    // Wall collision pushes entity outside the outer north wall
    const clamped = resolveWallCollision(200, -100);
    expect(clamped.y).toBeGreaterThanOrEqual(WALLS[0].y);
    expect(clamped.x).toBeGreaterThan(0);
  });

  it("records sightings per viewer when guests share a room during roam", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    room.phase = "roam";
    room.roamStartedAt = Date.now() - 42_000;
    const engine = new WorldEngine();
    engine.spawnAll(room, "ballroom");

    const updated = recordSightings(room, engine.getRoomEntities(room.code));
    expect(updated).toContain(host.id);
    const aliceSightings = room.sightingsByPlayer[host.id] ?? [];
    expect(aliceSightings.some((s) => s.otherId === bobId)).toBe(true);
    expect(aliceSightings.some((s) => s.otherId === aiId)).toBe(true);
    expect(aliceSightings[0].roomId).toBe("ballroom");
  });

  it("credits Evening Meter identically for human and AI errands", () => {
    const { room, host, aiId } = makeActiveMatch();
    room.phase = "roam";
    resetMeter(room);
    const engine = new WorldEngine();
    engine.spawnAll(room, "ballroom");
    const station = ERRAND_STATIONS[0];

    // Move Alice right next to the station
    const e = engine.getEntity(room.code, host.id)!;
    e.x = station.x;
    e.y = station.y;

    const startRes = startErrand(room, engine, host.id, station.id, 1000);
    expect(startRes.ok).toBe(true);

    // Completing too quickly is rejected for humans
    const early = completeErrand(room, engine, host.id, station.id, 1200);
    expect(early.ok).toBe(false);

    const humanDone = completeErrand(room, engine, host.id, station.id, 4000);
    expect(humanDone.ok).toBe(true);
    const meterAfterHuman = room.eveningMeter;

    // AI completes an errand via the same helper and increments identically
    const aiDone = completeErrand(room, engine, aiId, ERRAND_STATIONS[1].id, 5000);
    expect(aiDone.ok).toBe(true);
    expect(room.eveningMeter).toBe(meterAfterHuman * 2);

    // Filling meter sets full = true
    const fullCheck = addMeterCredit(room, 999);
    expect(fullCheck.full).toBe(true);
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

    expect(room.aiObjectives[0].achieved).toBe(true);
    expect(room.aiObjectives[1].achieved).toBe(true);
    expect(room.aiObjectives[2].achieved).toBe(true);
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
    expect(selectDefenseQueue(room)).toEqual([aiId, host.id]);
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
    expect(
      getDailyLeaderboard("2026-12-20").some(
        (e) => e.name === "TestSleuth" && e.score === 5,
      ),
    ).toBe(true);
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
    const { room, host, bobId, aiId } = makeActiveMatch();
    room.phase = "voting";
    room.votes[host.id] = aiId;
    room.votes[bobId] = host.id;

    expect(resolveVotes(room).type).toBe("runoff");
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

  it("allows legal masquerade transitions and clears timers on manual advance", () => {
    const { room } = makeActiveMatch();
    expect(canTransition("lobby", "reveal")).toBe(false);
    expect(canTransition("lobby", "intro")).toBe(true);
    expect(canTransition("intro", "roam")).toBe(true);
    expect(canTransition("roam", "discussion")).toBe(true);
    expect(canTransition("discussion", "defense")).toBe(true);
    expect(canTransition("defense", "voting")).toBe(true);
    expect(canTransition("voting", "unmasking")).toBe(true);
    expect(canTransition("unmasking", "roam")).toBe(true);
    expect(canTransition("unmasking", "reveal")).toBe(true);

    expect(transitionPhase(room, "defense", 20_000)).toBe(true);
    expect(transitionPhase(room, "voting", 30_000)).toBe(true);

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
