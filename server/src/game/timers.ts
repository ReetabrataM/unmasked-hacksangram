export const INTRO_DURATION_MS = 4 * 1000;
export const ROAM_DURATION_MS = 90 * 1000;
export const DISCUSSION_DURATION_MS = 90 * 1000;
export const DEFENSE_DURATION_MS = 20 * 1000;
export const VOTING_DURATION_MS = 30 * 1000;
export const RUNOFF_DURATION_MS = 25 * 1000;
export const UNMASKING_DURATION_MS = 7 * 1000;
export const BELL_COOLDOWN_MS = 20 * 1000;
export const RAPID_FIRE_DURATION_MS = 10 * 1000;
export const HOST_MIGRATION_DELAY_MS = 15 * 1000;
export const INTERROGATION_TIMEOUT_MS = 30 * 1000;
export const SPOTLIGHT_DURATION_MS = 20 * 1000;
export const SILENCE_DURATION_MS = 30 * 1000;
export const POINT_COOLDOWN_MS = 5 * 1000;
export const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

export class RoomTimers {
  private readonly phaseTimers = new Map<string, NodeJS.Timeout>();
  private readonly hostTimers = new Map<string, NodeJS.Timeout>();
  private readonly interrogationTimers = new Map<string, NodeJS.Timeout>();

  schedulePhase(code: string, delayMs: number, fn: () => void): void {
    this.clearPhase(code);
    const t = setTimeout(() => {
      this.phaseTimers.delete(code);
      fn();
    }, delayMs);
    this.phaseTimers.set(code, t);
  }

  clearPhase(code: string): void {
    const existing = this.phaseTimers.get(code);
    if (existing) {
      clearTimeout(existing);
      this.phaseTimers.delete(code);
    }
  }

  scheduleHostMigration(code: string, fn: () => void): void {
    this.clearHostMigration(code);
    const t = setTimeout(() => {
      this.hostTimers.delete(code);
      fn();
    }, HOST_MIGRATION_DELAY_MS);
    this.hostTimers.set(code, t);
  }

  clearHostMigration(code: string): void {
    const existing = this.hostTimers.get(code);
    if (existing) {
      clearTimeout(existing);
      this.hostTimers.delete(code);
    }
  }

  scheduleInterrogation(
    interrogationId: string,
    delayMs: number,
    fn: () => void,
  ): void {
    this.clearInterrogation(interrogationId);
    const t = setTimeout(() => {
      this.interrogationTimers.delete(interrogationId);
      fn();
    }, delayMs);
    this.interrogationTimers.set(interrogationId, t);
  }

  clearInterrogation(interrogationId: string): void {
    const existing = this.interrogationTimers.get(interrogationId);
    if (existing) {
      clearTimeout(existing);
      this.interrogationTimers.delete(interrogationId);
    }
  }

  clearRoom(code: string): void {
    this.clearPhase(code);
    this.clearHostMigration(code);
  }
}
