import { CANDLES, WORLD_HEIGHT, WORLD_WIDTH } from "@unmasked/shared";

/**
 * Draws a soft candlelight vision overlay on a dynamic canvas texture.
 * Never pitch black so mobile screens stay comfortably readable.
 */
export class LightingLayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(scale = 0.25) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = Math.ceil(WORLD_WIDTH * scale);
    this.canvas.height = Math.ceil(WORLD_HEIGHT * scale);
    this.scale = scale;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("Could not create lighting canvas");
    this.ctx = ctx;
  }

  private readonly scale: number;

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  render(
    guests: Array<{ x: number; y: number }>,
    timeMs: number,
    reducedEffects: boolean,
  ): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const s = this.scale;
    const ctx = this.ctx;

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    // Soft midnight indigo ambient veil — dim, never pitch black
    ctx.fillStyle = reducedEffects
      ? "rgba(8, 10, 22, 0.28)"
      : "rgba(8, 10, 24, 0.56)";
    ctx.fillRect(0, 0, w, h);

    // Punch warm circular cutouts around candles & guests
    ctx.globalCompositeOperation = "destination-out";

    const flicker = reducedEffects ? 0 : Math.sin(timeMs * 0.008) * 6;

    for (const c of CANDLES) {
      const rx = c.x * s;
      const ry = c.y * s;
      const rr = (c.radius + flicker) * s;
      const grad = ctx.createRadialGradient(rx, ry, rr * 0.1, rx, ry, rr);
      grad.addColorStop(0, "rgba(0,0,0,0.92)");
      grad.addColorStop(0.6, "rgba(0,0,0,0.45)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const g of guests) {
      const rx = g.x * s;
      const ry = g.y * s;
      const rr = 140 * s;
      const grad = ctx.createRadialGradient(rx, ry, rr * 0.15, rx, ry, rr);
      grad.addColorStop(0, "rgba(0,0,0,0.96)");
      grad.addColorStop(0.65, "rgba(0,0,0,0.5)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
