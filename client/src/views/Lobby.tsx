import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  Plus,
  Shield,
  Users,
} from "lucide-react";
import type { Difficulty, PublicPlayer, PublicRoom } from "@unmasked/shared";
import { socket } from "../socket";
import { InviteModal, useInviteUrl } from "../components/InviteModal";

const colors = [
  "#ff4e5c",
  "#54c7ff",
  "#ad86ff",
  "#f5b64c",
  "#51d5a4",
  "#ff8f58",
  "#f472b6",
  "#a3e635",
  "#38bdf8",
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
  const { inviteUrl } = useInviteUrl(room.code);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [aiCount, setAiCount] = useState<1 | 2>(1);
  const [topicCategory, setTopicCategory] = useState(room.topicCategory || "any");
  const [customTopic, setCustomTopic] = useState("");

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard?.writeText(value);
      setter(true);
      setTimeout(() => setter(false), 1800);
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
            Share the link or room code. Someone in this room is already lying.
          </p>
        </div>
        <div className="roomcode">
          <small>ROOM CODE</small>
          <b>{room.code}</b>
          <div className="roomcode-actions">
            <button
              type="button"
              aria-label="Copy room code"
              onClick={() => copyText(room.code, setCopiedCode)}
              title="Copy room code"
            >
              {copiedCode ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedCode ? "COPIED" : "CODE"}</span>
            </button>
            <button
              type="button"
              aria-label="Copy invite link"
              onClick={() => copyText(inviteUrl, setCopiedLink)}
              title="Copy invite link"
            >
              {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
              <span>{copiedLink ? "COPIED" : "LINK"}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="players">
        {room.players.map((p, i) => (
          <div className="playercard" key={p.id}>
            <div
              className="avatar"
              style={{ background: colors[i % colors.length] }}
            >
              <span>{p.name[0]?.toUpperCase()}</span>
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
        {room.players.length < 8 && (
          <button
            type="button"
            className="playercard invite-slot"
            onClick={() => setShowInvite(true)}
            aria-label="Invite players with link"
          >
            <div className="invite-slot-icon">
              <Plus size={20} />
            </div>
            <div>
              <b>INVITE PLAYERS</b>
              <small>COPY INVITE LINK</small>
            </div>
          </button>
        )}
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

      {showInvite && (
        <InviteModal roomCode={room.code} onClose={() => setShowInvite(false)} />
      )}
    </div>
  );
}
