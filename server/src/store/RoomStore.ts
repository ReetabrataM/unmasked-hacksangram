import type { Room } from "@unmasked/shared";

export interface RoomStore {
  get(code: string): Room | undefined;
  set(code: string, room: Room): void;
  delete(code: string): boolean;
  touch(code: string, at?: number): void;
  all(): IterableIterator<Room>;
  size(): number;
  sweepInactive(maxIdleMs: number, now?: number): string[];
}
