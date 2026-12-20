import React, { useEffect, useState } from "react";
import { Bell, Clock, Check, MessageSquare, Sparkles, Vote } from "lucide-react";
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
  onAction,
  onHostCallMeeting,
}: {
  room: PublicRoom;
  isHost: boolean;
  onAction: () => void;
  onHostCallMeeting: () => void;
}) {
  const currentRoomId = useGameStore((s) => s.currentRoomId);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const meter = useGameStore((s) => s.eveningMeter);
  const goal = useGameStore((s) => s.eveningGoal);
  const reducedEffects = useGameStore((s) => s.reducedEffects);
  const toggleReducedEffects = useGameStore((s) => s.toggleReducedEffects);
  const showRoomLog = useGameStore((s) => s.showRoomLog);
  const setShowRoomLog = useGameStore((s) => s.setShowRoomLog);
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
            className={`hud-mini-btn ${showRoomLog ? "active" : ""}`}
            onClick={() => setShowRoomLog(!showRoomLog)}
            title="Toggle live public room conversation log"
          >
            <MessageSquare size={12} /> ROOM LOG ({room.messages.length})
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
        </div>
        {showRoomLog && (
          <div className="room-log-drawer">
            <div className="room-log-head">
              <span className="tiny">PUBLIC ROOM FEED</span>
              <small>{room.myWhisperBudget ?? 0}/2 whispers left</small>
            </div>
            <div className="room-log-list">
              {room.messages.length === 0 ? (
                <small className="muted">Walk up to a guest and press E to talk.</small>
              ) : (
                room.messages.slice(-14).map((m) => (
                  <div className="room-log-item" key={m.id}>
                    <b>{m.name}:</b> <span>{m.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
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
