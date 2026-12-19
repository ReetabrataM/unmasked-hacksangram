export type Phase = "lobby" | "discussion" | "voting" | "reveal";

export type PlayerRole = "player" | "spectator";

export type Difficulty = "easy" | "normal" | "hard";

export type AIPersona = "terse" | "chatty" | "skeptical";

export type AIStrategy =
  | "build_trust"
  | "challenge"
  | "redirect"
  | "clarify"
  | "concede";

export type Player = {
  id: string;
  name: string;
  isAI: boolean;
  ready: boolean;
  connected: boolean;
  eliminated: boolean;
  role: PlayerRole;
  token?: string;
};

export type PublicPlayer = {
  id: string;
  name: string;
  ready: boolean;
  connected: boolean;
  eliminated: boolean;
  role: PlayerRole;
  hasVoted?: boolean;
  isAI?: boolean;
};

export type Message = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
  isAI?: boolean;
};

export type PublicMessage = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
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
};

export type BoardReaction = {
  messageId: string;
  playerId: string;
  emoji: string;
};

export type Outcome = {
  humansWin: boolean;
  caughtIds: string[];
  eliminatedId: string | null;
  reason: "plurality" | "runoff_plurality" | "tie_escape" | "eliminated_humans";
  tally: Record<string, number>;
};

export type MatchSettings = {
  difficulty: Difficulty;
  aiCount: 1 | 2;
  topicCategory?: string;
  customTopic?: string;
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
  difficulty: Difficulty;
  aiCount: 1 | 2;
  pins: string[];
  reactions: Record<string, Record<string, string[]>>; // messageId -> emoji -> playerIds[]
  scores: Record<string, number>;
  interrogations: Interrogation[];
  outcome: Outcome | null;
  startedAt?: number;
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
  players: PublicPlayer[];
  messages: PublicMessage[];
  myVote?: string;
  votes?: Record<string, string>;
  runoffIds?: string[] | null;
  aiIds?: string[];
  aiId?: string;
  difficulty?: Difficulty;
  aiCount?: 1 | 2;
  pins: string[];
  reactions: Record<string, Record<string, string[]>>;
  scores: Record<string, number>;
  outcome?: Outcome | null;
  pendingInterrogation?: Interrogation | null;
  startedAt?: number;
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
