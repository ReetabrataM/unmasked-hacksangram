import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { io, Socket } from "socket.io-client";
import {
  ArrowRight,
  BrainCircuit,
  ChevronLeft,
  Copy,
  Eye,
  LockKeyhole,
  MessageSquare,
  Radio,
  Shield,
  Users,
  Vote,
  Zap,
  Pin,
} from "lucide-react";
import "./styles.css";
type Player = {
  id: string;
  name: string;
  isAI: boolean;
  ready: boolean;
  connected: boolean;
};
type Msg = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
  isAI?: boolean;
};
type Room = {
  code: string;
  topic: string;
  phase: "lobby" | "discussion" | "voting" | "reveal";
  players: Player[];
  messages: Msg[];
  votes: Record<string, string>;
  aiId: string;
};
const socket: Socket = io(
  import.meta.env.VITE_SERVER_URL || "http://localhost:4000",
);
const colors = [
  "#ff4e5c",
  "#54c7ff",
  "#ad86ff",
  "#f5b64c",
  "#51d5a4",
  "#ff8f58",
];
function App() {
  const [view, setView] = useState<"home" | "auth" | "lobby" | "game">("home");
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [question, setQuestion] = useState("");
  const [target, setTarget] = useState("");
  const [aiThinking, setAiThinking] = useState(false);
  const [reaction, setReaction] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string[]>([]);
  const [sideOp, setSideOp] = useState<
    "memory" | "contradiction" | "trust" | null
  >(null);
  const [sideAnswer, setSideAnswer] = useState("");
  const [sideResult, setSideResult] = useState("");
  const quickPrompts = [
    "What changed your mind?",
    "Repeat your first claim.",
    "Who do you trust here?",
    "Give one concrete example.",
  ];
  const me = room?.players.find((p) => p.id === socket.id);
  const host = room?.players[0]?.id === socket.id;
  useEffect(() => {
    socket.on("room:state", (r: Room) => {
      setRoom(r);
      setView(r.phase === "lobby" ? "lobby" : "game");
    });
    socket.on("ai:thinking", ({ thinking }: { thinking: boolean }) =>
      setAiThinking(thinking),
    );
    return () => {
      socket.off("room:state");
      socket.off("ai:thinking");
    };
  }, []);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach(
          (entry) =>
            entry.isIntersecting && entry.target.classList.add("is-visible"),
        ),
      { threshold: 0.18 },
    );
    document
      .querySelectorAll(
        ".reveal-on-scroll, .protocolsteps article, .atmosphere, .playercard",
      )
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [view]);
  const start = (fn: () => void) => {
    if (!name.trim()) {
      setError("Enter a codename first");
      return;
    }
    setError("");
    fn();
  };
  const create = () =>
    start(() =>
      socket.emit("room:create", { name }, (x: any) =>
        x.error ? setError(x.error) : (setRoomCode(x.code), setView("lobby")),
      ),
    );
  const join = () =>
    start(() =>
      socket.emit("room:join", { name, code: roomCode }, (x: any) =>
        x.error ? setError(x.error) : (setRoomCode(x.code), setView("lobby")),
      ),
    );
  const send = () => {
    if (text.trim()) {
      socket.emit("chat:send", { code: room!.code, text });
      setText("");
    }
  };
  const sendQuick = (prompt: string) =>
    socket.emit("chat:send", { code: room!.code, text: prompt });
  const launchSideOp = (op: "memory" | "contradiction" | "trust") => {
    setSideOp(op);
    setSideAnswer("");
    setSideResult("");
  };
  const solveMemory = () => {
    const aiLine = [...(room?.messages || [])].reverse().find((m) => m.isAI);
    const ok =
      !!aiLine &&
      sideAnswer.trim().length > 5 &&
      aiLine.text
        .toLowerCase()
        .split(" ")
        .some((word) =>
          sideAnswer.toLowerCase().includes(word.replace(/[^a-z]/g, "")),
        );
    setSideResult(
      ok
        ? "MEMORY LOCK PASSED · RESPONSE CONSISTENT"
        : "MEMORY LOCK FAILED · ASK THEM TO REPEAT IT",
    );
  };
  const vote = (id: string) =>
    socket.emit("game:vote", { code: room!.code, targetId: id });
  if (view === "home")
    return (
      <Shell>
        <div className="hero">
          <div className="eyebrow">
            <Radio size={14} /> LIVE SOCIAL DEDUCTION // 01
          </div>
          <h1>
            Find the AI.
            <br />
            <em>Trust no one.</em>
          </h1>
          <p className="lead">
            A hidden intelligence has entered the room. Talk to your friends.
            Read between the lines. Unmask the machine before it learns how to
            win.
          </p>
          <button className="primary xl" onClick={() => setView("auth")}>
            ENTER THE INVESTIGATION <ArrowRight size={18} />
          </button>
          <div className="homecards">
            <div>
              <Zap />
              <b>REAL-TIME ROOMS</b>
              <small>Connect from any device</small>
            </div>
            <div>
              <Eye />
              <b>HIDDEN IDENTITY</b>
              <small>The AI looks human</small>
            </div>
            <div>
              <Vote />
              <b>FINAL REVEAL</b>
              <small>Every claim becomes evidence</small>
            </div>
          </div>
          <section id="protocol" className="protocol reveal-on-scroll">
            <div>
              <span className="tiny">THE PROTOCOL</span>
              <h2>Talk. Detect. Vote.</h2>
            </div>
            <div className="protocolsteps">
              <article>
                <strong>01</strong>
                <b>Enter the room</b>
                <p>
                  Create a solo hunt or invite your circle with a private code.
                </p>
              </article>
              <article>
                <strong>02</strong>
                <b>Read the room</b>
                <p>
                  Question memories, spot contradictions, and watch who adapts.
                </p>
              </article>
              <article>
                <strong>03</strong>
                <b>Expose the mask</b>
                <p>
                  Cast your vote. The server reveals the undercover
                  intelligence.
                </p>
              </article>
            </div>
          </section>
        </div>
      </Shell>
    );
  if (view === "auth")
    return (
      <Shell>
        <div className="auth">
          <span className="tiny">IDENTITY CHECK // 01</span>
          <h2>Who are you in the room?</h2>
          <p className="muted">
            Use a name your friends will recognize. This is your visible player
            identity.
          </p>
          <input
            autoFocus
            placeholder="YOUR CODENAME"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="authbuttons">
            <button className="primary" onClick={create}>
              CREATE PRIVATE ROOM <ArrowRight size={16} />
            </button>
            <button className="outline" onClick={join}>
              JOIN ROOM
            </button>
          </div>
          <div className="join">
            <input
              placeholder="ROOM CODE"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            />
            <button className="outline" onClick={join}>
              JOIN <ArrowRight size={14} />
            </button>
          </div>
          {error && <div className="error">{error}</div>}
          <button className="back" onClick={() => setView("home")}>
            <ChevronLeft size={14} /> BACK
          </button>
        </div>
      </Shell>
    );
  if (!room) return null;
  if (view === "lobby")
    return (
      <Shell>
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
              <button onClick={() => navigator.clipboard?.writeText(room.code)}>
                <Copy size={14} />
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
                    {p.id === socket.id
                      ? "YOU"
                      : p.ready
                        ? "READY"
                        : "CONNECTING"}
                  </small>
                </div>
                <span className={p.connected ? "online" : "offline"} />
              </div>
            ))}
          </div>
          <div className="lobbyactions">
            {host ? (
              <button
                className="primary"
                onClick={() => socket.emit("room:start", { code: room.code })}
              >
                {room.players.length === 1
                  ? "START SOLO HUNT"
                  : "START THE HUNT"}{" "}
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
          </div>
          <div className="atmosphere">
            <img src="/assets/war-room.png" />
            <div>
              <span className="tiny">THE RULES ARE SIMPLE</span>
              <p>
                Discuss the topic. Detect the contradiction. Vote privately. The
                AI is never labelled.
              </p>
            </div>
          </div>
        </div>
      </Shell>
    );
  const players = room.players.filter((p) => !p.isAI || p.id === socket.id);
  const winner = Object.values(room.votes).filter(
    (x) => x === room.aiId,
  ).length;
  return (
    <Shell>
      <div className="game">
        <header className="gamehead">
          <div>
            <span className="tiny">
              UNMASKED // ROOM {room.code} // {room.phase.toUpperCase()}
            </span>
            <h2>
              {room.phase === "discussion"
                ? "THE CONVERSATION"
                : room.phase === "voting"
                  ? "WHO IS THE AI?"
                  : "THE MASK COMES OFF"}
            </h2>
          </div>
          <div className="phase">
            <span>● LIVE</span>
            <small>
              {room.phase === "discussion"
                ? "DISCUSSION PHASE"
                : "DECISION PHASE"}
            </small>
          </div>
        </header>
        <div className="topic">
          <span className="tiny">CASE FILE 01 · TOPIC</span>
          <b>{room.topic}</b>
        </div>
        <div className="gamebody">
          <aside>
            <span className="tiny">IN THE ROOM · {room.players.length}</span>
            {room.players.map((p, i) => (
              <div className="row" key={p.id}>
                <div
                  className="mini"
                  style={{ background: colors[i % colors.length] }}
                >
                  {p.name[0]}
                </div>
                <span>{p.name}</span>
                {p.id === socket.id && <small>YOU</small>}
                {room.phase === "voting" && p.id !== socket.id && (
                  <button className="vote" onClick={() => vote(p.id)}>
                    VOTE
                  </button>
                )}
              </div>
            ))}
            <div className="secret">
              <LockKeyhole size={16} />
              <span>
                YOUR ROLE IS HIDDEN.
                <br />
                <b>
                  {me?.isAI ? "Survive the vote." : "Find the undercover AI."}
                </b>
              </span>
            </div>
          </aside>
          <div className="chat">
            <div className="chatlog">
              {room.messages.map((m) => (
                <div className={"bubble " + (m.isAI ? "ai" : "")} key={m.id}>
                  <b>
                    {m.name} {m.playerId === socket.id && <small>YOU</small>}
                  </b>
                  <p>{m.text}</p>
                  <button
                    className={pinned.includes(m.id) ? "pin active" : "pin"}
                    onClick={() =>
                      setPinned((items) =>
                        items.includes(m.id)
                          ? items.filter((item) => item !== m.id)
                          : [...items, m.id],
                      )
                    }
                  >
                    <Pin size={11} />{" "}
                    {pinned.includes(m.id)
                      ? "EVIDENCE PINNED"
                      : "PIN AS EVIDENCE"}
                  </button>
                </div>
              ))}
              {aiThinking && (
                <div className="ai-typing">
                  <span></span>
                  <span></span>
                  <span></span> AI IS COMPOSING A RESPONSE…
                </div>
              )}
            </div>
            {room.phase === "discussion" && (
              <div className="chattools">
                <div className="toolhead">
                  <span>
                    <BrainCircuit size={13} /> INVESTIGATION TOOLS
                  </span>
                  <small>{pinned.length} EVIDENCE PINNED</small>
                </div>
                <div className="quickprompts">
                  {quickPrompts.map((prompt) => (
                    <button key={prompt} onClick={() => sendQuick(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
                <div className="reactions">
                  <small>READ THE ROOM</small>
                  {["👀", "🤔", "⚠️", "🧠"].map((emoji) => (
                    <button
                      className={reaction === emoji ? "active" : ""}
                      key={emoji}
                      onClick={() => setReaction(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {room.phase === "discussion" && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="MAKE YOUR CASE..."
                  />
                  <button>
                    <ArrowRight size={18} />
                  </button>
                </form>
                <div className="interrogate">
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">INTERROGATE A PLAYER</option>
                    {players
                      .filter((p) => p.id !== socket.id)
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <input
                    placeholder="Ask a memory test..."
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                  <button
                    onClick={() => {
                      if (target && question) {
                        socket.emit("game:interrogate", {
                          code: room.code,
                          targetId: target,
                          text: question,
                        });
                        setQuestion("");
                      }
                    }}
                  >
                    <MessageSquare size={15} />
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="intel">
            <span className="tiny">INVESTIGATION DESK</span>
            <img className="mask" src="/assets/ai-mask.png" />
            <h3>
              {room.phase === "reveal"
                ? "UNDERCOVER REVEALED"
                : "Something feels off?"}
            </h3>
            <p>
              {room.phase === "discussion"
                ? "Track contradictions. Ask what they said earlier. Every message is evidence."
                : room.phase === "voting"
                  ? "Select the participant you believe is the AI."
                  : "The room has spoken. Review the conversation and the final result."}
            </p>
            {room.phase === "discussion" && (
              <div className="sideops">
                <div className="sideops-title">
                  SIDE OPS <small>OPTIONAL CHALLENGES</small>
                </div>
                <button onClick={() => launchSideOp("memory")}>
                  MEMORY LOCK <span>01</span>
                </button>
                <button onClick={() => launchSideOp("contradiction")}>
                  CONTRADICTION SCAN <span>02</span>
                </button>
                <button onClick={() => launchSideOp("trust")}>
                  TRUST MATRIX <span>03</span>
                </button>
              </div>
            )}
            {room.phase === "discussion" && (
              <button
                className="outline"
                onClick={() =>
                  socket.emit("game:beginVote", { code: room.code })
                }
              >
                OPEN PRIVATE VOTE <Vote size={15} />
              </button>
            )}
            {room.phase === "reveal" && (
              <div className="reveal reveal-card">
                <span className="tiny">CASE CLOSED // FINAL REPORT</span>
                <div className="verdict-stamp">
                  {winner ? "HUMANITY CLEARED" : "THE MASK SURVIVED"}
                </div>
                <p className="verdict-copy">
                  The undercover identity was{" "}
                  <strong>
                    {room.players.find((p) => p.id === room.aiId)?.name}
                  </strong>
                  .
                </p>
                <div className="report-grid">
                  <div>
                    <b>{winner}</b>
                    <small>VOTES ON AI</small>
                  </div>
                  <div>
                    <b>{room.messages.length}</b>
                    <small>STATEMENTS ANALYSED</small>
                  </div>
                  <div>
                    <b>{room.players.length}</b>
                    <small>INVESTIGATORS</small>
                  </div>
                </div>
                <div className="report-line">
                  <span>INVESTIGATION RESULT</span>
                  <b>
                    {winner
                      ? "AI DETECTED SUCCESSFULLY"
                      : "AI REMAINED UNMASKED"}
                  </b>
                </div>
                <button
                  className="primary replay"
                  onClick={() => window.location.reload()}
                >
                  RUN ANOTHER CASE <ArrowRight size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
        {sideOp && (
          <div className="sideop-modal">
            <div className="sideop-window">
              <button className="modal-close" onClick={() => setSideOp(null)}>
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
                    Reconstruct the AI's last argument in your own words. Use
                    one concrete idea it mentioned.
                  </p>
                  <input
                    autoFocus
                    value={sideAnswer}
                    onChange={(e) => setSideAnswer(e.target.value)}
                    placeholder="RECALL THE CLAIM..."
                  />
                  <button className="primary" onClick={solveMemory}>
                    CHECK MEMORY <BrainCircuit size={15} />
                  </button>
                </>
              )}
              {sideOp === "contradiction" && (
                <>
                  <p>
                    Scan the transcript for a shift in position. The system will
                    turn the most recent AI claim into an interrogation prompt.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      const last = [...room.messages]
                        .reverse()
                        .find((m) => m.isAI);
                      if (last) {
                        sendQuick(
                          `You previously said: “${last.text}” — what specifically would make you change that position?`,
                        );
                        setSideResult("SCAN SENT TO THE ROOM");
                      }
                    }}
                  >
                    RUN SCAN <Zap size={15} />
                  </button>
                </>
              )}
              {sideOp === "trust" && (
                <>
                  <p>
                    Mark the room's social signal. This does not reveal the
                    AI—it helps you decide who is worth challenging.
                  </p>
                  <div className="trust-grid">
                    {room.players.map((p) => (
                      <button
                        key={p.id}
                        onClick={() =>
                          setSideResult(
                            `${p.name.toUpperCase()} FLAGGED FOR OBSERVATION`,
                          )
                        }
                      >
                        {p.name}
                        <span>◉</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {sideResult && <div className="side-result">{sideResult}</div>}
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main>
      <div className="grain" />
      <nav>
        <div className="brand">
          <span className="mark">◈</span> UNMASKED
        </div>
        <div className="navright">
          <span className="live">
            <i /> SERVER ONLINE
          </span>
          <button
            className="navlink"
            onClick={() =>
              document
                .getElementById("protocol")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            HOW TO PLAY
          </button>
        </div>
      </nav>
      {children}
      <footer>
        <span>UNMASKED © 2026</span>
        <span>SHREYAN DASGUPTA · TAMAJIT GHOSH · REETABRATA MANDAL</span>
        <span>CLASSIC HUNT // PROTOCOL 01</span>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
