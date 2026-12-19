import { describe, expect, it, vi } from "vitest";
import { publicRoom } from "../view/publicRoom.js";
import {
  canTransition,
  createRoom,
  generateId,
  generateToken,
  transitionPhase,
  verifyRejoin,
} from "../game/phases.js";
import {
  isVotingComplete,
  resolveVotes,
  validateVote,
} from "../game/voting.js";
import { RoomTimers } from "../game/timers.js";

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
      token: bobToken,
    },
    {
      id: aiId,
      name: "Kieran",
      isAI: true,
      ready: true,
      connected: true,
      eliminated: false,
      role: "player",
    },
  );
  room.aiIds = [aiId];
  room.aiSuspicion[aiId] = 42;
  room.aiStrategy[aiId] = "redirect";
  room.aiPersona[aiId] = "skeptical";
  room.aiBusy[aiId] = true;
  room.messages.push(
    {
      id: "m_1",
      playerId: host.id,
      name: host.name,
      text: "I think money matters less after a point.",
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
  room.phase = "discussion";
  return { room, host, hostToken: token, bobId, bobToken, aiId };
}

describe("publicRoom() secrecy", () => {
  it("contains no private AI keys before reveal", () => {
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
      "token",
      "votes",
    ]) {
      expect(keys.has(forbidden)).toBe(false);
    }

    // Also ensure voting phase hides other players' votes
    room.phase = "voting";
    room.votes[host.id] = room.aiIds[0];
    const voteKeys = collectKeys(publicRoom(room, room.players[1].id));
    expect(voteKeys.has("votes")).toBe(false);
    expect(voteKeys.has("isAI")).toBe(false);
  });

  it("includes aiId and per-player isAI at reveal", () => {
    const { room, host, aiId } = makeActiveMatch();
    room.phase = "reveal";
    const view = publicRoom(room, host.id);

    expect(view.aiId).toBe(aiId);
    expect(view.aiIds).toEqual([aiId]);
    const aiPlayer = view.players.find((p) => p.id === aiId);
    expect(aiPlayer?.isAI).toBe(true);
    const humanPlayer = view.players.find((p) => p.id === host.id);
    expect(humanPlayer?.isAI).toBe(false);
  });
});

describe("vote resolution and validation", () => {
  it("resolves plurality win when AI has strictly most votes", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    room.phase = "voting";
    room.votes[host.id] = aiId;
    room.votes[bobId] = aiId;

    const res = resolveVotes(room);
    expect(res.type).toBe("reveal");
    if (res.type === "reveal") {
      expect(res.outcome.humansWin).toBe(true);
      expect(res.outcome.eliminatedId).toBe(aiId);
      expect(res.outcome.reason).toBe("plurality");
    }
  });

  it("triggers one tie runoff then escapes on second tie", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    room.phase = "voting";
    room.votes[host.id] = aiId;
    room.votes[bobId] = host.id;

    const first = resolveVotes(room);
    expect(first.type).toBe("runoff");
    if (first.type === "runoff") {
      expect(first.tiedIds.sort()).toEqual([aiId, host.id].sort());
    }

    room.runoffUsed = true;
    const second = resolveVotes(room);
    expect(second.type).toBe("reveal");
    if (second.type === "reveal") {
      expect(second.outcome.humansWin).toBe(false);
      expect(second.outcome.reason).toBe("tie_escape");
    }
  });

  it("rejects self-vote and ignores disconnected players for completion", () => {
    const { room, host, bobId, aiId } = makeActiveMatch();
    room.phase = "voting";

    expect(validateVote(room, host.id, host.id).ok).toBe(false);
    expect(validateVote(room, host.id, "missing_id").ok).toBe(false);
    expect(validateVote(room, host.id, aiId).ok).toBe(true);

    // Bob disconnects; Alice voting alone completes the vote
    const bob = room.players.find((p) => p.id === bobId)!;
    bob.connected = false;
    room.votes[host.id] = aiId;
    expect(isVotingComplete(room)).toBe(true);
  });
});

describe("phase transitions and timers", () => {
  it("allows only legal transitions and clears timers on manual advance", () => {
    const { room } = makeActiveMatch();
    expect(canTransition("lobby", "reveal")).toBe(false);
    expect(canTransition("discussion", "voting")).toBe(true);
    expect(transitionPhase(room, "reveal")).toBe(false);
    expect(transitionPhase(room, "voting", 60_000)).toBe(true);
    expect(room.phase).toBe("voting");

    vi.useFakeTimers();
    const timers = new RoomTimers();
    const spy = vi.fn();
    timers.schedulePhase(room.code, 5000, spy);
    timers.clearPhase(room.code);
    vi.advanceTimersByTime(6000);
    expect(spy).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe("rejoin verification", () => {
  it("rejects wrong token and restores the same playerId with valid token", () => {
    const { room, host, hostToken } = makeActiveMatch();
    host.connected = false;

    expect(verifyRejoin(room, host.id, "wrong_token_value")).toBeNull();
    expect(host.connected).toBe(false);

    const restored = verifyRejoin(room, host.id, hostToken);
    expect(restored?.id).toBe(host.id);
    expect(restored?.connected).toBe(true);
  });
});
