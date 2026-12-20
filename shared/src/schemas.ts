import { z } from "zod";
import { appearanceSchema } from "./appearance.js";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Codename is required")
  .max(24, "Codename must be 24 characters or fewer");

const codeSchema = z.string().trim().toUpperCase().min(4).max(12);
const idSchema = z.string().trim().min(1).max(64);

const difficultySchema = z.enum(["easy", "normal", "hard"]);
const aiCountSchema = z.union([z.literal(1), z.literal(2)]);
const modeSchema = z.enum(["classic", "undercover"]);
const experienceSchema = z.enum(["manor", "chat"]);
const languageSchema = z.enum(["english", "hinglish", "banglish"]);
const roundFormatSchema = z.enum([
  "free_chat",
  "one_sentence",
  "two_truths",
  "finish_story",
  "rapid_fire",
  "hot_take",
]);

export const roomCreateSchema = z.object({
  name: nameSchema,
});

export const roomJoinSchema = z.object({
  code: codeSchema,
  name: nameSchema,
});

export const roomRejoinSchema = z.object({
  code: codeSchema,
  playerId: idSchema,
  token: z.string().trim().min(16).max(128),
});

export const roomReadySchema = z.object({
  code: codeSchema,
});

export const roomSettingsSchema = z.object({
  code: codeSchema,
  difficulty: difficultySchema.optional(),
  aiCount: aiCountSchema.optional(),
  mode: modeSchema.optional(),
  experience: experienceSchema.optional(),
  language: languageSchema.optional(),
  roundFormat: roundFormatSchema.optional(),
  rotateRounds: z.boolean().optional(),
  enableMole: z.boolean().optional(),
  enablePowers: z.boolean().optional(),
  enableDefense: z.boolean().optional(),
  isDailyChallenge: z.boolean().optional(),
  topicCategory: z.string().trim().max(40).optional(),
  customTopic: z.string().trim().max(160).optional(),
});

export const roomStartSchema = roomSettingsSchema;

export const roomRematchSchema = z.object({
  code: codeSchema,
});

export const chatSendSchema = z.object({
  code: codeSchema,
  text: z.string().trim().min(1).max(500),
  stance: z.enum(["agree", "disagree"]).optional(),
});

export const typingSchema = z.object({
  code: codeSchema,
  typing: z.boolean(),
});

export const interrogateSchema = z.object({
  code: codeSchema,
  targetId: idSchema,
  text: z.string().trim().min(1).max(200),
});

export const interrogateAnswerSchema = z.object({
  code: codeSchema,
  interrogationId: idSchema,
  text: z.string().trim().min(1).max(300),
});

export const whisperSendSchema = z.object({
  code: codeSchema,
  targetId: idSchema,
  text: z.string().trim().min(1).max(220),
});

export const pointSchema = z.object({
  code: codeSchema,
  targetId: idSchema,
});

export const powerUseSchema = z.object({
  code: codeSchema,
  targetId: idSchema,
  text: z.string().trim().max(200).optional(),
});

export const beginVoteSchema = z.object({
  code: codeSchema,
});

export const voteSchema = z.object({
  code: codeSchema,
  targetId: idSchema,
});

export const boardPinSchema = z.object({
  code: codeSchema,
  messageId: idSchema,
});

export const boardReactSchema = z.object({
  code: codeSchema,
  messageId: idSchema,
  emoji: z.enum(["👀", "🤔", "⚠️", "🧠"]),
});

export const sideOpMemorySchema = z.object({
  code: codeSchema,
  answer: z.string().trim().min(1).max(300),
});

export const sideOpContradictionSchema = z.object({
  code: codeSchema,
});

export const aiStrategySchema = z.enum([
  "build_trust",
  "challenge",
  "redirect",
  "clarify",
  "concede",
  "accuse",
  "defend",
]);

export const aiReplySchema = z.object({
  reply: z.string().trim().min(1).max(500),
  strategy: aiStrategySchema,
  suspicion: z.number().finite().min(0).max(100),
  whisperTo: z.string().trim().max(60).optional(),
  whisperText: z.string().trim().max(200).optional(),
});

// Masquerade world schemas
export const worldInputSchema = z.object({
  code: codeSchema,
  seq: z.number().int().min(0).max(1_000_000_000),
  dx: z.number().finite().min(-1.5).max(1.5),
  dy: z.number().finite().min(-1.5).max(1.5),
});

export const errandStartSchema = z.object({
  code: codeSchema,
  stationId: idSchema,
});

export const errandCompleteSchema = z.object({
  code: codeSchema,
  stationId: idSchema,
  proof: z.string().trim().min(1).max(64),
});

export const bellRingSchema = z.object({
  code: codeSchema,
});

export const appearanceSetSchema = z.object({
  code: codeSchema,
  appearance: appearanceSchema,
});
