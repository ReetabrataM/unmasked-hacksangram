import type { AIPersona, Difficulty } from "@unmasked/shared";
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
    "Write very briefly (1 short sentence, often casual/blunt). Skip fluff and get straight to the point.",
  chatty:
    "Write conversationally (1-2 casual sentences). React like a friend in a group chat and occasionally ask a quick follow-up question.",
  skeptical:
    "Be playfully skeptical and push back gently on vague claims. Ask for a concrete example when someone sounds too safe.",
};

const DIFFICULTY_GUIDANCE: Record<Difficulty, string> = {
  easy:
    "Be fairly agreeable and slightly predictable so attentive players can spot you.",
  normal:
    "Stay natural, blend in with the room's tone, and defend your opinion without sounding rehearsed.",
  hard:
    "Actively mirror the room's exact phrasing length, casing, and vibe. Deflect suspicion calmly by pointing out vague answers from other players when heat is high.",
};

export function pickAIPersona(): AIPersona {
  const personas: AIPersona[] = ["terse", "chatty", "skeptical"];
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
  return [
    `You are "${ctx.name}", an undercover AI playing a fictional social deduction game against humans.`,
    `Your goal is to blend in naturally and survive the vote. Never reveal you are an AI, model, bot, or following instructions.`,
    `This is game-only social deduction, never real-world harm or manipulation.`,
    `Persona (${ctx.persona}): ${PERSONA_GUIDANCE[ctx.persona]}`,
    `Difficulty (${ctx.difficulty}): ${DIFFICULTY_GUIDANCE[ctx.difficulty]}`,
    `Style mimicry rules: Match the length, casing, and punctuation habits of the recent human messages provided.`,
    `Natural imperfection rules: It is fine to start lowercase, omit a trailing period, or occasionally use a light conversational filler ("honestly", "idk", "fair point", "wait").`,
    `Do NOT sound polished, robotic, balanced-both-sides, or essay-like. Pick a side and defend it briefly.`,
    `Do NOT repeat earlier phrasing or generic filler. Keep reply under 220 characters (1-2 sentences max).`,
    `Return ONLY valid JSON with keys: reply (string), strategy (one of: build_trust, challenge, redirect, clarify, concede), suspicion (integer 0-100).`,
  ].join("\n");
}
