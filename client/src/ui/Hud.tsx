import React, { useEffect, useState } from "react";
import { Bell, Box, Clock, Check, MessageSquare, Sparkles, Vote } from "lucide-react";
import { ERRAND_STATIONS, MANOR_ROOMS, type PublicRoom } from "@unmasked/shared";
import { useGameStore } from "../store/gameStore";

function formatClock(endsAt?: number, now = Date.now()): string | null {
  if (!endsAt) return null;
  const sec = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function RoamHud({
  room,
  isHost,
  renderMode,
  onToggleRenderMode,
  onSwitchToChat,
  onAction,
  onHostCallMeeting,
  onLeave,
}: {
  room: PublicRoom;
  isHost: boolean;
  renderMode: "3d" | "2d";
  onToggleRenderMode: () => void;
  onSwitchToChat: () => void;
  onAction: () => void;
  onHostCallMeeting: () => void;
  onLeave: () => void;
}) {
  const currentRoomId = useGameStore((s) => s.currentRoomId);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const meter = useGameStore((s) => s.eveningMeter);
  const goal = useGameStore((s) => s.eveningGoal);
  const reducedEffects = useGameStore((s) => s.reducedEffects);
  const toggleReducedEffects = useGameStore((s) => s.toggleReducedEffects);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const roomName =
    MANOR_ROOMS.find((r) => r.id === currentRoomId)?.name ?? "Grand Ballroom";
  const pct = Math.min(100, Math.round((meter / Math.max(1, goal)) * 100));
  const timer = formatClock(room.phaseEndsAt, now);

  return (
    <div className="roam-hud">
      <div className="hud-top-left">
        <div className="hud-card">
          <span className="tiny">EVENING METER</span>
          <div className="meter-track">
            <div className="meter-fill" style={{ width: `${pct}%` }} />
          </div>
          <small>{pct}% until Midnight</small>
        </div>
        <div className="hud-card errand-list-card">
          <span className="tiny">
            ERRANDS ({room.myCompletedErrands.length}/{ERRAND_STATIONS.length})
          </span>
          {ERRAND_STATIONS.slice(0, 5).map((st) => {
            const done = room.myCompletedErrands.includes(st.id);
            return (
              <div className={`errand-row ${done ? "done" : ""}`} key={st.id}>
                {done ? <Check size={11} /> : <span>○</span>}
                <span>{st.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="hud-top-right">
        <div className="hud-pill">
          <b>{roomName.toUpperCase()}</b>
          {timer && (
            <span className="hud-timer">
              <Clock size={12} /> {timer}
            </span>
          )}
        </div>
        <div className="hud-actions-mini">
          <button
            type="button"
            className="hud-mini-btn switch-mode-btn"
            onClick={onSwitchToChat}
            title="Switch to full Chat Mode with all previous messages preserved"
          >
            <MessageSquare size={12} /> CHAT MODE
          </button>
          <button
            type="button"
            className="hud-mini-btn view-mode-toggle"
            onClick={onToggleRenderMode}
            title="Switch between 3D Nintendo 3DS view and 2D pixel view"
          >
            <Box size={12} /> {renderMode === "3d" ? "3DS" : "2D"}
          </button>
          <button
            type="button"
            className="hud-mini-btn"
            onClick={toggleReducedEffects}
            title="Toggle reduced lighting/particle effects"
          >
            <Sparkles size={12} /> {reducedEffects ? "FX LOW" : "FX FULL"}
          </button>
          {isHost && (
            <button
              type="button"
              className="hud-mini-btn"
              onClick={onHostCallMeeting}
            >
              <Vote size={12} /> CALL TABLE
            </button>
          )}
          <button type="button" className="hud-mini-btn hud-vote-btn" onClick={onHostCallMeeting}>
            <Vote size={12} /> REQUEST VOTE
          </button>
          {isHost && (
            <button type="button" className="hud-mini-btn hud-leave-btn" onClick={onLeave}>
              LEAVE GAME
            </button>
          )}
        </div>
      </div>

      {nearbyPrompt && (
        <div className="hud-interact-bar">
          {nearbyPrompt.kind === "bell" ? (
            <button
              type="button"
              className="primary hud-cta"
              disabled={!nearbyPrompt.canRing}
              onClick={onAction}
            >
              <Bell size={15} />{" "}
              {nearbyPrompt.canRing
                ? "RING MIDNIGHT BELL (E)"
                : nearbyPrompt.reason ?? "BELL UNAVAILABLE"}
            </button>
          ) : nearbyPrompt.kind === "guest" ? (
            <button
              type="button"
              className="primary hud-cta hud-talk-cta"
              onClick={onAction}
            >
              <MessageSquare size={15} /> TALK TO {nearbyPrompt.guestName.toUpperCase()} (E)
            </button>
          ) : (
            <button
              type="button"
              className="primary hud-cta"
              onClick={onAction}
            >
              {nearbyPrompt.station.label.toUpperCase()} (E)
            </button>
          )}
        </div>
      )}

      {room.mode === "undercover" && room.myWord && (
        <div className="hud-secret-word">
          <span className="tiny">SECRET WORD:</span> <b>{room.myWord}</b>
        </div>
      )}

      <div className="landscape-hint">Rotate phone to landscape for best view</div>
    </div>
  );
}
