import type { Appearance } from "./appearance.js";
import type { MoveAnim, MoveDirection } from "./collision.js";
import type { RoomId } from "./world.js";

export type Phase =
  | "lobby"
  | "intro"
  | "roam"
  | "discussion"
  | "defense"
  | "voting"
  | "unmasking"
  | "reveal";

export type PlayerRole = "player" | "spectator";

export type SpecialRole = "none" | "mole" | "detective" | "silencer" | "spotlight";

export type GameMode = "classic" | "undercover";

export type ExperienceMode = "manor" | "chat";

export type LanguagePack = "english" | "hinglish" | "banglish";

export type RoundFormat =
  | "free_chat"
  | "one_sentence"
  | "two_truths"
  | "finish_story"
  | "rapid_fire"
  | "hot_take";

export type Difficulty = "easy" | "normal" | "hard";

export type AIPersona = "terse" | "chatty" | "skeptical" | "joker" | "agreeable";

export type AIStrategy =
  | "build_trust"
  | "challenge"
  | "redirect"
  | "clarify"
  | "concede"
  | "accuse"
  | "defend";

export type AIObjectiveType = "say_word" | "frame_player" | "stay_quiet_early";

export type AIObjective = {
  botId: string;
  botName: string;
  type: AIObjectiveType;
  description: string;
  targetWord?: string;
  targetPlayerId?: string;
  targetPlayerName?: string;
  achieved: boolean;
};

export type TimelineEntry = {
  id: string;
  messageId: string;
  botId: string;
  botName: string;
  at: number;
  suspicion: number;
  strategy: AIStrategy;
  excerpt: string;
  closestCall?: boolean;
};

export type Whisper = {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  text: string;
  at: number;
};

export type WordPair = {
  humanWord: string;
  aiWord: string;
  category: string;
};

export type CaseIntro = {
  caseNumber: string;
  title: string;
  briefing: string;
};

export type WorldPlayerState = {
  id: string;
  x: number;
  y: number;
  dir: MoveDirection;
  anim: MoveAnim;
  roomId: RoomId;
};

export type WorldSnapshot = {
  t: number;
  players: WorldPlayerState[];
  ackSeq?: number;
};

export type Sighting = {
  id: string;
  otherId: string;
  otherName: string;
  roomId: RoomId;
  roomName: string;
  at: number;
  elapsedLabel: string;
};

export type UnmaskingData = {
  targetId: string | null;
  targetName: string | null;
  appearance: Appearance | null;
  wasAI: boolean;
  wasMole: boolean;
  reason: "plurality" | "runoff_plurality" | "tie_escape" | "eliminated_humans";
  remainingAI: number;
};

export type Player = {
  id: string;
  name: string;
  isAI: boolean;
  ready: boolean;
  connected: boolean;
  eliminated: boolean;
  role: PlayerRole;
  specialRole: SpecialRole;
  powerUsed: boolean;
  mutedUntil?: number;
  whisperBudget: number;
  appearance: Appearance;
  bellUsed: boolean;
  completedErrands: string[];
  token?: string;
};

export type PublicPlayer = {
  id: string;
  name: string;
  ready: boolean;
  connected: boolean;
  eliminated: boolean;
  role: PlayerRole;
  appearance: Appearance;
  mutedUntil?: number;
  pointedCount?: number;
  hasVoted?: boolean;
  isAI?: boolean;
  specialRole?: SpecialRole;
};

export type Message = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
  isAI?: boolean;
  stance?: "agree" | "disagree";
  isDefense?: boolean;
};

export type PublicMessage = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
  stance?: "agree" | "disagree";
  isDefense?: boolean;
};

export type Interrogation = {
  id: string;
  fromId: string;
  fromName: string;
  targetId: string;
  text: string;
  answered: boolean;
  createdAt: number;
  expiresAt: number;
  isSpotlight?: boolean;
};

export type PowerResult = {
  type: "detective" | "silencer" | "spotlight";
  targetId: string;
  targetName: string;
  isHuman?: boolean;
  message: string;
};

export type Outcome = {
  humansWin: boolean;
  caughtIds: string[];
  eliminatedId: string | null;
  reason: "plurality" | "runoff_plurality" | "tie_escape" | "eliminated_humans";
  tally: Record<string, number>;
  moleIds: string[];
  moleWins: boolean;
};

export type DailyChallenge = {
  date: string;
  topic: string;
  topicCategory: string;
  wordPair: WordPair;
  language: LanguagePack;
  persona: AIPersona;
  difficulty: Difficulty;
  roundFormat: RoundFormat;
  caseIntro: CaseIntro;
};

export type LeaderboardEntry = {
  name: string;
  score: number;
  streak: number;
  date: string;
  won: boolean;
};

export type Room = {
  code: string;
  topic: string;
  topicCategory: string;
  usedTopics: string[];
  phase: Phase;
  round: number;
  hostId: string;
  players: Player[];
  messages: Message[];
  votes: Record<string, string>;
  runoffIds: string[] | null;
  runoffUsed: boolean;
  aiIds: string[];
  aiSuspicion: Record<string, number>;
  aiStrategy: Record<string, AIStrategy>;
  aiPersona: Record<string, AIPersona>;
  aiBusy: Record<string, boolean>;
  aiObjectives: AIObjective[];
  aiTimeline: TimelineEntry[];
  mimicTargetId: string | null;
  mode: GameMode;
  experience: ExperienceMode;
  language: LanguagePack;
  roundFormat: RoundFormat;
  rotateRounds: boolean;
  storyStarter?: string;
  enableMole: boolean;
  enablePowers: boolean;
  enableDefense: boolean;
  isDailyChallenge: boolean;
  dailyDate?: string;
  humanWord?: string;
  aiWord?: string;
  caseIntro: CaseIntro;
  points: Record<string, string>; // pointerId -> targetId
  pointCooldowns: Record<string, number>;
  defenseQueue: string[];
  defenseSpeakerId: string | null;
  whispers: Whisper[];
  difficulty: Difficulty;
  aiCount: 1 | 2;
  pins: string[];
  reactions: Record<string, Record<string, string[]>>; // messageId -> emoji -> playerIds[]
  scores: Record<string, number>;
  interrogations: Interrogation[];
  outcome: Outcome | null;
  // Masquerade world state (server-authoritative)
  eveningMeter: number; // 0..100
  eveningGoal: number;
  bellCooldownUntil: number;
  meetingTriggerReason?: "bell" | "meter" | "timer" | "host";
  unmasking?: UnmaskingData | null;
  sightingsByPlayer: Record<string, Sighting[]>;
  startedAt?: number;
  roamStartedAt?: number;
  phaseEndsAt?: number;
  lastActiveAt: number;
};

export type PublicRoom = {
  code: string;
  topic: string;
  topicCategory: string;
  phase: Phase;
  round: number;
  hostId: string;
  mode: GameMode;
  experience: ExperienceMode;
  language: LanguagePack;
  roundFormat: RoundFormat;
  rotateRounds: boolean;
  storyStarter?: string;
  enableMole: boolean;
  enablePowers: boolean;
  enableDefense: boolean;
  isDailyChallenge: boolean;
  dailyDate?: string;
  caseIntro: CaseIntro;
  players: PublicPlayer[];
  messages: PublicMessage[];
  myVote?: string;
  myWord?: string;
  mySpecialRole?: SpecialRole;
  myPowerUsed?: boolean;
  myWhisperBudget?: number;
  myMoleAllyIds?: string[];
  myPointTargetId?: string;
  myWhispers: Whisper[];
  defenseQueue: string[];
  defenseSpeakerId: string | null;
  points: Record<string, string>;
  votes?: Record<string, string>;
  runoffIds?: string[] | null;
  aiIds?: string[];
  aiId?: string;
  aiObjectives?: AIObjective[];
  aiTimeline?: TimelineEntry[];
  wordPair?: WordPair;
  difficulty?: Difficulty;
  aiCount?: 1 | 2;
  pins: string[];
  reactions: Record<string, Record<string, string[]>>;
  scores: Record<string, number>;
  outcome?: Outcome | null;
  pendingInterrogation?: Interrogation | null;
  // Masquerade public state (role-safe)
  eveningMeter: number;
  eveningGoal: number;
  bellCooldownUntil: number;
  myBellUsed?: boolean;
  myCompletedErrands: string[];
  mySightings: Sighting[];
  meetingTriggerReason?: "bell" | "meter" | "timer" | "host";
  unmasking?: UnmaskingData | null;
  startedAt?: number;
  roamStartedAt?: number;
  phaseEndsAt?: number;
};

export type RoomAckSuccess = {
  code: string;
  playerId: string;
  token: string;
};

export type RoomAckError = {
  error: string;
};

export type RoomAck = RoomAckSuccess | RoomAckError;
