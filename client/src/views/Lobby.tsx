import React, { Suspense, useEffect, useState } from "react";
import {
  ArrowRight,
  Box,
  Calendar,
  Check,
  Copy,
  Link2,
  Plus,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import type {
  Appearance,
  DailyChallenge,
  Difficulty,
  ExperienceMode,
  GameMode,
  LanguagePack,
  LeaderboardEntry,
  PublicPlayer,
  PublicRoom,
  RoundFormat,
} from "@unmasked/shared";
import { SERVER_URL, socket } from "../socket";
import { InviteModal, useInviteUrl } from "../components/InviteModal";
import { BADGE_DEFS, loadStats } from "../utils/badges";
import { GameCanvas } from "../game/GameCanvas";
import { CustomizeMask } from "../ui/CustomizeMask";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";

const Manor3D = React.lazy(() => import("../game3d/Manor3D"));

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

const CATEGORIES = ["any", "ethics", "tech", "culture", "hypothetical", "desi", "bangla"];
const ROUND_FORMATS: Array<{ value: RoundFormat; label: string }> = [
  { value: "free_chat", label: "OPEN DEBATE" },
  { value: "one_sentence", label: "ONE SENTENCE" },
  { value: "two_truths", label: "TWO TRUTHS & A LIE" },
  { value: "finish_story", label: "FINISH THE STORY" },
  { value: "rapid_fire", label: "RAPID FIRE (10S)" },
  { value: "hot_take", label: "HOT TAKE" },
];

export function LobbyView({
  room,
  me,
  isHost,
  onLeave,
  renderMode = "3d",
  onToggleRenderMode,
}: {
  room: PublicRoom;
  me?: PublicPlayer;
  isHost: boolean;
  onLeave: () => void;
  renderMode?: "3d" | "2d";
  onToggleRenderMode?: () => void;
}) {
  const { inviteUrl } = useInviteUrl(room.code);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [daily, setDaily] = useState<DailyChallenge | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const [difficulty, setDifficulty] = useState<Difficulty>(room.difficulty || "normal");
  const [aiCount, setAiCount] = useState<1 | 2>(room.aiCount || 1);
  const [mode, setMode] = useState<GameMode>(room.mode || "classic");
  const [experience, setExperience] = useState<ExperienceMode>(room.experience || "manor");
  const [language, setLanguage] = useState<LanguagePack>(room.language || "english");
  const [roundFormat, setRoundFormat] = useState<RoundFormat>(room.roundFormat || "free_chat");
  const [rotateRounds, setRotateRounds] = useState<boolean>(room.rotateRounds ?? true);
  const [enableMole, setEnableMole] = useState<boolean>(room.enableMole ?? true);
  const [enablePowers, setEnablePowers] = useState<boolean>(room.enablePowers ?? true);
  const [enableDefense, setEnableDefense] = useState<boolean>(room.enableDefense ?? true);
  const [topicCategory, setTopicCategory] = useState(room.topicCategory || "any");
  const [customTopic, setCustomTopic] = useState("");

  const stats = loadStats();

  useEffect(() => {
    fetch(`${SERVER_URL}/daily`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { challenge?: DailyChallenge; leaderboard?: LeaderboardEntry[] } | null) => {
        if (d?.challenge) setDaily(d.challenge);
        if (Array.isArray(d?.leaderboard)) setLeaderboard(d.leaderboard);
      })
      .catch(() => {});
  }, []);

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard?.writeText(value);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const applySettings = (patch: Record<string, unknown>) => {
    socket.emit("room:settings", { code: room.code, ...patch });
  };

  useEffect(() => {
    if (room.experience) setExperience(room.experience);
  }, [room.experience]);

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
            >
              {copiedCode ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedCode ? "COPIED" : "CODE"}</span>
            </button>
            <button
              type="button"
              aria-label="Copy invite link"
              onClick={() => copyText(inviteUrl, setCopiedLink)}
            >
              {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
              <span>{copiedLink ? "COPIED" : "LINK"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Personal badges & streaks summary */}
      <div className="stats-bar">
        <span>
          <Trophy size={13} /> {stats.wins} WINS / {stats.games} GAMES · STREAK{" "}
          <b>{stats.currentStreak}</b> (BEST {stats.bestStreak})
        </span>
        <div className="badge-strip">
          {stats.badges.length === 0 ? (
            <small>Play matches to unlock badges</small>
          ) : (
            stats.badges.map((id) => (
              <span key={id} className="badge-pill" title={BADGE_DEFS[id].desc}>
                {BADGE_DEFS[id].label}
              </span>
            ))
          )}
        </div>
        <button
          type="button"
          className="daily-btn"
          onClick={() => setShowDaily((v) => !v)}
        >
          <Calendar size={13} /> DAILY CHALLENGE
        </button>
      </div>

      {showDaily && daily && (
        <div className="daily-card">
          <div>
            <span className="tiny">DAILY // {daily.date}</span>
            <h3>{daily.caseIntro.title}</h3>
            <p className="muted">
              Format: <b>{daily.roundFormat.replace("_", " ").toUpperCase()}</b> ·
              Language: <b>{daily.language.toUpperCase()}</b> · Difficulty:{" "}
              <b>{daily.difficulty.toUpperCase()}</b>
            </p>
            {isHost && (
              <button
                type="button"
                className="primary"
                onClick={() =>
                  socket.emit("room:start", {
                    code: room.code,
                    isDailyChallenge: true,
                    enableMole,
                    enablePowers,
                    enableDefense,
                  })
                }
              >
                LAUNCH DAILY CHALLENGE <ArrowRight size={15} />
              </button>
            )}
          </div>
          <div className="daily-board">
            <span className="tiny">TODAY&apos;S LEADERBOARD</span>
            {leaderboard.length === 0 ? (
              <small className="muted">No entries yet — be first!</small>
            ) : (
              leaderboard.slice(0, 5).map((e, idx) => (
                <div className="score-row" key={`${e.name}-${idx}`}>
                  <span>
                    #{idx + 1} {e.name}
                  </span>
                  <b>{e.score} PTS</b>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Starting Game Version Picker: 3D Manor Mode vs Chat Mode */}
      <div className="experience-picker" role="group" aria-label="Choose starting game version">
        <button
          type="button"
          className={`exp-card ${experience === "manor" ? "active" : ""}`}
          disabled={!isHost}
          onClick={() => {
            setExperience("manor");
            applySettings({ experience: "manor" });
          }}
        >
          <span className="exp-badge">
            <Box size={13} /> 3D MANOR MODE
          </span>
          <b>Blackwood Manor (Current)</b>
          <small>
            Walk the 3DS-style manor, complete errands, ring the Midnight Bell,
            and chat live in the right-hand room feed.
          </small>
        </button>
        <button
          type="button"
          className={`exp-card ${experience === "chat" ? "active" : ""}`}
          disabled={!isHost}
          onClick={() => {
            setExperience("chat");
            applySettings({ experience: "chat" });
          }}
        >
          <span className="exp-badge exp-badge-chat">
            <Sparkles size={13} /> CHAT MODE
          </span>
          <b>Classic Debate Room</b>
          <small>
            Jump straight into fast-paced text debate with whispers, accusation
            points, powers & voting. Switch to Manor anytime.
          </small>
        </button>
      </div>
      <p className="exp-hint">
        {isHost
          ? "Pick the starting mode for this room. Players can switch freely between Manor Mode and Chat Mode anytime with all chat preserved."
          : `Host selected ${experience === "chat" ? "Chat Mode" : "3D Manor Mode"}. You can switch freely once the match begins with all chat preserved.`}
      </p>

      {experience === "manor" && (
      <div className="foyer-stage">
        {renderMode === "3d" ? (
          <Suspense fallback={<GameCanvas />}>
            <Manor3D />
          </Suspense>
        ) : (
          <GameCanvas />
        )}
        <div className="foyer-overlay-label">
          <span>
            THE FOYER · {renderMode === "3d" ? "3DS VIEW" : "2D VIEW"} · WALK
            WITH WASD / ARROWS
          </span>
        </div>
        <div className="foyer-stage-actions">
          {onToggleRenderMode && (
            <button
              type="button"
              className="foyer-mode-btn"
              onClick={onToggleRenderMode}
              title="Toggle 3D Nintendo 3DS / 2D Pixel view"
            >
              <Box size={13} /> {renderMode === "3d" ? "SWITCH TO 2D" : "SWITCH TO 3DS"}
            </button>
          )}
          <button
            type="button"
            className="foyer-customize-btn"
            onClick={() => setShowCustomize((v) => !v)}
          >
            <Sparkles size={13} /> {showCustomize ? "HIDE MASK STUDIO" : "CUSTOMIZE MASK"}
          </button>
        </div>
      </div>
      )}

      {showCustomize && me && (
        <CustomizeMask
          appearance={me.appearance}
          onChange={(next: Appearance) =>
            socket.emit("appearance:set", { code: room.code, appearance: next })
          }
        />
      )}

      <div className="players">
        {room.players.map((p) => (
          <div className="playercard" key={p.id}>
            <img
              src={renderPortraitDataUrl(p.appearance, 3)}
              alt={`${p.name}'s mask`}
              className="pixel-img guest-portrait-thumb"
            />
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
        {room.players.length < 9 && (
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
            <label className="tiny" htmlFor="mode">
              GAME MODE
            </label>
            <select
              id="mode"
              value={mode}
              onChange={(e) => {
                const v = e.target.value as GameMode;
                setMode(v);
                applySettings({ mode: v });
              }}
            >
              <option value="classic">CLASSIC DEBATE</option>
              <option value="undercover">UNDERCOVER WORD PAIR</option>
            </select>
          </div>
          <div className="setting-group">
            <label className="tiny" htmlFor="language">
              LANGUAGE PACK
            </label>
            <select
              id="language"
              value={language}
              onChange={(e) => {
                const v = e.target.value as LanguagePack;
                setLanguage(v);
                applySettings({ language: v });
              }}
            >
              <option value="english">ENGLISH</option>
              <option value="hinglish">HINGLISH</option>
              <option value="banglish">BANGLISH</option>
            </select>
          </div>
          <div className="setting-group">
            <label className="tiny" htmlFor="roundFormat">
              ROUND FORMAT
            </label>
            <select
              id="roundFormat"
              value={roundFormat}
              onChange={(e) => {
                const v = e.target.value as RoundFormat;
                setRoundFormat(v);
                applySettings({ roundFormat: v });
              }}
            >
              {ROUND_FORMATS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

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
              <option value="hard">HARD (MIMICRY)</option>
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

          <div className="setting-group wide-setting toggles-row">
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={rotateRounds}
                onChange={(e) => {
                  setRotateRounds(e.target.checked);
                  applySettings({ rotateRounds: e.target.checked });
                }}
              />
              ROTATE FORMATS
            </label>
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={enableMole}
                onChange={(e) => {
                  setEnableMole(e.target.checked);
                  applySettings({ enableMole: e.target.checked });
                }}
              />
              HUMAN MOLE (3+)
            </label>
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={enablePowers}
                onChange={(e) => {
                  setEnablePowers(e.target.checked);
                  applySettings({ enablePowers: e.target.checked });
                }}
              />
              ROLE POWERS
            </label>
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={enableDefense}
                onChange={(e) => {
                  setEnableDefense(e.target.checked);
                  applySettings({ enableDefense: e.target.checked });
                }}
              />
              DEFENSE SPEECHES
            </label>
          </div>

          {mode === "classic" && (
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
                  customTopic.trim() &&
                  applySettings({ customTopic: customTopic.trim() })
                }
              />
            </div>
          )}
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
                mode,
                experience,
                language,
                roundFormat,
                rotateRounds,
                enableMole,
                enablePowers,
                enableDefense,
                topicCategory,
                customTopic: customTopic.trim() || undefined,
              })
            }
          >
            {room.players.length === 2 ? "START SOLO HUNT" : "START THE HUNT"}{" "}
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
        <span>{room.players.length} INVESTIGATORS CONNECTED</span>
        <button className="ghost" onClick={onLeave}>
          LEAVE
        </button>
      </div>

      <div className="atmosphere">
        <img src="/assets/war-room.png" alt="Blackwood Manor foyer" />
        <div>
          <span className="tiny">THE RULES ARE SIMPLE</span>
          <p>
            Walk Blackwood Manor, complete errands to fill the Evening Meter,
            ring the Midnight Bell, compare alibis, and unmask the hidden guest.
          </p>
        </div>
      </div>

      {showInvite && (
        <InviteModal roomCode={room.code} onClose={() => setShowInvite(false)} />
      )}
    </div>
  );
}
