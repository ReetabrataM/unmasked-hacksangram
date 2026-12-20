import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import type { PublicRoom } from "@unmasked/shared";

export function ResultCardModal({
  room,
  onClose,
}: {
  room: PublicRoom;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  const aiNames = room.players
    .filter((p) => p.isAI)
    .map((p) => p.name)
    .join(" & ");
  const verdict = room.outcome?.humansWin
    ? "HUMANITY CLEARED"
    : "THE MASK SURVIVED";
  const bestCall =
    room.aiTimeline && room.aiTimeline.length > 0
      ? [...room.aiTimeline].sort((a, b) => b.suspicion - a.suspicion)[0]
      : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = 600;
    canvas.width = W;
    canvas.height = H;

    // Background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#090b12");
    bg.addColorStop(0.55, "#121631");
    bg.addColorStop(1, "#07080d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle border & glow
    ctx.strokeStyle = "rgba(108,140,255,0.55)";
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Brand
    ctx.fillStyle = "#8ea6ff";
    ctx.font = "700 24px monospace";
    ctx.fillText(`◈ UNMASKED  //  ${room.caseIntro.caseNumber}`, 64, 84);

    // Verdict
    ctx.fillStyle = room.outcome?.humansWin ? "#8fe3ff" : "#c4b5fd";
    ctx.font = "800 58px sans-serif";
    ctx.fillText(verdict, 64, 162);

    // Topic
    ctx.fillStyle = "#f2f4fc";
    ctx.font = "600 24px sans-serif";
    ctx.fillText(`CASE: ${room.topic.slice(0, 62)}`, 64, 218);

    // AI revealed
    ctx.fillStyle = "#9aa3c2";
    ctx.font = "600 20px monospace";
    ctx.fillText(`UNDERCOVER AI: ${aiNames || "UNKNOWN"}`, 64, 268);
    if (room.wordPair) {
      ctx.fillStyle = "#77d9ff";
      ctx.fillText(
        `WORD PAIR: ${room.wordPair.humanWord} vs ${room.wordPair.aiWord}`,
        64,
        304,
      );
    }

    // Best moment / quote
    if (bestCall) {
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(64, 340, 590, 128);
      ctx.strokeStyle = "rgba(155,130,255,0.6)";
      ctx.lineWidth = 2;
      ctx.strokeRect(64, 340, 590, 128);
      ctx.fillStyle = "#c4b5fd";
      ctx.font = "700 16px monospace";
      ctx.fillText(
        `PEAK SUSPICION MOMENT · ${bestCall.suspicion}% · ${bestCall.strategy.toUpperCase()}`,
        84,
        376,
      );
      ctx.fillStyle = "#eef1ff";
      ctx.font = "400 20px sans-serif";
      const excerpt = `"${bestCall.excerpt.slice(0, 68)}"`;
      ctx.fillText(excerpt, 84, 418);
    }

    // Suspicion curve box
    const gx = 688;
    const gy = 340;
    const gw = 328;
    const gh = 128;
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(gx, gy, gw, gh);
    ctx.fillStyle = "#9aa3c2";
    ctx.font = "600 13px monospace";
    ctx.fillText("SUSPICION CURVE", gx + 14, gy + 24);

    const timeline = room.aiTimeline ?? [];
    if (timeline.length > 0) {
      ctx.beginPath();
      ctx.strokeStyle = "#8ea6ff";
      ctx.lineWidth = 3;
      timeline.forEach((t, i) => {
        const px =
          timeline.length === 1
            ? gx + gw / 2
            : gx + 16 + (i / (timeline.length - 1)) * (gw - 32);
        const py = gy + gh - 16 - (Math.max(0, Math.min(100, t.suspicion)) / 100) * (gh - 52);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Footer
    ctx.fillStyle = "#8f97b8";
    ctx.font = "600 18px monospace";
    ctx.fillText(
      `ROOM ${room.code}  ·  ${room.players.length} PLAYERS  ·  ${room.messages.length} STATEMENTS`,
      64,
      534,
    );
  }, [room, aiNames, verdict, bestCall]);

  const downloadPng = () => {
    const url = canvasRef.current?.toDataURL("image/png");
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `unmasked-${room.code}.png`;
    a.click();
  };

  const copySummary = async () => {
    const text = `UNMASKED (${room.caseIntro.caseNumber}) — ${verdict}! AI was ${aiNames || "Unknown"}. Topic: "${room.topic}"${bestCall ? ` | Peak suspicion: ${bestCall.suspicion}%` : ""}`;
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="sideop-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Shareable result card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sideop-window result-card-modal">
        <button
          type="button"
          className="modal-close"
          aria-label="Close result card"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <span className="tiny">SHAREABLE CASE CARD</span>
        <h2>Export your verdict.</h2>
        <canvas ref={canvasRef} className="result-canvas" />
        <div className="invite-modal-actions">
          <button type="button" className="primary invite-copy-btn" onClick={downloadPng}>
            <Download size={14} /> DOWNLOAD PNG
          </button>
          <button type="button" className="outline" onClick={copySummary}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "COPIED" : "COPY SUMMARY"}
          </button>
        </div>
      </div>
    </div>
  );
}
