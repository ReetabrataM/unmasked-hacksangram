import React, { useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";

/**
 * Virtual touch joystick + contextual action button for phones/tablets.
 */
export function Joystick({
  actionLabel,
  actionDisabled,
  onAction,
}: {
  actionLabel?: string | null;
  actionDisabled?: boolean;
  onAction?: () => void;
}) {
  const setJoystickVec = useGameStore((s) => s.setJoystickVec);
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activeRef = useRef(false);

  const updateFromPoint = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    setJoystickVec(dx / maxR, dy / maxR);
  };

  const reset = () => {
    activeRef.current = false;
    setKnob({ x: 0, y: 0 });
    setJoystickVec(0, 0);
  };

  return (
    <div className="mobile-controls">
      <div
        ref={padRef}
        className="joystick-pad"
        onTouchStart={(e) => {
          activeRef.current = true;
          const t = e.touches[0];
          if (t) updateFromPoint(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          if (!activeRef.current) return;
          const t = e.touches[0];
          if (t) updateFromPoint(t.clientX, t.clientY);
        }}
        onTouchEnd={reset}
        onTouchCancel={reset}
        onPointerDown={(e) => {
          activeRef.current = true;
          updateFromPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!activeRef.current) return;
          updateFromPoint(e.clientX, e.clientY);
        }}
        onPointerUp={reset}
        onPointerCancel={reset}
      >
        <div
          className="joystick-knob"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {actionLabel && (
        <button
          type="button"
          className="mobile-action-btn"
          disabled={actionDisabled}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
