import { randomBytes } from "node:crypto";
import type { Phase, Player, Room } from "@unmasked/shared";
import { pickTopic } from "../topics.js";

export const LEGAL_TRANSITIONS: Record<Phase, Phase[]> = {
  lobby: ["discussion"],
  discussion: ["voting"],
  voting: ["voting", "discussion", "reveal"],
  reveal: ["lobby"],
};

export const generateRoomCode = (): string =>
  randomBytes(4).toString("base64url").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase().padEnd(6, "X");

export const generateId = (prefix = ""): string =>
  `${prefix}${randomBytes(6).toString("hex")}`;

export const generateToken = (): string =>
  randomBytes(24).toString("hex");

export function canTransition(from: Phase, to: Phase): boolean {
  return LEGAL_TRANSITIONS[from].includes(to);
}

export function transitionPhase(
  room: Room,
  to: Phase,
  durationMs?: number,
  now = Date.now(),
): boolean {
  if (!canTransition(room.phase, to)) return false;
  room.phase = to;
  room.phaseEndsAt = durationMs ? now + durationMs : undefined;
  room.lastActiveAt = now;
  return true;
}

export function createRoom(hostName: string): {
  room: Room;
  host: Player;
  token: string;
} {
  const hostId = generateId("p_");
  const token = generateToken();
  const initialTopic = pickTopic("any");
  const host: Player = {
    id: hostId,
    name: hostName.trim().slice(0, 24),
    isAI: false,
    ready: true,
    connected: true,
    eliminated: false,
    role: "player",
    token,
  };
  const room: Room = {
    code: generateRoomCode(),
    topic: initialTopic.topic,
    topicCategory: initialTopic.category,
    usedTopics: [initialTopic.topic],
    phase: "lobby",
    round: 1,
    hostId,
    players: [host],
    messages: [],
    votes: {},
    runoffIds: null,
    runoffUsed: false,
    aiIds: [],
    aiSuspicion: {},
    aiStrategy: {},
    aiPersona: {},
    aiBusy: {},
    difficulty: "normal",
    aiCount: 1,
    pins: [],
    reactions: {},
    scores: { [hostId]: 0 },
    interrogations: [],
    outcome: null,
    lastActiveAt: Date.now(),
  };
  return { room, host, token };
}

export function hasDuplicateName(room: Room, name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return room.players.some((p) => p.name.trim().toLowerCase() === normalized);
}

export function migrateHost(room: Room): string | null {
  const currentHost = room.players.find((p) => p.id === room.hostId);
  if (currentHost && !currentHost.isAI && currentHost.connected) {
    return room.hostId;
  }
  const next = room.players.find((p) => !p.isAI && p.connected);
  if (next) {
    room.hostId = next.id;
    return next.id;
  }
  return null;
}

export function verifyRejoin(
  room: Room,
  playerId: string,
  token: string,
): Player | null {
  const player = room.players.find(
    (p) => !p.isAI && p.id === playerId && p.token === token,
  );
  if (!player) return null;
  player.connected = true;
  room.lastActiveAt = Date.now();
  return player;
}

export function resetForRematch(room: Room, category?: string, customTopic?: string): void {
  const nextTopic = pickTopic(category ?? room.topicCategory, room.usedTopics, customTopic);
  room.topic = nextTopic.topic;
  room.topicCategory = nextTopic.category;
  if (!room.usedTopics.includes(nextTopic.topic)) {
    room.usedTopics.push(nextTopic.topic);
  }
  room.phase = "lobby";
  room.round = 1;
  room.players = room.players
    .filter((p) => !p.isAI)
    .map((p) => ({
      ...p,
      ready: p.id === room.hostId,
      eliminated: false,
      role: "player",
    }));
  room.messages = [];
  room.votes = {};
  room.runoffIds = null;
  room.runoffUsed = false;
  room.aiIds = [];
  room.aiSuspicion = {};
  room.aiStrategy = {};
  room.aiPersona = {};
  room.aiBusy = {};
  room.pins = [];
  room.reactions = {};
  room.interrogations = [];
  room.outcome = null;
  room.startedAt = undefined;
  room.phaseEndsAt = undefined;
  room.lastActiveAt = Date.now();
}
