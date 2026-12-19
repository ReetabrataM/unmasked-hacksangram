import React from "react";
import type { TimelineEntry } from "@unmasked/shared";

export function SuspicionChart({ timeline }: { timeline: TimelineEntry[] }) {
  if (!timeline || timeline.length === 0) {
    return null;
  }

  const width = 320;
  const height = 100;
  const padX = 14;
  const padY = 14;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = timeline.map((entry, idx) => {
    const x =
      timeline.length === 1
        ? width / 2
        : padX + (idx / (timeline.length - 1)) * innerW;
    const y = padY + (1 - Math.max(0, Math.min(100, entry.suspicion)) / 100) * innerH;
    return { x, y, entry };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

  const closestCalls = timeline.filter((t) => t.closestCall).slice(-3);

  return (
    <div className="suspicion-panel">
      <div className="suspicion-head">
        <span className="tiny">AI SUSPICION TIMELINE</span>
        <small>PEAK {Math.max(...timeline.map((t) => t.suspicion))}%</small>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="suspicion-svg"
        role="img"
        aria-label="AI suspicion timeline chart"
      >
        <line
          x1={padX}
          y1={padY + innerH / 2}
          x2={width - padX}
          y2={padY + innerH / 2}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 3"
        />
        <path d={areaPath} fill="rgba(255,89,102,0.18)" />
        <path
          d={linePath}
          fill="none"
          stroke="#ff5966"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((p) => (
          <circle
            key={p.entry.id}
            cx={p.x}
            cy={p.y}
            r={p.entry.closestCall ? 4.5 : 3}
            fill={p.entry.closestCall ? "#f5b64c" : "#ff5966"}
          >
            <title>
              {p.entry.botName} ({p.entry.strategy}): {p.entry.suspicion}% —{" "}
              {p.entry.excerpt}
            </title>
          </circle>
        ))}
      </svg>

      <div className="strategy-strip">
        {timeline.slice(-6).map((t) => (
          <span
            key={t.id}
            className={`strategy-chip ${t.closestCall ? "hot" : ""}`}
            title={t.excerpt}
          >
            {t.strategy.replace("_", " ")} · {t.suspicion}%
          </span>
        ))}
      </div>

      {closestCalls.length > 0 && (
        <div className="closest-calls">
          <span className="tiny">CLOSEST CALLS</span>
          {closestCalls.map((c) => (
            <p key={c.id}>
              <b>{c.botName}</b> ({c.suspicion}% · {c.strategy.replace("_", " ")}
              ): “{c.excerpt}”
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
