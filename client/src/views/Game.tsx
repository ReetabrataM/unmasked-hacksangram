import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Box,
  BrainCircuit,
  Clock,
  Crosshair,
  EyeOff,
  Flame,
  Link2,
  LockKeyhole,
  MessageCircle,
  MessageSquare,
  Pin,
  Share2,
  ShieldAlert,
  Vote,
  Zap,
} from "lucide-react";
import type {
  Interrogation,
  PowerResult,
  PublicPlayer,
  PublicRoom,
} from "@unmasked/shared";
import { socket } from "../socket";
import { InviteModal } from "../components/InviteModal";
import { SuspicionChart } from "../components/SuspicionChart";
import { ResultCardModal } from "../components/ResultCardModal";
import { AlibiBoard } from "../ui/AlibiBoard";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";
import { playVoteStamp } from "../game/audio/synth";
import { useGameStore } from "../store/gameStore";
import {
  playHeartbeat,
  playPhaseChange,
  playPoint,
  playReveal,
} from "../utils/sound";
import { BADGE_DEFS, recordMatchStats, type BadgeId } from "../utils/badges";

// Cool "signal" palette shared by lobby seats, roster, chat bubbles and vote cards.
const colors = [
  "#8ea6ff",
  "#5cc8ff",
  "#b39dff",
  "#6c8cff",
  "#77d9ff",
  "#a78bfa",
  "#7c9bff",
  "#5ad1f0",
  "#c4b5fd",
];

const REACTION_EMOJIS = ["👀", "🤔", "⚠️", "🧠"] as const;

const ROUND_FORMAT_LABELS: Record<PublicRoom["roundFormat"], string> = {
  free_chat: "OPEN DEBATE",
  one_sentence: "ONE SENTENCE ONLY",
  two_truths: "TWO TRUTHS & A LIE",
  finish_story: "FINISH THE STORY",
  rapid_fire: "RAPID FIRE · 10S",
  hot_take: "HOT TAKE · PICK A SIDE",
};

const ROLE_INFO = {
  none: { label: "INVESTIGATOR", desc: "Read the room and vote out the AI." },
  mole: {
    label: "THE MOLE",
    desc: "Secretly help the AI survive! You win if the AI escapes.",
  },
  detective: {
    label: "DETECTIVE",
    desc: "One-time scan: verify whether a player is HUMAN or AI.",
  },
  silencer: {
    label: "SILENCER",
    desc: "One-time power: mute one suspect for 30 seconds.",
  },
  spotlight: {
    label: "SPOTLIGHT",
    desc: "One-time power: force a player to answer publicly in 20s.",
  },
} as const;

function formatCountdown(endsAt?: number, now = Date.now()): string | null {
  if (!endsAt) return null;
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function GameView({
  room,
  me,
  playerId,
  isHost,
  typingIds,
  incomingPrompt,
  onClearPrompt,
  powerResult,
  onClearPowerResult,
  onSwitchToManor,
  error,
}: {
  room: PublicRoom;
  me?: PublicPlayer;
  playerId: string;
  isHost: boolean;
  typingIds: string[];
  incomingPrompt: Interrogation | null;
  onClearPrompt: () => void;
  powerResult: PowerResult | null;
  onClearPowerResult: () => void;
  onSwitchToManor?: () => void;
  error: string;
}) {
  const [text, setText] = useState("");
  const [stance, setStance] = useState<"agree" | "disagree" | undefined>(undefined);
  const [question, setQuestion] = useState("");
  const [target, setTarget] = useState("");
  const [interrogateReply, setInterrogateReply] = useState("");
  const [whisperTarget, setWhisperTarget] = useState("");
  const [whisperText, setWhisperText] = useState("");
  const [powerTarget, setPowerTarget] = useState("");
  const [powerQuestion, setPowerQuestion] = useState("");
  const [showCaseIntro, setShowCaseIntro] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [showResultCard, setShowResultCard] = useState(false);
  const [showWhispers, setShowWhispers] = useState(false);
  const [sideOp, setSideOp] = useState<
    "memory" | "contradiction" | "trust" | null
  >(null);
  const [sideAnswer, setSideAnswer] = useState("");
  const [sideResult, setSideResult] = useState("");
  const [trustFlags, setTrustFlags] = useState<string[]>([]);
  const [unlockedBadges, setUnlockedBadges] = useState<BadgeId[]>([]);
  const [now, setNow] = useState(Date.now());
  const sightings = useGameStore((s) => s.sightings);

  const typingTimer = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevPhaseRef = useRef(room.phase);
  const lastHeartbeatSec = useRef<number | null>(null);
  const recordedRevealRef = useRef<string | null>(null);

  const isSpectator = !me || me.eliminated || me.role === "spectator";
  const isMuted = Boolean(me?.mutedUntil && me.mutedUntil > now);
  const isDefenseLocked =
    room.phase === "defense" && room.defenseSpeakerId !== playerId;
  const activePrompt = incomingPrompt ?? room.pendingInterrogation ?? null;
  const myRole = room.mySpecialRole ?? "none";
  const roleMeta = ROLE_INFO[myRole];
  const moleAllies =
    room.myMoleAllyIds
      ?.map((id) => room.players.find((p) => p.id === id)?.name)
      .filter(Boolean) ?? [];

  const remainingSec = room.phaseEndsAt
    ? Math.max(0, Math.ceil((room.phaseEndsAt - now) / 1000))
    : null;
  const isUrgent =
    remainingSec !== null &&
    remainingSec > 0 &&
    remainingSec <= 10 &&
    room.phase !== "reveal";

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [room.messages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSideOp(null);
        setShowCaseIntro(false);
        setShowResultCard(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Phase change & reveal audio cues + badge recording
  useEffect(() => {
    if (prevPhaseRef.current !== room.phase) {
      if (room.phase === "reveal") {
        playReveal(Boolean(room.outcome?.humansWin));
      } else {
        playPhaseChange();
      }
      prevPhaseRef.current = room.phase;
    }

    if (room.phase === "reveal" && room.outcome) {
      const key = `${room.code}-${room.startedAt ?? room.round}`;
      if (recordedRevealRef.current !== key) {
        recordedRevealRef.current = key;
        const detectiveCaught =
          powerResult?.type === "detective" && powerResult.isHuman === false;
        const { newlyUnlocked } = recordMatchStats(
          room,
          playerId,
          detectiveCaught,
        );
        setUnlockedBadges(newlyUnlocked);
      }
    }
  }, [room, playerId, powerResult]);

  // Last 10s heartbeat audio pulse
  useEffect(() => {
    if (isUrgent && remainingSec !== null && remainingSec !== lastHeartbeatSec.current) {
      lastHeartbeatSec.current = remainingSec;
      playHeartbeat();
    }
    if (!isUrgent) lastHeartbeatSec.current = null;
  }, [isUrgent, remainingSec]);

  const isChatOpen = room.phase === "discussion" || room.phase === "roam";

  const emitTypingState = (val: string) => {
    if (isSpectator || isMuted || isDefenseLocked || (!isChatOpen && room.phase !== "defense")) return;
    socket.emit("player:typing", {
      code: room.code,
      typing: val.trim().length > 0,
    });
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (val.trim().length > 0) {
      typingTimer.current = window.setTimeout(() => {
        socket.emit("player:typing", { code: room.code, typing: false });
      }, 2500);
    }
  };

  const send = () => {
    if (!text.trim() || isSpectator || isMuted || isDefenseLocked) return;
    socket.emit("chat:send", {
      code: room.code,
      text,
      stance: room.roundFormat === "hot_take" ? stance : undefined,
    });
    socket.emit("player:typing", { code: room.code, typing: false });
    setText("");
  };

  const sendQuick = (prompt: string) => {
    if (isSpectator || isMuted || isDefenseLocked) return;
    socket.emit("chat:send", { code: room.code, text: prompt });
  };

  const sendWhisper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whisperTarget || !whisperText.trim()) return;
    socket.emit(
      "game:whisper",
      { code: room.code, targetId: whisperTarget, text: whisperText.trim() },
      (res) => {
        if (res?.ok) setWhisperText("");
      },
    );
  };

  const triggerPower = () => {
    if (!powerTarget) return;
    socket.emit(
      "game:usePower",
      {
        code: room.code,
        targetId: powerTarget,
        text: myRole === "spotlight" ? powerQuestion.trim() : undefined,
      },
      () => {
        setPowerTarget("");
        setPowerQuestion("");
      },
    );
  };

  const pointAt = (targetId: string) => {
    if (isSpectator || !isChatOpen || targetId === playerId) return;
    playPoint();
    socket.emit("game:point", { code: room.code, targetId });
  };

  const submitInterrogationAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePrompt || !interrogateReply.trim()) return;
    socket.emit("game:interrogateAnswer", {
      code: room.code,
      interrogationId: activePrompt.id,
      text: interrogateReply.trim(),
    });
    setInterrogateReply("");
    onClearPrompt();
  };

  const vote = (targetId: string) => {
    if (isSpectator || room.phase !== "voting" || targetId === playerId) return;
    playVoteStamp();
    socket.emit("game:vote", { code: room.code, targetId });
  };

  const quickPrompts = [
    "What changed your mind?",
    "Repeat your first claim.",
    "Who do you trust here?",
    "Give one concrete example.",
  ];

  const typingNames = typingIds
    .filter((id) => id !== playerId)
    .map((id) => room.players.find((p) => p.id === id)?.name)
    .filter((n): n is string => Boolean(n));

  const votablePlayers = room.players.filter((p) => {
    if (p.eliminated || p.role === "spectator") return false;
    if (room.runoffIds && room.runoffIds.length > 0) {
      return room.runoffIds.includes(p.id);
    }
    return true;
  });

  const defenseSpeaker = room.defenseSpeakerId
    ? room.players.find((p) => p.id === room.defenseSpeakerId)
    : null;

  const countdown = formatCountdown(room.phaseEndsAt, now);
  const promptCountdown = activePrompt
    ? formatCountdown(activePrompt.expiresAt, now)
    : null;
  const aiNamesAtReveal =
    room.phase === "reveal"
      ? room.players.filter((p) => p.isAI).map((p) => p.name)
      : [];
  const outcome = room.outcome;

  const solveMemory = () => {
    socket.emit("sideop:memory", { code: room.code, answer: sideAnswer }, (res) => {
      setSideResult(res.message);
    });
  };

  const runContradictionScan = () => {
    socket.emit("sideop:contradiction", { code: room.code }, (res) => {
      setSideResult(res.message);
    });
  };

  const activeTargets = room.players.filter(
    (p) => p.id !== playerId && !p.eliminated && p.role === "player",
  );

  return (
    <div className={`game ${room.phase === "reveal" ? "reveal-glitch-bg" : ""}`}>
      <header className="gamehead">
        <div>
          <span className="tiny">
            {room.caseIntro.caseNumber} // {room.language.toUpperCase()} //{" "}
            ROUND {room.round} // {ROUND_FORMAT_LABELS[room.roundFormat]}
          </span>
          <h2 className={room.phase === "reveal" ? "glitch-text" : ""}>
            {room.phase === "roam"
              ? "CHAT MODE"
              : room.phase === "discussion"
                ? "THE TABLE"
                : room.phase === "defense"
                  ? "DEFENSE STAND"
                  : room.phase === "voting"
                    ? room.runoffIds?.length
                      ? "RUNOFF VOTE"
                      : "WHO IS NOT HUMAN?"
                    : "THE MASK COMES OFF"}
          </h2>
        </div>
        <div className="phase">
          {onSwitchToManor && isChatOpen && (
            <button
              type="button"
              className="invite-header-btn manor-switch-btn"
              onClick={onSwitchToManor}
              title="Switch to 3D Blackwood Manor with all previous chat preserved on the right"
            >
              <Box size={13} /> MANOR MODE
            </button>
          )}
          <button
            type="button"
            className="invite-header-btn"
            onClick={() => setShowInvite(true)}
            aria-label="Copy or share invite link"
          >
            <Link2 size={13} /> INVITE
          </button>
          {countdown && (
            <span className={`phase-timer ${isUrgent ? "timer-heartbeat" : ""}`}>
              <Clock size={14} /> {countdown}
            </span>
          )}
          <small>
            {room.phase === "roam"
              ? "LIVE ROOM CHAT"
              : room.phase === "discussion"
                ? "DISCUSSION"
                : room.phase === "defense"
                  ? "20S SPEECH"
                  : room.phase === "voting"
                    ? "DECISION"
                    : "CASE CLOSED"}
          </small>
        </div>
      </header>

      <div className="topic">
        <span className="tiny">
          {room.mode === "undercover" ? "UNDERCOVER TWIST" : `CASE FILE ${String(room.round).padStart(2, "0")}`}{" "}
          · {room.topicCategory.toUpperCase()}
        </span>
        <b>{room.topic}</b>
      </div>

      {/* Undercover secret word card */}
      {room.mode === "undercover" && room.myWord && room.phase !== "reveal" && (
        <div className="secret-word-bar">
          <LockKeyhole size={14} />
          <span>YOUR SECRET WORD:</span>
          <strong>{room.myWord}</strong>
          <small>Describe it without saying it literally.</small>
        </div>
      )}

      {/* Defense stand banner */}
      {room.phase === "defense" && defenseSpeaker && (
        <div className="defense-banner">
          <ShieldAlert size={16} />
          <span>
            <b>{defenseSpeaker.name.toUpperCase()}</b> IS ON THE DEFENSE STAND —
            20s plea before final vote!
          </span>
        </div>
      )}

      {isSpectator && (
        <div className="spectator-banner">
          {me?.eliminated
            ? "YOU WERE ELIMINATED — SPECTATING REMAINING MATCH"
            : "SPECTATOR MODE — JOINING NEXT ROUND"}
        </div>
      )}

      {isMuted && (
        <div className="spectator-banner">
          <EyeOff size={14} /> YOU ARE SILENCED FOR{" "}
          {Math.ceil(((me?.mutedUntil ?? now) - now) / 1000)}s
        </div>
      )}

      {powerResult && (
        <div className="power-toast">
          <span>{powerResult.message}</span>
          <button type="button" onClick={onClearPowerResult}>
            ×
          </button>
        </div>
      )}

      {error && <div className="error">{error}</div>}

      <div className="gamebody">
        <aside>
          <span className="tiny">IN THE ROOM · {room.players.length}</span>
          {room.players.map((p) => {
            const pts = p.pointedCount ?? 0;
            const iPointed = room.myPointTargetId === p.id;
            const mutedNow = Boolean(p.mutedUntil && p.mutedUntil > now);
            return (
              <div
                className={`row ${p.eliminated ? "is-eliminated" : ""}`}
                key={p.id}
              >
                <img
                  src={renderPortraitDataUrl(p.appearance, 2)}
                  alt={p.name}
                  className="pixel-img guest-portrait-thumb"
                />
                <div className="row-info">
                  <span>
                    {p.name}
                    {room.phase === "reveal" && p.isAI && " · AI"}
                    {room.phase === "reveal" && p.specialRole === "mole" && " · MOLE"}
                  </span>
                  <div className="row-tags">
                    {p.id === playerId && <small>YOU</small>}
                    {mutedNow && <small className="muted-tag">MUTED</small>}
                    {pts > 0 && (
                      <small className="point-tag">
                        <Crosshair size={9} /> {pts}
                      </small>
                    )}
                    {room.phase === "voting" && p.hasVoted && (
                      <small className="voted-tag">VOTED</small>
                    )}
                    {!p.connected && <small className="offline-tag">OFF</small>}
                  </div>
                </div>
                {isChatOpen &&
                  !isSpectator &&
                  p.id !== playerId &&
                  !p.eliminated &&
                  p.role === "player" && (
                    <button
                      type="button"
                      className={`point-btn ${iPointed ? "active" : ""}`}
                      onClick={() => pointAt(p.id)}
                      title="Accuse / point at this player"
                    >
                      <Crosshair size={11} />
                    </button>
                  )}
              </div>
            );
          })}

          <div className="secret role-card">
            <LockKeyhole size={16} />
            <div>
              <span className="tiny">{roleMeta.label}</span>
              <p>{roleMeta.desc}</p>
              {myRole === "mole" && moleAllies.length > 0 && (
                <div className="mole-ally">
                  YOUR AI ALLY: <b>{moleAllies.join(", ")}</b>
                </div>
              )}
            </div>
          </div>

          {/* One-time power trigger */}
          {room.phase === "discussion" &&
            !isSpectator &&
            !room.myPowerUsed &&
            (myRole === "detective" ||
              myRole === "silencer" ||
              myRole === "spotlight") && (
              <div className="power-box">
                <span className="tiny">USE ONE-TIME POWER</span>
                <select
                  value={powerTarget}
                  onChange={(e) => setPowerTarget(e.target.value)}
                >
                  <option value="">SELECT TARGET</option>
                  {activeTargets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {myRole === "spotlight" && (
                  <input
                    maxLength={200}
                    placeholder="Question to force..."
                    value={powerQuestion}
                    onChange={(e) => setPowerQuestion(e.target.value)}
                  />
                )}
                <button
                  type="button"
                  className="primary power-btn"
                  disabled={!powerTarget}
                  onClick={triggerPower}
                >
                  <Zap size={13} /> ACTIVATE {myRole.toUpperCase()}
                </button>
              </div>
            )}
        </aside>

        <div className="chat">
          {room.phase === "voting" && (
            <section className="vote-panel" aria-label="Voting panel">
              <div className="vote-panel-head">
                <span className="tiny">
                  {room.runoffIds?.length
                    ? "TIE RUNOFF — VOTE BETWEEN TIED SUSPECTS"
                    : "CAST YOUR PRIVATE VOTE"}
                </span>
                <small>
                  {room.players.filter((p) => p.hasVoted).length} /{" "}
                  {
                    room.players.filter(
                      (p) => p.connected && !p.eliminated && p.role === "player",
                    ).length
                  }{" "}
                  voted
                </small>
              </div>
              <div className="vote-grid">
                {votablePlayers.map((p) => {
                  const isSelf = p.id === playerId;
                  const isSelected = room.myVote === p.id;
                  return (
                    <button
                      type="button"
                      key={p.id}
                      disabled={isSelf || isSpectator}
                      className={`vote-card ${isSelected ? "selected" : ""}`}
                      onClick={() => vote(p.id)}
                    >
                      <img
                        src={renderPortraitDataUrl(p.appearance, 3)}
                        alt={p.name}
                        className="pixel-img guest-portrait-vote"
                      />
                      <b>{p.name}</b>
                      <small>
                        {isSelf
                          ? "YOU"
                          : isSelected
                            ? "STAMPED"
                            : p.connected
                              ? "VOTE"
                              : "OFFLINE"}
                      </small>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {activePrompt && !isSpectator && isChatOpen && (
            <form
              className="interrogate-inbox"
              onSubmit={submitInterrogationAnswer}
            >
              <div>
                <span className="tiny">
                  {activePrompt.isSpotlight ? "SPOTLIGHT QUESTION" : "DIRECT QUESTION"}{" "}
                  FROM {activePrompt.fromName.toUpperCase()}
                  {promptCountdown ? ` · ${promptCountdown}` : ""}
                </span>
                <p>{activePrompt.text}</p>
              </div>
              <div className="interrogate-answer-row">
                <input
                  autoFocus
                  maxLength={300}
                  value={interrogateReply}
                  onChange={(e) => setInterrogateReply(e.target.value)}
                  placeholder="Answer publicly..."
                />
                <button type="submit" className="primary">
                  ANSWER
                </button>
              </div>
            </form>
          )}

          <div className="chatlog">
            {room.messages.map((m) => {
              const isPinned = room.pins.includes(m.id);
              const msgReacts = room.reactions[m.id] ?? {};
              const isSystem = m.playerId === "system";
              const isSelf = m.playerId === playerId;
              const playerIdx = room.players.findIndex(
                (p) => p.id === m.playerId,
              );
              const seatColor =
                playerIdx >= 0 ? colors[playerIdx % colors.length] : "#9a98a5";

              if (isSystem) {
                return (
                  <div className="bubble bubble-system" key={m.id}>
                    <span className="tiny">SYSTEM</span>
                    <p>{m.text}</p>
                  </div>
                );
              }

              return (
                <div
                  className={`bubble bubble-card ${isSelf ? "bubble-self" : ""} ${isPinned ? "bubble-pinned" : ""} ${m.isDefense ? "bubble-defense" : ""}`}
                  style={
                    {
                      "--sender-color": seatColor,
                    } as React.CSSProperties
                  }
                  key={m.id}
                >
                  <div className="bubble-head">
                    <div className="bubble-sender">
                      {playerIdx >= 0 ? (
                        <img
                          src={renderPortraitDataUrl(
                            room.players[playerIdx].appearance,
                            2,
                          )}
                          alt={m.name}
                          className="pixel-img guest-portrait-chat"
                        />
                      ) : (
                        <span
                          className="bubble-avatar"
                          style={{ background: seatColor }}
                          aria-hidden="true"
                        >
                          {m.name[0]?.toUpperCase()}
                        </span>
                      )}
                      <b style={{ color: seatColor }}>{m.name}</b>
                      {isSelf && <small className="you-pill">YOU</small>}
                      {m.stance && (
                        <small className={`stance-pill ${m.stance}`}>
                          {m.stance.toUpperCase()}
                        </small>
                      )}
                      {m.isDefense && (
                        <small className="stance-pill defense">DEFENSE</small>
                      )}
                    </div>
                    <time className="bubble-time">{formatTime(m.at)}</time>
                  </div>
                  <p className="bubble-text">{m.text}</p>
                  <div className="bubble-actions">
                    <button
                      type="button"
                      className={isPinned ? "pin active" : "pin"}
                      onClick={() =>
                        socket.emit("board:pin", {
                          code: room.code,
                          messageId: m.id,
                        })
                      }
                    >
                      <Pin size={11} /> {isPinned ? "PINNED" : "PIN EVIDENCE"}
                    </button>
                    <div className="msg-reacts">
                      {REACTION_EMOJIS.map((emoji) => {
                        const voters = msgReacts[emoji] ?? [];
                        const mine = voters.includes(playerId);
                        return (
                          <button
                            type="button"
                            key={emoji}
                            className={`mini-react ${mine ? "active" : ""}`}
                            onClick={() =>
                              socket.emit("board:react", {
                                code: room.code,
                                messageId: m.id,
                                emoji,
                              })
                            }
                            aria-label={`React ${emoji}`}
                          >
                            <span>{emoji}</span>
                            {voters.length > 0 && (
                              <span className="react-count">
                                {voters.length}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}

            {typingNames.length > 0 && (
              <div className="typing-indicator">
                <span />
                <span />
                <span />
                {typingNames.join(", ")}{" "}
                {typingNames.length === 1 ? "is typing…" : "are typing…"}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {(isChatOpen || room.phase === "defense") &&
            !isSpectator && (
              <>
                {(isChatOpen ||
            room.phase === "defense" ||
            room.phase === "voting") && (
            <AlibiBoard
              sightings={
                sightings.length > 0 ? sightings : room.mySightings
              }
            />
          )}

          {isChatOpen && (
                  <div className="chattools">
                    <div className="toolhead">
                      <span>
                        <BrainCircuit size={13} /> INVESTIGATION TOOLS
                      </span>
                      <div className="toolhead-right">
                        <small>{room.pins.length} PINNED</small>
                        <button
                          type="button"
                          className={`whisper-toggle ${showWhispers ? "active" : ""}`}
                          onClick={() => setShowWhispers((v) => !v)}
                        >
                          <MessageCircle size={12} /> WHISPERS (
                          {room.myWhisperBudget ?? 0} LEFT)
                        </button>
                      </div>
                    </div>

                    {showWhispers && (
                      <div className="whisper-drawer">
                        <div className="whisper-list">
                          {room.myWhispers.length === 0 ? (
                            <small className="muted">
                              No private whispers yet.
                            </small>
                          ) : (
                            room.myWhispers.map((w) => (
                              <div className="whisper-item" key={w.id}>
                                <b>
                                  {w.fromName} → {w.toName}
                                </b>
                                <span>{w.text}</span>
                              </div>
                            ))
                          )}
                        </div>
                        {(room.myWhisperBudget ?? 0) > 0 && (
                          <form className="whisper-form" onSubmit={sendWhisper}>
                            <select
                              value={whisperTarget}
                              onChange={(e) => setWhisperTarget(e.target.value)}
                            >
                              <option value="">TO…</option>
                              {activeTargets.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <input
                              maxLength={220}
                              placeholder="Private ally note..."
                              value={whisperText}
                              onChange={(e) => setWhisperText(e.target.value)}
                            />
                            <button type="submit" className="primary">
                              SEND
                            </button>
                          </form>
                        )}
                      </div>
                    )}

                    <div className="quickprompts">
                      {quickPrompts.map((prompt) => (
                        <button
                          type="button"
                          key={prompt}
                          onClick={() => sendQuick(prompt)}
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>

                    {room.roundFormat === "hot_take" && (
                      <div className="stance-picker">
                        <small>PICK A SIDE:</small>
                        <button
                          type="button"
                          className={stance === "agree" ? "active agree" : ""}
                          onClick={() => setStance("agree")}
                        >
                          <Flame size={11} /> AGREE
                        </button>
                        <button
                          type="button"
                          className={stance === "disagree" ? "active disagree" : ""}
                          onClick={() => setStance("disagree")}
                        >
                          DISAGREE
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  <input
                    maxLength={500}
                    disabled={isMuted || isDefenseLocked}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      emitTypingState(e.target.value);
                    }}
                    placeholder={
                      isMuted
                        ? "YOU ARE SILENCED…"
                        : isDefenseLocked
                          ? "WAITING FOR DEFENSE SPEECH…"
                          : room.phase === "defense"
                            ? "GIVE YOUR 20S DEFENSE PLEA..."
                            : "MAKE YOUR CASE..."
                    }
                  />
                  <button
                    type="submit"
                    disabled={isMuted || isDefenseLocked}
                    aria-label="Send message"
                  >
                    <ArrowRight size={18} />
                  </button>
                </form>

                {(isChatOpen ||
            room.phase === "defense" ||
            room.phase === "voting") && (
            <AlibiBoard
              sightings={
                sightings.length > 0 ? sightings : room.mySightings
              }
            />
          )}

          {isChatOpen && (
                  <form
                    className="interrogate"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (target && question.trim()) {
                        socket.emit("game:interrogate", {
                          code: room.code,
                          targetId: target,
                          text: question.trim(),
                        });
                        setQuestion("");
                      }
                    }}
                  >
                    <select
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                    >
                      <option value="">INTERROGATE A PLAYER</option>
                      {activeTargets.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      maxLength={200}
                      placeholder="Ask a direct question..."
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                    />
                    <button type="submit" aria-label="Send interrogation question">
                      <MessageSquare size={15} />
                    </button>
                  </form>
                )}
              </>
            )}
        </div>

        <div className="intel">
          <span className="tiny">INVESTIGATION DESK</span>
          <img
            className={`mask ${room.phase === "reveal" ? "mask-glitch" : ""}`}
            src="/assets/ai-mask.png"
            alt="Stylized digital mask silhouette"
          />
          <h3>
            {room.phase === "reveal"
              ? "UNDERCOVER REVEALED"
              : room.caseIntro.title}
          </h3>
          <p>
            {isChatOpen
              ? "Point at suspects, whisper allies, and trigger your one-time power wisely."
              : room.phase === "defense"
                ? "Listen closely — top suspects get 20s to plead their case."
                : room.phase === "voting"
                  ? "Select the participant you believe is the AI. Plurality decides."
                  : "Case closed. Inspect the suspicion timeline and share the verdict."}
          </p>

          {(isChatOpen ||
            room.phase === "defense" ||
            room.phase === "voting") && (
            <AlibiBoard
              sightings={
                sightings.length > 0 ? sightings : room.mySightings
              }
            />
          )}

          {isChatOpen && (
            <div className="sideops">
              <div className="sideops-title">
                SIDE OPS <small>OPTIONAL CHALLENGES</small>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSideOp("memory");
                  setSideAnswer("");
                  setSideResult("");
                }}
              >
                MEMORY LOCK <span>01</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSideOp("contradiction");
                  setSideResult("");
                }}
              >
                CONTRADICTION SCAN <span>02</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSideOp("trust");
                  setSideResult("");
                }}
              >
                TRUST MATRIX <span>03</span>
              </button>
            </div>
          )}

          {(isChatOpen || room.phase === "defense") &&
            isHost && (
              <button
                type="button"
                className="outline"
                onClick={() =>
                  socket.emit("game:beginVote", { code: room.code })
                }
              >
                {isChatOpen
                  ? "NEXT: DEFENSE / VOTE"
                  : "OPEN FINAL VOTE"}{" "}
                <Vote size={15} />
              </button>
            )}

          {room.phase === "reveal" && (
            <div className="reveal reveal-card">
              <span className="tiny">CASE CLOSED // FINAL REPORT</span>
              <div className="verdict-stamp glitch-text">
                {outcome?.humansWin ? "HUMANITY CLEARED" : "THE MASK SURVIVED"}
              </div>
              <p className="verdict-copy">
                Undercover AI:{" "}
                <strong>{aiNamesAtReveal.join(" & ") || "Unknown"}</strong>
              </p>

              {room.wordPair && (
                <div className="reveal-meta-box">
                  <span className="tiny">UNDERCOVER WORD PAIR</span>
                  <b>
                    Humans: {room.wordPair.humanWord} · AI:{" "}
                    {room.wordPair.aiWord}
                  </b>
                </div>
              )}

              {outcome && outcome.moleIds.length > 0 && (
                <div className="reveal-meta-box">
                  <span className="tiny">
                    HUMAN MOLE {outcome.moleWins ? "(WON!)" : "(CAUGHT)"}
                  </span>
                  <b>
                    {outcome.moleIds
                      .map((id) => room.players.find((p) => p.id === id)?.name)
                      .filter(Boolean)
                      .join(", ")}
                  </b>
                </div>
              )}

              {room.aiObjectives && room.aiObjectives.length > 0 && (
                <div className="reveal-meta-box">
                  <span className="tiny">HIDDEN AI OBJECTIVES</span>
                  {room.aiObjectives.map((obj) => (
                    <div className="objective-row" key={obj.botId}>
                      <span>
                        <b>{obj.botName}:</b> {obj.description}
                      </span>
                      <small className={obj.achieved ? "obj-ok" : "obj-miss"}>
                        {obj.achieved ? "ACHIEVED" : "FAILED"}
                      </small>
                    </div>
                  ))}
                </div>
              )}

              {room.aiTimeline && room.aiTimeline.length > 0 && (
                <SuspicionChart timeline={room.aiTimeline} />
              )}

              {unlockedBadges.length > 0 && (
                <div className="reveal-meta-box">
                  <span className="tiny">BADGES UNLOCKED</span>
                  <div className="badge-strip">
                    {unlockedBadges.map((id) => (
                      <span key={id} className="badge-pill">
                        {BADGE_DEFS[id].label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {room.votes && (
                <div className="scoreboard">
                  <span className="tiny">VOTE BREAKDOWN</span>
                  {Object.entries(room.votes).map(([voterId, targetId]) => {
                    const voter = room.players.find((p) => p.id === voterId);
                    const voted = room.players.find((p) => p.id === targetId);
                    return (
                      <div className="score-row" key={voterId}>
                        <span>{voter?.name ?? voterId}</span>
                        <b>→ {voted?.name ?? targetId}</b>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="scoreboard">
                <span className="tiny">SESSION SCOREBOARD</span>
                {[...room.players]
                  .sort(
                    (a, b) => (room.scores[b.id] ?? 0) - (room.scores[a.id] ?? 0),
                  )
                  .map((p) => (
                    <div className="score-row" key={p.id}>
                      <span>
                        {p.name}
                        {p.isAI ? " (AI)" : ""}
                        {p.specialRole === "mole" ? " (MOLE)" : ""}
                      </span>
                      <b>{room.scores[p.id] ?? 0} PTS</b>
                    </div>
                  ))}
              </div>

              <button
                type="button"
                className="outline"
                onClick={() => setShowResultCard(true)}
              >
                <Share2 size={14} /> SHARE RESULT CARD
              </button>

              {isHost ? (
                <button
                  type="button"
                  className="primary replay"
                  onClick={() =>
                    socket.emit("room:rematch", { code: room.code })
                  }
                >
                  RUN ANOTHER CASE <ArrowRight size={15} />
                </button>
              ) : (
                <p className="muted">Waiting for host to start another case…</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Case File Story Intro Modal */}
      {showCaseIntro && room.phase === "discussion" && room.round === 1 && (
        <div
          className="sideop-modal"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCaseIntro(false);
          }}
        >
          <div className="sideop-window case-intro-modal">
            <span className="tiny">{room.caseIntro.caseNumber}</span>
            <h2>{room.caseIntro.title}</h2>
            <p>{room.caseIntro.briefing}</p>
            <div className="case-intro-meta">
              <span>ROLE: {roleMeta.label}</span>
              <span>FORMAT: {ROUND_FORMAT_LABELS[room.roundFormat]}</span>
              {room.myWord && <span>SECRET WORD: {room.myWord}</span>}
            </div>
            <button
              type="button"
              className="primary"
              onClick={() => setShowCaseIntro(false)}
            >
              ENTER BRIEFING <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {sideOp && (
        <div className="sideop-modal" role="dialog" aria-modal="true">
          <div className="sideop-window">
            <button
              type="button"
              className="modal-close"
              aria-label="Close modal"
              onClick={() => setSideOp(null)}
            >
              ×
            </button>
            <span className="tiny">SIDE OP // {sideOp.toUpperCase()}</span>
            <h2>
              {sideOp === "memory"
                ? "Memory Lock"
                : sideOp === "contradiction"
                  ? "Contradiction Scan"
                  : "Trust Matrix"}
            </h2>
            {sideOp === "memory" && (
              <>
                <p>
                  Recall a specific claim from earlier in the transcript to
                  cross-check who actually said it.
                </p>
                <input
                  autoFocus
                  value={sideAnswer}
                  onChange={(e) => setSideAnswer(e.target.value)}
                  placeholder="RECALL THE CLAIM..."
                />
                <button type="button" className="primary" onClick={solveMemory}>
                  CHECK MEMORY <BrainCircuit size={15} />
                </button>
              </>
            )}
            {sideOp === "contradiction" && (
              <>
                <p>
                  Scan the visible transcript for the latest statement from
                  another player to turn into a follow-up question.
                </p>
                <button
                  type="button"
                  className="primary"
                  onClick={runContradictionScan}
                >
                  RUN SCAN <Zap size={15} />
                </button>
              </>
            )}
            {sideOp === "trust" && (
              <>
                <p>
                  Track your own private notes on who feels suspicious. Not
                  shared with the room.
                </p>
                <div className="trust-grid">
                  {room.players.map((p) => {
                    const flagged = trustFlags.includes(p.id);
                    return (
                      <button
                        type="button"
                        key={p.id}
                        className={flagged ? "active" : ""}
                        onClick={() => {
                          setTrustFlags((prev) =>
                            prev.includes(p.id)
                              ? prev.filter((id) => id !== p.id)
                              : [...prev, p.id],
                          );
                          setSideResult(
                            `${p.name.toUpperCase()} ${flagged ? "CLEARED" : "FLAGGED FOR OBSERVATION"}`,
                          );
                        }}
                      >
                        {p.name}
                        <span>{flagged ? "●" : "◉"}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {sideResult && <div className="side-result">{sideResult}</div>}
          </div>
        </div>
      )}

      {showInvite && (
        <InviteModal roomCode={room.code} onClose={() => setShowInvite(false)} />
      )}
      {showResultCard && (
        <ResultCardModal
          room={room}
          onClose={() => setShowResultCard(false)}
        />
      )}
    </div>
  );
}
