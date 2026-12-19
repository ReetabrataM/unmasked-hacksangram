import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BrainCircuit,
  Clock,
  Link2,
  LockKeyhole,
  MessageSquare,
  Pin,
  Vote,
  Zap,
} from "lucide-react";
import type { Interrogation, PublicPlayer, PublicRoom } from "@unmasked/shared";
import { socket } from "../socket";
import { InviteModal } from "../components/InviteModal";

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

const REACTION_EMOJIS = ["👀", "🤔", "⚠️", "🧠"] as const;

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCountdown(endsAt?: number, now = Date.now()): string | null {
  if (!endsAt) return null;
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function GameView({
  room,
  me,
  playerId,
  isHost,
  typingIds,
  incomingPrompt,
  onClearPrompt,
  error,
}: {
  room: PublicRoom;
  me?: PublicPlayer;
  playerId: string;
  isHost: boolean;
  typingIds: string[];
  incomingPrompt: Interrogation | null;
  onClearPrompt: () => void;
  error: string;
}) {
  const [text, setText] = useState("");
  const [question, setQuestion] = useState("");
  const [target, setTarget] = useState("");
  const [interrogateReply, setInterrogateReply] = useState("");
  const [sideOp, setSideOp] = useState<"memory" | "contradiction" | "trust" | null>(null);
  const [sideAnswer, setSideAnswer] = useState("");
  const [sideResult, setSideResult] = useState("");
  const [trustFlags, setTrustFlags] = useState<string[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [now, setNow] = useState(Date.now());
  const typingTimer = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const isSpectator = !me || me.eliminated || me.role === "spectator";
  const activePrompt = incomingPrompt ?? room.pendingInterrogation ?? null;

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [room.messages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSideOp(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const emitTypingState = (val: string) => {
    if (isSpectator || room.phase !== "discussion") return;
    socket.emit("player:typing", { code: room.code, typing: val.trim().length > 0 });
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (val.trim().length > 0) {
      typingTimer.current = window.setTimeout(() => {
        socket.emit("player:typing", { code: room.code, typing: false });
      }, 2500);
    }
  };

  const send = () => {
    if (!text.trim() || isSpectator) return;
    socket.emit("chat:send", { code: room.code, text });
    socket.emit("player:typing", { code: room.code, typing: false });
    setText("");
  };

  const sendQuick = (prompt: string) => {
    if (isSpectator) return;
    socket.emit("chat:send", { code: room.code, text: prompt });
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

  return (
    <div className="game">
      <header className="gamehead">
        <div>
          <span className="tiny">
            UNMASKED // ROOM {room.code} // ROUND {room.round} //{" "}
            {room.phase.toUpperCase()}
          </span>
          <h2>
            {room.phase === "discussion"
              ? "THE CONVERSATION"
              : room.phase === "voting"
                ? room.runoffIds?.length
                  ? "RUNOFF VOTE"
                  : "WHO IS THE AI?"
                : "THE MASK COMES OFF"}
          </h2>
        </div>
        <div className="phase">
          <button
            type="button"
            className="invite-header-btn"
            onClick={() => setShowInvite(true)}
            aria-label="Copy or share invite link"
          >
            <Link2 size={13} /> INVITE
          </button>
          {countdown && (
            <span className="phase-timer">
              <Clock size={14} /> {countdown}
            </span>
          )}
          <small>
            {room.phase === "discussion"
              ? "DISCUSSION PHASE"
              : room.phase === "voting"
                ? "DECISION PHASE"
                : "CASE CLOSED"}
          </small>
        </div>
      </header>

      <div className="topic">
        <span className="tiny">
          CASE FILE {String(room.round).padStart(2, "0")} ·{" "}
          {room.topicCategory.toUpperCase()}
        </span>
        <b>{room.topic}</b>
      </div>

      {isSpectator && (
        <div className="spectator-banner">
          {me?.eliminated
            ? "YOU WERE ELIMINATED — SPECTATING REMAINING MATCH"
            : "SPECTATOR MODE — JOINING NEXT ROUND"}
        </div>
      )}

      {error && <div className="error">{error}</div>}

      <div className="gamebody">
        <aside>
          <span className="tiny">IN THE ROOM · {room.players.length}</span>
          {room.players.map((p, i) => (
            <div
              className={`row ${p.eliminated ? "is-eliminated" : ""}`}
              key={p.id}
            >
              <div
                className="mini"
                style={{ background: colors[i % colors.length] }}
              >
                {p.name[0]}
              </div>
              <span>
                {p.name}
                {p.eliminated && " (OUT)"}
                {room.phase === "reveal" && p.isAI && " · AI"}
              </span>
              {p.id === playerId && <small>YOU</small>}
              {room.phase === "voting" && p.hasVoted && (
                <small className="voted-tag">VOTED</small>
              )}
              {!p.connected && <small className="offline-tag">OFF</small>}
            </div>
          ))}
          <div className="secret">
            <LockKeyhole size={16} />
            <span>
              YOUR ROLE IS HIDDEN.
              <br />
              <b>Find the undercover AI.</b>
            </span>
          </div>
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
                  {room.players.filter((p) => p.connected && !p.eliminated && p.role === "player").length} voted
                </small>
              </div>
              <div className="vote-grid">
                {votablePlayers.map((p, i) => {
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
                      <span
                        className="mini"
                        style={{ background: colors[i % colors.length] }}
                      >
                        {p.name[0]}
                      </span>
                      <b>{p.name}</b>
                      <small>
                        {isSelf
                          ? "YOU"
                          : isSelected
                            ? "SELECTED"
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

          {activePrompt && !isSpectator && room.phase === "discussion" && (
            <form className="interrogate-inbox" onSubmit={submitInterrogationAnswer}>
              <div>
                <span className="tiny">
                  DIRECT QUESTION FROM {activePrompt.fromName.toUpperCase()}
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
              const playerIdx = room.players.findIndex((p) => p.id === m.playerId);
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
                  className={`bubble bubble-card ${isSelf ? "bubble-self" : ""} ${isPinned ? "bubble-pinned" : ""}`}
                  style={
                    {
                      "--sender-color": seatColor,
                    } as React.CSSProperties
                  }
                  key={m.id}
                >
                  <div className="bubble-head">
                    <div className="bubble-sender">
                      <span
                        className="bubble-avatar"
                        style={{ background: seatColor }}
                        aria-hidden="true"
                      >
                        {m.name[0]?.toUpperCase()}
                      </span>
                      <b style={{ color: seatColor }}>{m.name}</b>
                      {isSelf && <small className="you-pill">YOU</small>}
                    </div>
                    <time className="bubble-time">{formatTime(m.at)}</time>
                  </div>
                  <p className="bubble-text">{m.text}</p>
                  <div className="bubble-actions">
                    <button
                      type="button"
                      className={isPinned ? "pin active" : "pin"}
                      onClick={() =>
                        socket.emit("board:pin", { code: room.code, messageId: m.id })
                      }
                    >
                      <Pin size={11} />{" "}
                      {isPinned ? "PINNED" : "PIN EVIDENCE"}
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
                              <span className="react-count">{voters.length}</span>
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

          {room.phase === "discussion" && !isSpectator && (
            <>
              <div className="chattools">
                <div className="toolhead">
                  <span>
                    <BrainCircuit size={13} /> INVESTIGATION TOOLS
                  </span>
                  <small>{room.pins.length} SHARED EVIDENCE PINNED</small>
                </div>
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
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <input
                  maxLength={500}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    emitTypingState(e.target.value);
                  }}
                  placeholder="MAKE YOUR CASE..."
                />
                <button type="submit" aria-label="Send message">
                  <ArrowRight size={18} />
                </button>
              </form>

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
                  {room.players
                    .filter(
                      (p) =>
                        p.id !== playerId &&
                        !p.eliminated &&
                        p.role === "player",
                    )
                    .map((p) => (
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
            </>
          )}
        </div>

        <div className="intel">
          <span className="tiny">INVESTIGATION DESK</span>
          <img
            className="mask"
            src="/assets/ai-mask.png"
            alt="Stylized red digital mask silhouette"
          />
          <h3>
            {room.phase === "reveal"
              ? "UNDERCOVER REVEALED"
              : "Something feels off?"}
          </h3>
          <p>
            {room.phase === "discussion"
              ? "Track contradictions. Ask what they said earlier. Every message is shared evidence."
              : room.phase === "voting"
                ? "Select the participant you believe is the AI. Plurality decides the vote."
                : "The room has spoken. Review the vote breakdown and session scores."}
          </p>

          {room.phase === "discussion" && (
            <div className="sideops">
              <div className="sideops-title">
                SIDE OPS <small>OPTIONAL CHALLENGES</small>
              </div>
              <button type="button" onClick={() => { setSideOp("memory"); setSideAnswer(""); setSideResult(""); }}>
                MEMORY LOCK <span>01</span>
              </button>
              <button type="button" onClick={() => { setSideOp("contradiction"); setSideResult(""); }}>
                CONTRADICTION SCAN <span>02</span>
              </button>
              <button type="button" onClick={() => { setSideOp("trust"); setSideResult(""); }}>
                TRUST MATRIX <span>03</span>
              </button>
            </div>
          )}

          {room.phase === "discussion" && isHost && (
            <button
              type="button"
              className="outline"
              onClick={() => socket.emit("game:beginVote", { code: room.code })}
            >
              OPEN PRIVATE VOTE <Vote size={15} />
            </button>
          )}

          {room.phase === "reveal" && (
            <div className="reveal reveal-card">
              <span className="tiny">CASE CLOSED // FINAL REPORT</span>
              <div className="verdict-stamp">
                {outcome?.humansWin ? "HUMANITY CLEARED" : "THE MASK SURVIVED"}
              </div>
              <p className="verdict-copy">
                The undercover {aiNamesAtReveal.length > 1 ? "identities were" : "identity was"}{" "}
                <strong>{aiNamesAtReveal.join(" & ") || "Unknown"}</strong>.
              </p>

              <div className="report-grid">
                <div>
                  <b>{room.messages.length}</b>
                  <small>STATEMENTS</small>
                </div>
                <div>
                  <b>{room.players.length}</b>
                  <small>PLAYERS</small>
                </div>
                <div>
                  <b>{outcome?.reason.replace("_", " ").toUpperCase() ?? "DONE"}</b>
                  <small>RESOLUTION</small>
                </div>
              </div>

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
                  .sort((a, b) => (room.scores[b.id] ?? 0) - (room.scores[a.id] ?? 0))
                  .map((p) => (
                    <div className="score-row" key={p.id}>
                      <span>
                        {p.name}
                        {p.isAI ? " (AI)" : ""}
                      </span>
                      <b>{room.scores[p.id] ?? 0} PTS</b>
                    </div>
                  ))}
              </div>

              {isHost ? (
                <button
                  type="button"
                  className="primary replay"
                  onClick={() => socket.emit("room:rematch", { code: room.code })}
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
    </div>
  );
}
