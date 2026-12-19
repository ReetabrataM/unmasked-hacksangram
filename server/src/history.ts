import type { Room } from "@unmasked/shared";

/**
 * Optional match history persistence to Supabase REST API.
 * Gracefully no-ops when Supabase credentials are absent or placeholder values.
 */
export async function recordMatchHistory(room: Room): Promise<void> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key || url.includes("your-project.supabase.co") || key.includes("your-anon-key")) {
    return;
  }
  if (!room.outcome) return;

  try {
    await fetch(`${url.replace(/\/$/, "")}/rest/v1/matches`, {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        room_code: room.code,
        topic: room.topic,
        topic_category: room.topicCategory,
        difficulty: room.difficulty,
        ai_count: room.aiCount,
        humans_win: room.outcome.humansWin,
        reason: room.outcome.reason,
        tally: room.outcome.tally,
        player_count: room.players.length,
        message_count: room.messages.length,
        started_at: room.startedAt ? new Date(room.startedAt).toISOString() : null,
        ended_at: new Date().toISOString(),
      }),
    });
  } catch (error) {
    console.warn("[history] Failed to persist match history:", error);
  }
}
