import type { MoveAnim, MoveDirection, WorldSnapshot } from "@unmasked/shared";

const INTERPOLATION_DELAY_MS = 100;

export type InterpolatedEntity = {
  id: string;
  x: number;
  y: number;
  dir: MoveDirection;
  anim: MoveAnim;
};

/**
 * Buffers server snapshots and smoothly interpolates remote guests with a
 * 100 ms render delay so 10 Hz updates look silky at 60 fps.
 */
export class SnapshotInterpolator {
  private buffer: WorldSnapshot[] = [];

  push(snapshot: WorldSnapshot): void {
    this.buffer.push(snapshot);
    if (this.buffer.length > 20) {
      this.buffer.splice(0, this.buffer.length - 20);
    }
  }

  clear(): void {
    this.buffer = [];
  }

  sample(now = Date.now()): Map<string, InterpolatedEntity> {
    const out = new Map<string, InterpolatedEntity>();
    if (this.buffer.length === 0) return out;

    const renderTime = now - INTERPOLATION_DELAY_MS;
    if (this.buffer.length === 1 || renderTime <= this.buffer[0].t) {
      const snap = this.buffer[0];
      for (const p of snap.players) {
        out.set(p.id, { id: p.id, x: p.x, y: p.y, dir: p.dir, anim: p.anim });
      }
      return out;
    }

    const latest = this.buffer[this.buffer.length - 1];
    if (renderTime >= latest.t) {
      for (const p of latest.players) {
        out.set(p.id, { id: p.id, x: p.x, y: p.y, dir: p.dir, anim: p.anim });
      }
      return out;
    }

    // Find bracketing snapshots
    let a = this.buffer[0];
    let b = latest;
    for (let i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i].t <= renderTime && this.buffer[i + 1].t >= renderTime) {
        a = this.buffer[i];
        b = this.buffer[i + 1];
        break;
      }
    }

    const span = Math.max(1, b.t - a.t);
    const alpha = Math.max(0, Math.min(1, (renderTime - a.t) / span));
    const bMap = new Map(b.players.map((p) => [p.id, p]));

    for (const pa of a.players) {
      const pb = bMap.get(pa.id);
      if (!pb) {
        out.set(pa.id, { id: pa.id, x: pa.x, y: pa.y, dir: pa.dir, anim: pa.anim });
        continue;
      }
      out.set(pa.id, {
        id: pa.id,
        x: pa.x + (pb.x - pa.x) * alpha,
        y: pa.y + (pb.y - pa.y) * alpha,
        dir: pb.dir,
        anim: pb.anim,
      });
    }
    return out;
  }
}
