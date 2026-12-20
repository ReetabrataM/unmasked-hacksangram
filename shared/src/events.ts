import type { Appearance } from "./appearance.js";
import type {
  Difficulty,
  ExperienceMode,
  GameMode,
  Interrogation,
  LanguagePack,
  PowerResult,
  PublicRoom,
  RoomAck,
  RoundFormat,
  Sighting,
  Whisper,
  WorldSnapshot,
} from "./types.js";

export type RoomCreatePayload = { name: string };
export type RoomJoinPayload = { code: string; name: string };
export type RoomRejoinPayload = { code: string; playerId: string; token: string };
export type RoomReadyPayload = { code: string };
export type RoomSettingsPayload = {
  code: string;
  difficulty?: Difficulty;
  aiCount?: 1 | 2;
  mode?: GameMode;
  experience?: ExperienceMode;
  language?: LanguagePack;
  roundFormat?: RoundFormat;
  rotateRounds?: boolean;
  enableMole?: boolean;
  enablePowers?: boolean;
  enableDefense?: boolean;
  isDailyChallenge?: boolean;
  topicCategory?: string;
  customTopic?: string;
};
export type RoomStartPayload = RoomSettingsPayload;
export type RoomRematchPayload = { code: string };
export type ChatSendPayload = {
  code: string;
  text: string;
  stance?: "agree" | "disagree";
};
export type TypingPayload = { code: string; typing: boolean };
export type InterrogatePayload = { code: string; targetId: string; text: string };
export type InterrogateAnswerPayload = {
  code: string;
  interrogationId: string;
  text: string;
};
export type WhisperSendPayload = {
  code: string;
  targetId: string;
  text: string;
};
export type PointPayload = { code: string; targetId: string };
export type PowerUsePayload = {
  code: string;
  targetId: string;
  text?: string;
};
export type BeginVotePayload = { code: string };
export type VotePayload = { code: string; targetId: string };
export type BoardPinPayload = { code: string; messageId: string };
export type BoardReactPayload = { code: string; messageId: string; emoji: string };
export type SideOpMemoryPayload = { code: string; answer: string };

// Masquerade world payloads
export type WorldInputPayload = {
  code: string;
  seq: number;
  dx: number;
  dy: number;
};
export type ErrandStartPayload = { code: string; stationId: string };
export type ErrandCompletePayload = {
  code: string;
  stationId: string;
  proof: string;
};
export type BellRingPayload = { code: string };
export type AppearanceSetPayload = { code: string; appearance: Appearance };

export interface ClientToServerEvents {
  "room:create": (payload: RoomCreatePayload, ack: (res: RoomAck) => void) => void;
  "room:join": (payload: RoomJoinPayload, ack: (res: RoomAck) => void) => void;
  "room:rejoin": (payload: RoomRejoinPayload, ack: (res: RoomAck) => void) => void;
  "room:ready": (payload: RoomReadyPayload) => void;
  "room:settings": (payload: RoomSettingsPayload) => void;
  "room:start": (payload: RoomStartPayload) => void;
  "room:rematch": (payload: RoomRematchPayload) => void;
  "room:leave": (payload: { code: string }) => void;
  "chat:send": (payload: ChatSendPayload) => void;
  "player:typing": (payload: TypingPayload) => void;
  "game:interrogate": (payload: InterrogatePayload) => void;
  "game:interrogateAnswer": (payload: InterrogateAnswerPayload) => void;
  "game:whisper": (
    payload: WhisperSendPayload,
    ack?: (res: { ok: boolean; error?: string; whisper?: Whisper }) => void,
  ) => void;
  "game:point": (payload: PointPayload) => void;
  "game:usePower": (
    payload: PowerUsePayload,
    ack?: (res: { ok: boolean; error?: string; result?: PowerResult }) => void,
  ) => void;
  "game:beginVote": (payload: BeginVotePayload) => void;
  "game:vote": (payload: VotePayload) => void;
  "board:pin": (payload: BoardPinPayload) => void;
  "board:react": (payload: BoardReactPayload) => void;
  "sideop:memory": (
    payload: SideOpMemoryPayload,
    ack: (res: { ok: boolean; message: string }) => void,
  ) => void;
  "sideop:contradiction": (
    payload: { code: string },
    ack: (res: { ok: boolean; message: string }) => void,
  ) => void;
  // Masquerade world events
  "world:input": (payload: WorldInputPayload) => void;
  "errand:start": (
    payload: ErrandStartPayload,
    ack?: (res: { ok: boolean; error?: string; startedAt?: number }) => void,
  ) => void;
  "errand:complete": (
    payload: ErrandCompletePayload,
    ack?: (res: { ok: boolean; error?: string; meter?: number }) => void,
  ) => void;
  "bell:ring": (
    payload: BellRingPayload,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  "appearance:set": (
    payload: AppearanceSetPayload,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
}

export interface ServerToClientEvents {
  "room:state": (room: PublicRoom) => void;
  "player:typing": (payload: { playerId: string; typing: boolean }) => void;
  "interrogate:prompt": (interrogation: Interrogation) => void;
  "whisper:incoming": (whisper: Whisper) => void;
  "power:result": (result: PowerResult) => void;
  "room:error": (payload: { message: string }) => void;
  // Masquerade world events
  "world:snapshot": (snapshot: WorldSnapshot) => void;
  "meter:update": (payload: { value: number; goal: number }) => void;
  "sightings:list": (payload: { items: Sighting[] }) => void;
}
