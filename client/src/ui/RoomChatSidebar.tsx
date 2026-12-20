import React, { useEffect, useRef, useState } from "react";
import { Globe, Lock, MessageSquare, Send, Users } from "lucide-react";
import type { PublicRoom } from "@unmasked/shared";
import { socket } from "../socket";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";
import { useGameStore } from "../store/gameStore";

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Persistent right-hand conversation sidebar displayed alongside the large
 * Blackwood Manor game screen during roam.
 * - ROOM CHAT: all public manor conversations visible to everyone
 * - WHISPERS: strictly private 1-on-1 messages (2-per-match budget)
 */
export function RoomChatSidebar({
  room,
  playerId,
  typingIds,
  onSwitchToChat,
}: {
  room: PublicRoom;
  playerId: string;
  typingIds: string[];
  onSwitchToChat?: () => void;
}) {
  const [tab, setTab] = useState<"room" | "whispers">("room");
  const [text, setText] = useState("");
  const [whisperTarget, setWhisperTarget] = useState("");
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const setActiveDialogueTargetId = useGameStore((s) => s.setActiveDialogueTargetId);

  const whisperBudget = room.myWhisperBudget ?? 0;
  const activeGuests = room.players.filter(
    (p) => p.id !== playerId && !p.eliminated && p.role === "player",
  );
  const typingNames = typingIds
    .filter((id) => id !== playerId)
    .map((id) => room.players.find((p) => p.id === id)?.name)
    .filter((n): n is string => Boolean(n));

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [room.messages.length, room.myWhispers.length, tab]);

  const sendPublic = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setError("");
    socket.emit("chat:send", { code: room.code, text: trimmed.slice(0, 500) });
    setText("");
  };

  const sendWhisper = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!whisperTarget) {
      setError("Pick a guest to whisper to");
      return;
    }
    if (whisperBudget <= 0) {
      setError("Whisper budget exhausted (2/2)");
      return;
    }
    setError("");
    socket.emit(
      "game:whisper",
      { code: room.code, targetId: whisperTarget, text: trimmed.slice(0, 220) },
      (res) => {
        if (!res?.ok) setError(res?.error || "Could not send whisper");
        else setText("");
      },
    );
  };

  return (
    <aside className="room-sidebar" aria-label="Private room conversation">
      <div className="room-sidebar-head">
        <div>
          <span className="tiny">ROOM {room.code} // LIVE FEED</span>
          <h3>
            <MessageSquare size={15} /> Private Room Chat
          </h3>
        </div>
        <div className="sidebar-head-actions">
          {onSwitchToChat && (
            <button
              type="button"
              className="sidebar-expand-btn"
              onClick={onSwitchToChat}
              title="Open full Chat Mode with all chat history"
            >
              CHAT VIEW
            </button>
          )}
          <span className="sidebar-count">
            <Users size={12} /> {room.players.length}
          </span>
        </div>
      </div>

      {/* Quick guest row — click any portrait to open RPG dialogue box */}
      <div className="sidebar-guests">
        {activeGuests.map((g) => (
          <button
            type="button"
            key={g.id}
            className="sidebar-guest-pill"
            onClick={() => setActiveDialogueTargetId(g.id)}
            title={`Talk to ${g.name}`}
          >
            <img
              src={renderPortraitDataUrl(g.appearance, 2)}
              alt={g.name}
              className="pixel-img"
            />
            <span>{g.name}</span>
          </button>
        ))}
      </div>

      <div className="sidebar-tabs">
        <button
          type="button"
          className={tab === "room" ? "active public" : ""}
          onClick={() => {
            setTab("room");
            setError("");
          }}
        >
          <Globe size={12} /> ROOM ({room.messages.length})
        </button>
        <button
          type="button"
          className={tab === "whispers" ? "active whisper" : ""}
          onClick={() => {
            setTab("whispers");
            setError("");
          }}
        >
          <Lock size={12} /> WHISPERS ({whisperBudget}/2)
        </button>
      </div>

      <div className="sidebar-feed">
        {tab === "room" ? (
          room.messages.length === 0 ? (
            <div className="sidebar-empty">
              Approach any guest in Blackwood Manor or send a message here. Every
              public exchange appears live for the whole room.
            </div>
          ) : (
            room.messages.map((m) => {
              const isSystem = m.playerId === "system";
              const isSelf = m.playerId === playerId;
              const sender = room.players.find((p) => p.id === m.playerId);
              if (isSystem) {
                return (
                  <div className="sb-system" key={m.id}>
                    {m.text}
                  </div>
                );
              }
              return (
                <div
                  key={m.id}
                  className={`sb-msg ${isSelf ? "is-self" : ""}`}
                >
                  {sender && (
                    <img
                      src={renderPortraitDataUrl(sender.appearance, 2)}
                      alt={m.name}
                      className="pixel-img sb-avatar"
                    />
                  )}
                  <div className="sb-msg-body">
                    <div className="sb-msg-meta">
                      <b>{m.name}</b>
                      <time>{formatTime(m.at)}</time>
                    </div>
                    <p>{m.text}</p>
                  </div>
                </div>
              );
            })
          )
        ) : room.myWhispers.length === 0 ? (
          <div className="sidebar-empty">
            No private whispers yet. You have <b>{whisperBudget}/2</b> private
            whispers remaining this match.
          </div>
        ) : (
          room.myWhispers.map((w) => (
            <div key={w.id} className="sb-msg is-whisper">
              <div className="sb-msg-body">
                <div className="sb-msg-meta">
                  <b>
                    <Lock size={10} /> {w.fromName} → {w.toName}
                  </b>
                  <time>{formatTime(w.at)}</time>
                </div>
                <p>{w.text}</p>
              </div>
            </div>
          ))
        )}
        {typingNames.length > 0 && (
          <div className="sb-typing">{typingNames.join(", ")} typing…</div>
        )}
        <div ref={endRef} />
      </div>

      {tab === "whispers" && (
        <div className="sidebar-whisper-target">
          <select
            value={whisperTarget}
            onChange={(e) => setWhisperTarget(e.target.value)}
            disabled={whisperBudget <= 0}
          >
            <option value="">Choose recipient…</option>
            {activeGuests.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <form
        className="sidebar-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (tab === "whispers") sendWhisper();
          else sendPublic();
        }}
      >
        <input
          maxLength={tab === "whispers" ? 220 : 500}
          disabled={tab === "whispers" && whisperBudget <= 0}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            tab === "whispers"
              ? whisperBudget > 0
                ? `Private whisper (${whisperBudget} left)…`
                : "No whispers remaining"
              : "Speak to the whole room…"
          }
        />
        <button
          type="submit"
          className="primary sb-send"
          disabled={tab === "whispers" && whisperBudget <= 0}
          aria-label="Send message"
        >
          <Send size={14} />
        </button>
      </form>
      {error && <small className="error sidebar-error">{error}</small>}
    </aside>
  );
}
