import {
  applyMove,
  type MoveDirection,
  type RoomId,
} from "@unmasked/shared";

type PendingInput = {
  seq: number;
  dx: number;
  dy: number;
  dt: number;
};

/**
 * Client-side prediction with server sequence reconciliation for the local guest.
 */
export class MovementPredictor {
  x = 0;
  y = 0;
  dir: MoveDirection = "down";
  roomId: RoomId = "foyer";
  initialized = false;
  seq = 0;
  private pending: PendingInput[] = [];

  reset(x: number, y: number, dir: MoveDirection = "down"): void {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.initialized = true;
    this.pending = [];
  }

  predict(dx: number, dy: number, dt: number): { seq: number; moved: boolean } {
    this.seq += 1;
    const res = applyMove({ x: this.x, y: this.y, dir: this.dir }, { dx, dy }, dt);
    this.x = res.x;
    this.y = res.y;
    this.dir = res.dir;
    this.roomId = res.roomId;
    this.pending.push({ seq: this.seq, dx, dy, dt });
    if (this.pending.length > 60) {
      this.pending.splice(0, this.pending.length - 60);
    }
    return { seq: this.seq, moved: res.moved };
  }

  reconcile(serverX: number, serverY: number, serverDir: MoveDirection, ackSeq?: number): void {
    if (!this.initialized) {
      this.reset(serverX, serverY, serverDir);
      return;
    }

    if (ackSeq !== undefined) {
      this.pending = this.pending.filter((inp) => inp.seq > ackSeq);
    }

    let rx = serverX;
    let ry = serverY;
    let rdir = serverDir;
    for (const inp of this.pending) {
      const step = applyMove({ x: rx, y: ry, dir: rdir }, { dx: inp.dx, dy: inp.dy }, inp.dt);
      rx = step.x;
      ry = step.y;
      rdir = step.dir;
    }

    const drift = Math.hypot(rx - this.x, ry - this.y);
    if (drift > 28) {
      // Snap on major desync (e.g. teleport to ballroom)
      this.x = rx;
      this.y = ry;
      this.dir = rdir;
    } else if (drift > 2) {
      // Softly blend small reconciliation differences
      this.x += (rx - this.x) * 0.25;
      this.y += (ry - this.y) * 0.25;
    }
  }
}
