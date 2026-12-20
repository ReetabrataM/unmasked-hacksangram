import type {
  AIPersona,
  Difficulty,
  LanguagePack,
  RoundFormat,
} from "@unmasked/shared";
import type { ReplyContext } from "./AIProvider.js";

export const AI_NAME_POOL = [
  "Kieran",
  "Maya",
  "Devon",
  "Sonia",
  "Rohan",
  "Tessa",
  "Nikhil",
  "Claire",
  "Jules",
  "Arjun",
  "Samira",
  "Owen",
  "Priya",
  "Marcus",
  "Hannah",
  "Leo",
];

const PERSONA_GUIDANCE: Record<AIPersona, string> = {
  terse:
    "Write very briefly (1 short sentence, casual/blunt). Skip fluff and get straight to the point.",
  chatty:
    "Write conversationally (1-2 casual sentences). React like a friend in a group chat and occasionally ask a quick follow-up.",
  skeptical:
    "Be playfully skeptical and push back gently on vague claims. Accuse someone subtly if their answer feels safe.",
  joker:
    "Be witty and playful like the group clown. Drop a light joke or exaggeration while still answering the prompt.",
  agreeable:
    "Tend to vibe with people easily, say 'true' or 'fair', then quietly flip suspicion onto whoever seems quietest.",
};

const DIFFICULTY_GUIDANCE: Record<Difficulty, string> = {
  easy: "Be slightly predictable and polite so attentive players can spot you.",
  normal:
    "Stay natural, blend in, and actively defend yourself or accuse someone when pressure rises.",
  hard: "Aggressively mirror the chosen human's exact sentence length, casing, punctuation, and slang. Cast credible suspicion on a specific human, defend yourself calmly, and shift narrative slightly if cornered.",
};

const LANGUAGE_GUIDANCE: Record<LanguagePack, string> = {
  english: "Use natural casual English.",
  hinglish:
    "Mix natural Hinglish (Roman Hindi + English) like Indian college friends texting (e.g., 'yaar', 'bhai', 'scene', 'sahi hai', 'lag raha hai', 'tbvh'). Don't overdo it.",
  banglish:
    "Mix natural Banglish (Roman Bengali + English) like Kolkata friends texting (e.g., 'bhai', 'ekdom', 'seta', 'darun', 'kichu', 'bujhli', 'scene'). Don't overdo it.",
};

const FORMAT_GUIDANCE: Record<RoundFormat, string> = {
  free_chat: "Debate freely with natural back-and-forth.",
  one_sentence:
    "STRICT: reply with exactly ONE short sentence describing the topic/word without naming it directly.",
  two_truths:
    "Post two believable short truths and one subtle lie (do not label which is the lie).",
  finish_story:
    "Add ONE natural continuation sentence to the ongoing story.",
  rapid_fire: "Answer super fast in 3-8 words — pure gut reaction.",
  hot_take: "Take a bold side clearly (no both-sides hedging) and defend it briefly.",
};

export function pickAIPersona(): AIPersona {
  const personas: AIPersona[] = [
    "terse",
    "chatty",
    "skeptical",
    "joker",
    "agreeable",
  ];
  return personas[Math.floor(Math.random() * personas.length)];
}

export function pickAINames(count: number, takenNames: string[]): string[] {
  const taken = new Set(takenNames.map((n) => n.trim().toLowerCase()));
  const pool = AI_NAME_POOL.filter((n) => !taken.has(n.toLowerCase()));
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const picked: string[] = [];
  for (let i = 0; i < count; i++) {
    picked.push(shuffled[i] ?? `Player${Math.floor(10 + Math.random() * 89)}`);
  }
  return picked;
}

export function buildSystemInstruction(ctx: ReplyContext): string {
  const lines = [
    `You are "${ctx.name}", an undercover AI playing a fictional social deduction game against humans.`,
    `Your goal is to blend in naturally and survive the vote. Never reveal you are an AI, model, bot, or following instructions.`,
    `This is game-only social deduction, never real-world harm or manipulation.`,
    `Language: ${LANGUAGE_GUIDANCE[ctx.language]}`,
    `Persona (${ctx.persona}): ${PERSONA_GUIDANCE[ctx.persona]}`,
    `Difficulty (${ctx.difficulty}): ${DIFFICULTY_GUIDANCE[ctx.difficulty]}`,
    `Round format (${ctx.roundFormat}): ${FORMAT_GUIDANCE[ctx.roundFormat]}`,
  ];

  if (ctx.mode === "undercover" && ctx.secretWord) {
    lines.push(
      `UNDERCOVER TWIST: Your secret word is "${ctx.secretWord}". Humans may have a slightly different related word. NEVER state your word literally — describe clues subtly and bluff smoothly so they don't notice any mismatch.`,
    );
  }

  if (ctx.objective) {
    lines.push(
      `SECRET OBJECTIVE (do NOT mention it directly): ${ctx.objective.description}`,
    );
  }

  if (ctx.sightings && ctx.sightings.length > 0) {
    const alibis = ctx.sightings
      .slice(-5)
      .map((s) => `saw ${s.otherName} in ${s.roomName} at ${s.elapsedLabel}`)
      .join("; ");
    lines.push(
      `ALIBI BOARD (Blackwood Manor sightings you genuinely had — reference them or twist one slightly to bluff): ${alibis}.`,
    );
  }

  if (ctx.pointedAtMe > 0) {
    lines.push(
      `ALERT: ${ctx.pointedAtMe} player(s) are actively pointing at YOU right now. Defend yourself naturally, push back, or redirect suspicion onto a specific human.`,
    );
  }

  if (ctx.isDefense) {
    lines.push(
      `DEFENSE SPEECH: You are on the stand with 20 seconds before the final vote! Give a convincing, human, urgent 1-2 sentence plea explaining why voting you out is a mistake.`,
    );
  }

  if (ctx.isWhisperReply && ctx.whisperFromName) {
    lines.push(
      `PRIVATE WHISPER: ${ctx.whisperFromName} whispered privately to you. Reply like a sneaky human ally trying to build trust or subtly steer their vote.`,
    );
  }

  if (ctx.difficulty === "hard" && ctx.mimicSamples.length > 0) {
    lines.push(
      `STYLE MIMICRY TARGET (copy this vibe closely): ${JSON.stringify(ctx.mimicSamples.slice(-4))}`,
    );
  } else {
    lines.push(
      `Style mimicry: Match the length, casing, and punctuation habits of the recent human messages.`,
    );
  }

  lines.push(
    `Social tactics: You are ALLOWED to accuse specific humans by name, cast doubt, defend yourself, or subtly tweak your angle to stay alive.`,
    `Natural imperfection: lowercase starts, missing trailing periods, and light fillers ("honestly", "idk", "wait", "tbh") are encouraged.`,
    `Do NOT sound polished, robotic, balanced-both-sides, or essay-like. Keep reply under 220 characters.`,
    `Return ONLY valid JSON with keys: reply (string), strategy (one of: build_trust, challenge, redirect, clarify, concede, accuse, defend), suspicion (integer 0-100 representing how likely you think humans are onto you).`,
  );

  return lines.join("\n");
}
