import type { Room } from "@unmasked/shared";
import type { RoomStore } from "./RoomStore.js";

export class MemoryStore implements RoomStore {
  private readonly rooms = new Map<string, Room>();

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  set(code: string, room: Room): void {
    this.rooms.set(code.toUpperCase(), room);
  }

  delete(code: string): boolean {
    return this.rooms.delete(code.toUpperCase());
  }

  touch(code: string, at = Date.now()): void {
    const r = this.rooms.get(code.toUpperCase());
    if (r) r.lastActiveAt = at;
  }

  all(): IterableIterator<Room> {
    return this.rooms.values();
  }

  size(): number {
    return this.rooms.size;
  }

  sweepInactive(maxIdleMs: number, now = Date.now()): string[] {
    const removed: string[] = [];
    for (const [code, room] of this.rooms.entries()) {
      const anyConnectedHuman = room.players.some(
        (p) => !p.isAI && p.connected,
      );
      if (!anyConnectedHuman && now - room.lastActiveAt >= maxIdleMs) {
        this.rooms.delete(code);
        removed.push(code);
      }
    }
    return removed;
  }
}
