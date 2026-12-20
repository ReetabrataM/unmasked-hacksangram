import { randomBytes } from "node:crypto";
import {
  randomAppearance,
  type Phase,
  type Player,
  type Room,
  type SpecialRole,
} from "@unmasked/shared";
import { pickCaseIntro, pickTopic } from "../topics.js";

export const LEGAL_TRANSITIONS: Record<Phase, Phase[]> = {
  lobby: ["intro", "roam", "discussion"],
  intro: ["roam"],
  roam: ["discussion"],
  discussion: ["defense", "voting"],
  defense: ["defense", "voting"],
  voting: ["voting", "unmasking", "discussion", "reveal"],
  unmasking: ["roam", "reveal"],
  reveal: ["lobby"],
};

export const generateRoomCode = (): string =>
  randomBytes(4)
    .toString("base64url")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase()
    .padEnd(6, "X");

export const generateId = (prefix = ""): string =>
  `${prefix}${randomBytes(6).toString("hex")}`;

export const generateToken = (): string => randomBytes(24).toString("hex");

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
  const initialTopic = pickTopic("any", [], undefined, "english");
  const host: Player = {
    id: hostId,
    name: hostName.trim().slice(0, 24),
    isAI: false,
    ready: true,
    connected: true,
    eliminated: false,
    role: "player",
    specialRole: "none",
    powerUsed: false,
    whisperBudget: 2,
    appearance: randomAppearance(),
    bellUsed: false,
    completedErrands: [],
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
    aiObjectives: [],
    aiTimeline: [],
    mimicTargetId: null,
    mode: "classic",
    experience: "manor",
    language: "english",
    roundFormat: "free_chat",
    rotateRounds: true,
    enableMole: true,
    enablePowers: true,
    enableDefense: true,
    isDailyChallenge: false,
    caseIntro: pickCaseIntro(),
    points: {},
    pointCooldowns: {},
    defenseQueue: [],
    defenseSpeakerId: null,
    whispers: [],
    difficulty: "normal",
    aiCount: 1,
    pins: [],
    reactions: {},
    scores: { [hostId]: 0 },
    interrogations: [],
    outcome: null,
    eveningMeter: 0,
    eveningGoal: 100,
    bellCooldownUntil: 0,
    meetingTriggerReason: undefined,
    unmasking: null,
    sightingsByPlayer: {},
    lastActiveAt: Date.now(),
  };
  return { room, host, token };
}

export function assignSpecialRoles(room: Room): void {
  const humans = room.players.filter((p) => !p.isAI && p.role === "player");
  for (const p of room.players) {
    p.specialRole = "none";
    p.powerUsed = false;
    p.mutedUntil = undefined;
    p.whisperBudget = 2;
  }

  const shuffled = [...humans].sort(() => Math.random() - 0.5);
  let cursor = 0;

  if (room.enableMole && shuffled.length >= 3) {
    shuffled[cursor].specialRole = "mole";
    cursor += 1;
  }

  if (room.enablePowers) {
    const powerPool: SpecialRole[] = ["detective", "silencer", "spotlight"];
    for (let i = 0; cursor < shuffled.length; i++, cursor++) {
      shuffled[cursor].specialRole = powerPool[i % powerPool.length];
    }
  }
}

export function selectDefenseQueue(room: Room): string[] {
  const active = room.players.filter(
    (p) => !p.eliminated && p.role === "player",
  );
  if (active.length < 2) return [];

  const counts = new Map<string, number>();
  for (const targetId of Object.values(room.points)) {
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }

  const ranked = [...active].sort(
    (a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0),
  );
  const withPoints = ranked.filter((p) => (counts.get(p.id) ?? 0) > 0);
  if (withPoints.length >= 2) {
    return withPoints.slice(0, 2).map((p) => p.id);
  }
  return [];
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

export function resetForRematch(
  room: Room,
  category?: string,
  customTopic?: string,
): void {
  const nextTopic = pickTopic(
    category ?? room.topicCategory,
    room.usedTopics,
    customTopic,
    room.language,
  );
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
      specialRole: "none",
      powerUsed: false,
      mutedUntil: undefined,
      whisperBudget: 2,
      bellUsed: false,
      completedErrands: [],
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
  room.aiObjectives = [];
  room.aiTimeline = [];
  room.mimicTargetId = null;
  room.isDailyChallenge = false;
  room.dailyDate = undefined;
  room.humanWord = undefined;
  room.aiWord = undefined;
  room.storyStarter = undefined;
  room.caseIntro = pickCaseIntro();
  room.points = {};
  room.pointCooldowns = {};
  room.defenseQueue = [];
  room.defenseSpeakerId = null;
  room.whispers = [];
  room.pins = [];
  room.reactions = {};
  room.interrogations = [];
  room.outcome = null;
  room.eveningMeter = 0;
  room.eveningGoal = 100;
  room.bellCooldownUntil = 0;
  room.meetingTriggerReason = undefined;
  room.unmasking = null;
  room.sightingsByPlayer = {};
  room.startedAt = undefined;
  room.roamStartedAt = undefined;
  room.phaseEndsAt = undefined;
  room.lastActiveAt = Date.now();
}
