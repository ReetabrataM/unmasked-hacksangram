import React, { useState } from "react";
import { ArrowRight, Check, Copy, Shield, Users } from "lucide-react";
import type { Difficulty, PublicPlayer, PublicRoom } from "@unmasked/shared";
import { socket } from "../socket";

const colors = [
  "#ff4e5c",
  "#54c7ff",
  "#ad86ff",
  "#f5b64c",
  "#51d5a4",
  "#ff8f58",
];

const CATEGORIES = ["any", "ethics", "tech", "culture", "hypothetical"];

export function LobbyView({
  room,
  me,
  isHost,
  onLeave,
}: {
  room: PublicRoom;
  me?: PublicPlayer;
  isHost: boolean;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [aiCount, setAiCount] = useState<1 | 2>(1);
  const [topicCategory, setTopicCategory] = useState(room.topicCategory || "any");
  const [customTopic, setCustomTopic] = useState("");

  const copyCode = async () => {
    try {
      await navigator.clipboard?.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const applySettings = (patch: {
    difficulty?: Difficulty;
    aiCount?: 1 | 2;
    topicCategory?: string;
    customTopic?: string;
  }) => {
    socket.emit("room:settings", { code: room.code, ...patch });
  };

  return (
    <div className="lobby">
      <div className="lobbytop">
        <div>
          <span className="eyebrow">
            <Users size={14} /> PRIVATE INVESTIGATION
          </span>
          <h2>Assemble the room.</h2>
          <p className="muted">
            Share the code. Someone in this room is already lying.
          </p>
        </div>
        <div className="roomcode">
          <small>ROOM CODE</small>
          <b>{room.code}</b>
          <button
            type="button"
            aria-label="Copy room code"
            onClick={copyCode}
            title={copied ? "Copied!" : "Copy room code"}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
        </div>
      </div>

      <div className="players">
        {room.players.map((p, i) => (
          <div className="playercard" key={p.id}>
            <div
              className="avatar"
              style={{ background: colors[i % colors.length] }}
            >
              {p.name[0]}
            </div>
            <div>
              <b>{p.name}</b>
              <small>
                {p.id === me?.id
                  ? "YOU"
                  : p.id === room.hostId
                    ? "HOST"
                    : p.ready
                      ? "READY"
                      : "WAITING"}
              </small>
            </div>
            <span className={p.connected ? "online" : "offline"} />
          </div>
        ))}
      </div>

      {isHost && (
        <div className="lobby-settings">
          <div className="setting-group">
            <label className="tiny" htmlFor="difficulty">
              AI DIFFICULTY
            </label>
            <select
              id="difficulty"
              value={difficulty}
              onChange={(e) => {
                const v = e.target.value as Difficulty;
                setDifficulty(v);
                applySettings({ difficulty: v });
              }}
            >
              <option value="easy">EASY</option>
              <option value="normal">NORMAL</option>
              <option value="hard">HARD</option>
            </select>
          </div>
          <div className="setting-group">
            <label className="tiny" htmlFor="aiCount">
              AI COUNT
            </label>
            <select
              id="aiCount"
              value={aiCount}
              onChange={(e) => {
                const v = Number(e.target.value) as 1 | 2;
                setAiCount(v);
                applySettings({ aiCount: v });
              }}
            >
              <option value={1}>1 AI</option>
              <option value={2} disabled={room.players.length < 3}>
                2 AI (3+ HUMANS)
              </option>
            </select>
          </div>
          <div className="setting-group">
            <label className="tiny" htmlFor="topicCategory">
              TOPIC CATEGORY
            </label>
            <select
              id="topicCategory"
              value={topicCategory}
              onChange={(e) => {
                const v = e.target.value;
                setTopicCategory(v);
                applySettings({ topicCategory: v, customTopic: "" });
              }}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="setting-group wide-setting">
            <label className="tiny" htmlFor="customTopic">
              CUSTOM TOPIC (OPTIONAL)
            </label>
            <input
              id="customTopic"
              maxLength={160}
              placeholder="Or type your own debate prompt..."
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              onBlur={() =>
                customTopic.trim() && applySettings({ customTopic: customTopic.trim() })
              }
            />
          </div>
        </div>
      )}

      <div className="lobbyactions">
        {isHost ? (
          <button
            className="primary"
            onClick={() =>
              socket.emit("room:start", {
                code: room.code,
                difficulty,
                aiCount,
                topicCategory,
                customTopic: customTopic.trim() || undefined,
              })
            }
          >
            {room.players.length === 1 ? "START SOLO HUNT" : "START THE HUNT"}{" "}
            <ArrowRight size={17} />
          </button>
        ) : (
          <button
            className="primary"
            onClick={() => socket.emit("room:ready", { code: room.code })}
          >
            {me?.ready ? "READY — WAITING" : "I AM READY"}{" "}
            <Shield size={16} />
          </button>
        )}
        <span>{room.players.length}/8 INVESTIGATORS CONNECTED</span>
        <button className="ghost" onClick={onLeave}>
          LEAVE
        </button>
      </div>

      <div className="atmosphere">
        <img src="/assets/war-room.png" alt="Underground interrogation war room" />
        <div>
          <span className="tiny">THE RULES ARE SIMPLE</span>
          <p>
            Discuss the topic. Detect the contradiction. Vote privately. The AI
            is never labelled.
          </p>
        </div>
      </div>
    </div>
  );
}
