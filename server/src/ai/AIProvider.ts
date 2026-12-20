import type {
  AIObjective,
  AIPersona,
  AIStrategy,
  Difficulty,
  GameMode,
  LanguagePack,
  RoundFormat,
  Sighting,
} from "@unmasked/shared";

export type ReplyContext = {
  name: string;
  topic: string;
  mode: GameMode;
  secretWord?: string;
  language: LanguagePack;
  roundFormat: RoundFormat;
  objective?: AIObjective;
  sightings?: Sighting[];
  pointedAtMe: number;
  pointedSummary: string;
  isDefense?: boolean;
  isWhisperReply?: boolean;
  whisperFromName?: string;
  mimicSamples: string[];
  transcript: string;
  latestMessage: string;
  recentHumanMessages: string[];
  recentAIMessages: string[];
  players: string[];
  suspicion: number;
  priorStrategy: AIStrategy;
  persona: AIPersona;
  difficulty: Difficulty;
};

export type AIReply = {
  reply: string;
  strategy: AIStrategy;
  suspicion: number;
  whisperTo?: string;
  whisperText?: string;
};

export interface AIProvider {
  name: string;
  reply(ctx: ReplyContext): Promise<AIReply>;
}

export class ProviderChain implements AIProvider {
  name = "chain";

  constructor(private readonly providers: AIProvider[]) {}

  async reply(ctx: ReplyContext): Promise<AIReply> {
    let lastError: unknown;
    for (const provider of this.providers) {
      const startedAt = Date.now();
      try {
        const result = await provider.reply(ctx);
        if (result?.reply && !isTooSimilar(result.reply, ctx.recentAIMessages)) {
          console.log(
            `[ai] reply via ${provider.name} in ${Date.now() - startedAt}ms`,
          );
          return {
            ...result,
            reply: clampReply(result.reply),
            suspicion: Math.max(0, Math.min(100, Math.round(result.suspicion))),
          };
        }
        lastError = new Error(
          `${provider.name} returned duplicate or empty reply`,
        );
      } catch (error) {
        lastError = error;
        console.error(`[ai:${provider.name}] failed:`, error);
      }
    }
    throw lastError ?? new Error("All AI providers failed");
  }
}

export function clampReply(text: string, maxChars = 220): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxChars) return cleaned;
  const sliced = cleaned.slice(0, maxChars);
  const lastBreak = Math.max(
    sliced.lastIndexOf(". "),
    sliced.lastIndexOf("? "),
    sliced.lastIndexOf("! "),
    sliced.lastIndexOf(" "),
  );
  return (lastBreak > 80 ? sliced.slice(0, lastBreak) : sliced).trim();
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(normalizeText(a).split(" ").filter(Boolean));
  const setB = new Set(normalizeText(b).split(" ").filter(Boolean));
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function isTooSimilar(
  candidate: string,
  recentAIMessages: string[],
): boolean {
  const norm = normalizeText(candidate);
  if (!norm) return true;
  const lastFive = recentAIMessages.slice(-5);
  return lastFive.some((prev) => {
    if (normalizeText(prev) === norm) return true;
    return jaccardSimilarity(candidate, prev) > 0.8;
  });
}

export function computeReplyDelayMs(replyText: string): number {
  const base = 1500;
  const perChar = Math.min(3200, replyText.length * 22);
  const jitter = Math.floor(Math.random() * 1300);
  return Math.min(6000, Math.max(1500, base + perChar + jitter));
}

export function shouldBotReply(
  botName: string,
  latestText: string,
  difficulty: Difficulty,
  pointedAtMe = 0,
): boolean {
  const lowerText = latestText.toLowerCase();
  const lowerName = botName.toLowerCase();
  if (lowerName && lowerText.includes(lowerName)) return true;
  if (pointedAtMe > 0 && Math.random() < 0.85) return true;
  const threshold =
    difficulty === "easy" ? 0.78 : difficulty === "hard" ? 0.55 : 0.6;
  return Math.random() < threshold;
}
