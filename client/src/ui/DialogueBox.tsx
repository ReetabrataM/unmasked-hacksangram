import React, { useEffect, useMemo, useRef, useState } from "react";
import { Globe, Lock, Send, X } from "lucide-react";
import type { Interrogation, PublicPlayer, PublicRoom } from "@unmasked/shared";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";
import { socket } from "../socket";

const QUICK_LINES = [
  "Where were you just now?",
  "Who did you pass?",
  "What's your take?",
  "Doing errands?",
];

/**
 * Pokemon/RPG-style dialogue box opened when approaching or clicking a guest
 * sprite in Blackwood Manor.
 * - PUBLIC posts to the shared room feed visible to everyone.
 * - WHISPER sends a strictly private 1-on-1 message using the 2-per-match budget.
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
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const whisperBudget = room.myWhisperBudget ?? 0;
  const isTyping = typingIds.includes(guest.id);
  const portrait = renderPortraitDataUrl(guest.appearance, 4);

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

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread.length]);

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

    // Answering a pending direct question takes precedence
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

    // Public conversation: visible to everyone in the room feed!
    socket.emit("game:interrogate", {
      code: room.code,
      targetId: guest.id,
      text: trimmed.slice(0, 200),
    });
    setText("");
  };

  return (
    <div
      className="dialogue-dock"
      role="dialog"
      aria-label={`Conversation with ${guest.name}`}
    >
      <div className="dialogue-box">
        <div className="dialogue-portrait-col">
          <img src={portrait} alt={guest.name} className="pixel-img dialogue-portrait" />
          <b className="dialogue-name">{guest.name}</b>
        </div>

        <div className="dialogue-main">
          <div className="dialogue-header">
            <div className="dialogue-tabs">
              <button
                type="button"
                className={channel === "public" ? "active public" : ""}
                onClick={() => {
                  setChannel("public");
                  setReplyError("");
                }}
              >
                <Globe size={12} /> PUBLIC (ROOM SEES)
              </button>
              <button
                type="button"
                className={channel === "whisper" ? "active whisper" : ""}
                disabled={whisperBudget <= 0}
                onClick={() => {
                  setChannel("whisper");
                  setReplyError("");
                }}
              >
                <Lock size={12} /> WHISPER ({whisperBudget}/2 LEFT)
              </button>
            </div>
            <button
              type="button"
              className="dialogue-close"
              aria-label="Close conversation"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>

          <div className="dialogue-feed">
            {thread.length === 0 ? (
              <p className="dialogue-empty">
                {channel === "public"
                  ? `Start a conversation with ${guest.name}. Everyone in Blackwood Manor can read public talk.`
                  : `Send a private whisper to ${guest.name}. Only the two of you can read it.`}
              </p>
            ) : (
              thread.map((item) => (
                <div
                  key={item.id}
                  className={`dialogue-line ${item.kind === "whisper" ? "is-whisper" : ""}`}
                >
                  <span className={`dialogue-tag ${item.kind}`}>
                    {item.kind === "whisper" ? "PRIVATE" : "ROOM"}
                  </span>
                  <b>{item.fromName}:</b> <span>{item.text}</span>
                </div>
              ))
            )}
            {isTyping && (
              <div className="dialogue-typing">
                {guest.name} is replying…
              </div>
            )}
            <div ref={feedEndRef} />
          </div>

          <div className="dialogue-quick">
            {QUICK_LINES.map((line) => (
              <button
                type="button"
                key={line}
                onClick={() => sendMessage(line)}
              >
                {line}
              </button>
            ))}
          </div>

          <form
            className="dialogue-form"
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
                    : `Say to ${guest.name} (visible to entire room)…`
              }
            />
            <button type="submit" className="primary dialogue-send">
              <Send size={13} />{" "}
              {channel === "whisper" ? "WHISPER" : "SPEAK"}
            </button>
          </form>

          {replyError && <small className="error">{replyError}</small>}
        </div>
      </div>
    </div>
  );
}
