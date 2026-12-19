import type {
  AIPersona,
  DailyChallenge,
  LanguagePack,
  LeaderboardEntry,
  RoundFormat,
} from "@unmasked/shared";
import { CASE_INTROS, TOPIC_BANK, WORD_PAIRS } from "./topics.js";

function dateSeed(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function todayDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getDailyChallenge(dateStr = todayDateKey()): DailyChallenge {
  const seed = dateSeed(dateStr);
  const topicEntry = TOPIC_BANK[seed % TOPIC_BANK.length];
  const pairEntry = WORD_PAIRS[(seed >>> 3) % WORD_PAIRS.length];
  const personas: AIPersona[] = [
    "terse",
    "chatty",
    "skeptical",
    "joker",
    "agreeable",
  ];
  const formats: RoundFormat[] = [
    "free_chat",
    "one_sentence",
    "hot_take",
    "two_truths",
    "finish_story",
  ];
  const languages: LanguagePack[] = ["english", "hinglish", "banglish"];
  const caseIntro = CASE_INTROS[(seed >>> 5) % CASE_INTROS.length];

  return {
    date: dateStr,
    topic: topicEntry.topic,
    topicCategory: topicEntry.category,
    wordPair: {
      humanWord: pairEntry.humanWord,
      aiWord: pairEntry.aiWord,
      category: pairEntry.category,
    },
    language: languages[(seed >>> 7) % languages.length],
    persona: personas[(seed >>> 2) % personas.length],
    difficulty: seed % 2 === 0 ? "hard" : "normal",
    roundFormat: formats[(seed >>> 4) % formats.length],
    caseIntro: {
      ...caseIntro,
      caseNumber: `DAILY // ${dateStr}`,
    },
  };
}

const dailyLeaderboard: LeaderboardEntry[] = [];

export function recordDailyResult(entry: LeaderboardEntry): void {
  const existing = dailyLeaderboard.find(
    (x) =>
      x.date === entry.date &&
      x.name.trim().toLowerCase() === entry.name.trim().toLowerCase(),
  );
  if (existing) {
    existing.score = Math.max(existing.score, entry.score);
    existing.streak = Math.max(existing.streak, entry.streak);
    existing.won = existing.won || entry.won;
  } else {
    dailyLeaderboard.push(entry);
  }
  dailyLeaderboard.sort((a, b) => b.score - a.score || b.streak - a.streak);
  if (dailyLeaderboard.length > 50) {
    dailyLeaderboard.length = 50;
  }
}

export function getDailyLeaderboard(dateStr = todayDateKey()): LeaderboardEntry[] {
  return dailyLeaderboard.filter((e) => e.date === dateStr).slice(0, 15);
}
