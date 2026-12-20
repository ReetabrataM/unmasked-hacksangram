import type { Room } from "@unmasked/shared";

export const ERRAND_METER_CREDIT = 18;

export function addMeterCredit(room: Room, amount = ERRAND_METER_CREDIT): {
  value: number;
  goal: number;
  full: boolean;
} {
  const goal = Math.max(20, room.eveningGoal || 100);
  room.eveningMeter = Math.min(goal, Math.round(room.eveningMeter + amount));
  room.lastActiveAt = Date.now();
  return {
    value: room.eveningMeter,
    goal,
    full: room.eveningMeter >= goal,
  };
}

export function resetMeter(room: Room): void {
  const activeCount = Math.max(
    1,
    room.players.filter((p) => !p.eliminated && p.role === "player").length,
  );
  room.eveningMeter = 0;
  room.eveningGoal = Math.min(180, Math.max(90, activeCount * 24));
}
