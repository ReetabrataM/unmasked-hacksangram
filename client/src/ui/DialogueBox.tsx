import React, { useEffect, useMemo, useRef, useState } from "react";
import { Globe, Lock, Send, X } from "lucide-react";
import {
  getPalette,
  type Interrogation,
  type PublicPlayer,
  type PublicRoom,
} from "@unmasked/shared";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";
import { socket } from "../socket";

const QUICK_LINES = [
  "Where were you just now?",
  "Who did you pass?",
  "What's your take?",
  "Doing errands?",
];

/**
 * Nintendo 3DS / Pokémon Omega Ruby & Alpha Sapphire-inspired dialogue plate.
 * Features an overlapping slanted nameplate tab with the guest's palette gem,
 * elevated portrait stage, smooth typewriter reveal with bouncing continue caret,
 * Ruby-gold PUBLIC vs Sapphire-aqua WHISPER plate themes, and compact thread log.
 */
export function DialogueBox({
  room,
  playerId,
  guest,
  typingIds,
  incomingPrompt,
  onClearPrompt,
  onClose,
}: {
  room: PublicRoom;
  playerId: string;
  guest: PublicPlayer;
  typingIds: string[];
  incomingPrompt?: Interrogation | null;
  onClearPrompt?: () => void;
  onClose: () => void;
}) {
  const [channel, setChannel] = useState<"public" | "whisper">("public");
  const [text, setText] = useState("");
  const [replyError, setReplyError] = useState("");
  const [typedCount, setTypedCount] = useState(0);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const whisperBudget = room.myWhisperBudget ?? 0;
  const isTyping = typingIds.includes(guest.id);
  const portrait = renderPortraitDataUrl(guest.appearance, 4);
  const palette = getPalette(guest.appearance.paletteId);

  // Merge public messages involving this guest + strictly private whispers with this guest
  const thread = useMemo(() => {
    const publicLines = room.messages
      .filter(
        (m) =>
          m.playerId === guest.id ||
          (m.playerId === playerId && m.text.startsWith(`@${guest.name}`)),
      )
      .slice(-8)
      .map((m) => ({
        id: m.id,
        kind: "public" as const,
        fromName: m.name,
        text: m.text,
        at: m.at,
      }));

    const privateLines = room.myWhispers
      .filter(
        (w) =>
          (w.fromId === playerId && w.toId === guest.id) ||
          (w.fromId === guest.id && w.toId === playerId),
      )
      .map((w) => ({
        id: w.id,
        kind: "whisper" as const,
        fromName: w.fromName,
        text: w.text,
        at: w.at,
      }));

    return [...publicLines, ...privateLines].sort((a, b) => a.at - b.at).slice(-10);
  }, [room.messages, room.myWhispers, guest.id, guest.name, playerId]);

  const latest = thread.length > 0 ? thread[thread.length - 1] : null;
  const activeText = latest
    ? latest.text
    : channel === "whisper"
      ? `Speak softly, friend… only the two of us will hear this whisper. (${whisperBudget}/2 left)`
      : `Good evening! Care to trade notes? Everyone in Blackwood Manor can hear public talk.`;
  const activeKey = latest ? latest.id : `empty:${channel}:${guest.id}`;
  const earlierLines = thread.length > 1 ? thread.slice(0, -1).slice(-4) : [];

  // Smooth ORAS-style typewriter reveal for the active dialogue line
  useEffect(() => {
    setTypedCount(0);
    const stepMs = 20;
    const id = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= activeText.length) {
          window.clearInterval(id);
          return prev;
        }
        return prev + 1;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [activeKey, activeText]);

  const typingDone = typedCount >= activeText.length;

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [earlierLines.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sendMessage = (content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    setReplyError("");

    if (incomingPrompt && incomingPrompt.fromId === guest.id) {
      socket.emit("game:interrogateAnswer", {
        code: room.code,
        interrogationId: incomingPrompt.id,
        text: trimmed,
      });
      setText("");
      onClearPrompt?.();
      return;
    }

    if (channel === "whisper") {
      if (whisperBudget <= 0) {
        setReplyError("You've used both of your private whispers (2/2).");
        return;
      }
      socket.emit(
        "game:whisper",
        { code: room.code, targetId: guest.id, text: trimmed.slice(0, 220) },
        (res) => {
          if (!res?.ok) {
            setReplyError(res?.error || "Could not send whisper");
          } else {
            setText("");
          }
        },
      );
      return;
    }

    socket.emit("game:interrogate", {
      code: room.code,
      targetId: guest.id,
      text: trimmed.slice(0, 200),
    });
    setText("");
  };

  const plateTheme =
    channel === "whisper" ? "oras-theme-sapphire" : "oras-theme-ruby";

  return (
    <div
      className="dialogue-dock"
      role="dialog"
      aria-label={`Conversation with ${guest.name}`}
    >
      <div
        className={`oras-plate ${plateTheme}`}
        style={{ "--guest-coat": palette.coat, "--guest-trim": palette.trim } as React.CSSProperties}
      >
        {/* Overlapping slanted Nameplate tab with palette diamond gem */}
        <div className="oras-nameplate">
          <span className="oras-gem" aria-hidden="true" />
          <b className="oras-nameplate-text">{guest.name}</b>
          <span className="oras-status-dot" data-typing={isTyping ? "true" : "false"} />
          <small className="oras-status-label">
            {isTyping ? "TYPING" : channel === "whisper" ? "PRIVATE" : "IN ROOM"}
          </small>
        </div>

        {/* Channel switcher + close perched neatly on top right border */}
        <div className="oras-top-controls">
          <button
            type="button"
            className={`oras-mode-pill ${channel === "public" ? "active public" : ""}`}
            onClick={() => {
              setChannel("public");
              setReplyError("");
            }}
          >
            <Globe size={11} /> PUBLIC
          </button>
          <button
            type="button"
            className={`oras-mode-pill ${channel === "whisper" ? "active whisper" : ""}`}
            disabled={whisperBudget <= 0}
            onClick={() => {
              setChannel("whisper");
              setReplyError("");
            }}
          >
            <Lock size={11} /> WHISPER ({whisperBudget}/2)
          </button>
          <button
            type="button"
            className="oras-close"
            aria-label="Close conversation"
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>

        {/* Elevated portrait stage breaking slightly above top frame */}
        <div className="oras-body">
          <div className="oras-portrait-stage">
            <div className="oras-portrait-ring" aria-hidden="true" />
            <img
              src={portrait}
              alt={guest.name}
              className={`pixel-img oras-portrait ${isTyping ? "is-talking" : ""}`}
            />
          </div>

          <div className="oras-content">
            {/* Compact prior context ribbon */}
            {earlierLines.length > 0 && (
              <div className="oras-history">
                {earlierLines.map((item) => (
                  <div
                    key={item.id}
                    className={`oras-history-line ${item.kind === "whisper" ? "is-whisper" : ""}`}
                  >
                    <span className={`oras-chip ${item.kind}`}>
                      {item.kind === "whisper" ? "PRIV" : "ROOM"}
                    </span>
                    <b>{item.fromName}:</b> <span>{item.text}</span>
                  </div>
                ))}
                <div ref={feedEndRef} />
              </div>
            )}

            {/* Featured ORAS Typewriter Speech Window */}
            <div
              className="oras-speech-window"
              onClick={() => !typingDone && setTypedCount(activeText.length)}
              title={typingDone ? undefined : "Click to reveal full line"}
            >
              {latest && (
                <div className="oras-speaker-meta">
                  <span className={`oras-chip ${latest.kind}`}>
                    {latest.kind === "whisper" ? "PRIVATE WHISPER" : "PUBLIC ROOM"}
                  </span>
                  <b>{latest.fromName}</b>
                </div>
              )}
              <p className="oras-speech-text">
                {activeText.slice(0, typedCount)}
                {!typingDone && <span className="oras-cursor">▌</span>}
              </p>
              {isTyping ? (
                <span className="oras-typing-dots" aria-label="Replying">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                typingDone && (
                  <span className="oras-caret" aria-hidden="true">
                    ▼
                  </span>
                )
              )}
            </div>

            {/* Slanted tactile quick-reply prompts */}
            <div className="oras-quick-row">
              {QUICK_LINES.map((line) => (
                <button
                  type="button"
                  key={line}
                  className="oras-quick-pill"
                  onClick={() => sendMessage(line)}
                >
                  <span className="oras-diamond" aria-hidden="true">
                    ◆
                  </span>{" "}
                  {line}
                </button>
              ))}
            </div>

            {/* Sleek input composer */}
            <form
              className="oras-form"
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(text);
              }}
            >
              <input
                autoFocus
                maxLength={channel === "whisper" ? 220 : 200}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  incomingPrompt && incomingPrompt.fromId === guest.id
                    ? `Reply to ${guest.name}'s question…`
                    : channel === "whisper"
                      ? `Whisper privately to ${guest.name}… (${whisperBudget} left)`
                      : `Speak publicly to ${guest.name}…`
                }
              />
              <button type="submit" className="oras-send-btn">
                <Send size={13} />{" "}
                {channel === "whisper" ? "WHISPER" : "SPEAK"}
              </button>
            </form>

            {replyError && <small className="oras-error">{replyError}</small>}
          </div>
        </div>
      </div>
    </div>
  );
}
