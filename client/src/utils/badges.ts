import type { PublicRoom } from "@unmasked/shared";

export type BadgeId =
  | "bloodhound"
  | "fooled_by_echo"
  | "perfect_mole"
  | "first_blood"
  | "daily_sleuth"
  | "sharp_eye";

export type BadgeDef = {
  id: BadgeId;
  label: string;
  desc: string;
};

export const BADGE_DEFS: Record<BadgeId, BadgeDef> = {
  bloodhound: {
    id: "bloodhound",
    label: "BLOODHOUND",
    desc: "Caught the AI 3 times",
  },
  fooled_by_echo: {
    id: "fooled_by_echo",
    label: "FOOLED BY ECHO",
    desc: "Voted a human while the AI escaped",
  },
  perfect_mole: {
    id: "perfect_mole",
    label: "PERFECT MOLE",
    desc: "Won secretly alongside the AI",
  },
  first_blood: {
    id: "first_blood",
    label: "FIRST BLOOD",
    desc: "Scored your first AI catch",
  },
  daily_sleuth: {
    id: "daily_sleuth",
    label: "DAILY SLEUTH",
    desc: "Completed a Daily Challenge",
  },
  sharp_eye: {
    id: "sharp_eye",
    label: "SHARP EYE",
    desc: "Used Detective scan to detect the AI",
  },
};

export type PlayerStats = {
  games: number;
  wins: number;
  catches: number;
  currentStreak: number;
  bestStreak: number;
  badges: BadgeId[];
};

const STATS_KEY = "unmasked.stats";

export function loadStats(): PlayerStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) {
      return {
        games: 0,
        wins: 0,
        catches: 0,
        currentStreak: 0,
        bestStreak: 0,
        badges: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      games: parsed.games ?? 0,
      wins: parsed.wins ?? 0,
      catches: parsed.catches ?? 0,
      currentStreak: parsed.currentStreak ?? 0,
      bestStreak: parsed.bestStreak ?? 0,
      badges: Array.isArray(parsed.badges) ? parsed.badges : [],
    };
  } catch {
    return {
      games: 0,
      wins: 0,
      catches: 0,
      currentStreak: 0,
      bestStreak: 0,
      badges: [],
    };
  }
}

export function recordMatchStats(
  room: PublicRoom,
  playerId: string,
  detectiveCaughtAI: boolean,
): { stats: PlayerStats; newlyUnlocked: BadgeId[] } {
  const prev = loadStats();
  const outcome = room.outcome;
  if (!outcome) return { stats: prev, newlyUnlocked: [] };

  const myVote = room.votes?.[playerId];
  const aiSet = new Set(room.aiIds ?? (room.aiId ? [room.aiId] : []));
  const amMole = outcome.moleIds.includes(playerId);
  const votedAI = Boolean(myVote && aiSet.has(myVote));
  const iWon = amMole ? outcome.moleWins : outcome.humansWin;

  const games = prev.games + 1;
  const wins = prev.wins + (iWon ? 1 : 0);
  const catches = prev.catches + (votedAI ? 1 : 0);
  const currentStreak = iWon ? prev.currentStreak + 1 : 0;
  const bestStreak = Math.max(prev.bestStreak, currentStreak);

  const badgeSet = new Set<BadgeId>(prev.badges);
  const unlocked: BadgeId[] = [];
  const grant = (id: BadgeId) => {
    if (!badgeSet.has(id)) {
      badgeSet.add(id);
      unlocked.push(id);
    }
  };

  if (catches >= 1) grant("first_blood");
  if (catches >= 3) grant("bloodhound");
  if (!outcome.humansWin && myVote && !aiSet.has(myVote) && !amMole) {
    grant("fooled_by_echo");
  }
  if (amMole && outcome.moleWins) grant("perfect_mole");
  if (room.isDailyChallenge) grant("daily_sleuth");
  if (detectiveCaughtAI) grant("sharp_eye");

  const stats: PlayerStats = {
    games,
    wins,
    catches,
    currentStreak,
    bestStreak,
    badges: Array.from(badgeSet),
  };

  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }

  return { stats, newlyUnlocked: unlocked };
}
