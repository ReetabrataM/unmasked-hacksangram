import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type {
  Interrogation,
  PowerResult,
  PublicRoom,
  Whisper,
} from "@unmasked/shared";
import { clearSession, loadSession, saveSession, socket } from "./socket";
import { Shell } from "./components/Shell";
import { HomeView } from "./views/Home";
import { AuthView } from "./views/Auth";
import { LobbyView } from "./views/Lobby";
import { GameView } from "./views/Game";
import { playPower, playWhisper } from "./utils/sound";
import "./styles.css";

function App() {
  const [view, setView] = useState<"home" | "auth" | "lobby" | "game">("home");
  const [connected, setConnected] = useState(socket.connected);
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [invited, setInvited] = useState(false);
  const [playerId, setPlayerId] = useState("");
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [error, setError] = useState("");
  const [typingIds, setTypingIds] = useState<string[]>([]);
  const [incomingPrompt, setIncomingPrompt] = useState<Interrogation | null>(
    null,
  );
  const [powerResult, setPowerResult] = useState<PowerResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const urlCode = new URLSearchParams(window.location.search).get("room");
    if (urlCode) {
      setRoomCode(urlCode.toUpperCase());
      setInvited(true);
      setView("auth");
    }

    const attemptRejoin = () => {
      const saved = loadSession();
      if (!saved) return;
      socket.emit("room:rejoin", saved, (res) => {
        if ("error" in res) {
          clearSession();
          return;
        }
        setRoomCode(res.code);
        setPlayerId(res.playerId);
        saveSession(res);
      });
    };

    const onConnect = () => {
      setConnected(true);
      attemptRejoin();
    };
    const onDisconnect = () => setConnected(false);

    const onState = (r: PublicRoom) => {
      setRoom(r);
      setError("");
      setView(r.phase === "lobby" ? "lobby" : "game");
      if (r.phase === "lobby") {
        setPowerResult(null);
      }
      if (r.phase !== "discussion") {
        setTypingIds([]);
        setIncomingPrompt(null);
      }
    };

    const onTyping = ({
      playerId: who,
      typing,
    }: {
      playerId: string;
      typing: boolean;
    }) => {
      setTypingIds((prev) => {
        if (typing) return prev.includes(who) ? prev : [...prev, who];
        return prev.filter((id) => id !== who);
      });
    };

    const onPrompt = (prompt: Interrogation) => {
      setIncomingPrompt(prompt);
    };

    const onWhisper = (w: Whisper) => {
      playWhisper();
      setToast(`Whisper from ${w.fromName}`);
      window.setTimeout(() => setToast(null), 2600);
    };

    const onPowerResult = (res: PowerResult) => {
      playPower();
      setPowerResult(res);
    };

    const onError = ({ message }: { message: string }) => {
      setError(message);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", onState);
    socket.on("player:typing", onTyping);
    socket.on("interrogate:prompt", onPrompt);
    socket.on("whisper:incoming", onWhisper);
    socket.on("power:result", onPowerResult);
    socket.on("room:error", onError);

    if (socket.connected) {
      setConnected(true);
      attemptRejoin();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", onState);
      socket.off("player:typing", onTyping);
      socket.off("interrogate:prompt", onPrompt);
      socket.off("whisper:incoming", onWhisper);
      socket.off("power:result", onPowerResult);
      socket.off("room:error", onError);
    };
  }, []);

  useEffect(() => {
    document.body.dataset.view = view;
    if (view === "home") window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach(
          (entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          },
        ),
      { threshold: 0.18 },
    );
    document
      .querySelectorAll(
        ".reveal-on-scroll, .protocolsteps article, .atmosphere, .playercard",
      )
      .forEach((element) => {
        if (!element.classList.contains("is-visible")) observer.observe(element);
      });
    return () => observer.disconnect();
  }, [view, room?.phase, room?.players.length]);

  const validateName = () => {
    if (!name.trim()) {
      setError("Enter a codename first");
      return false;
    }
    setError("");
    return true;
  };

  const handleCreate = () => {
    if (!validateName()) return;
    socket.emit("room:create", { name: name.trim() }, (res) => {
      if ("error" in res) {
        setError(res.error);
        return;
      }
      saveSession(res);
      setRoomCode(res.code);
      setPlayerId(res.playerId);
      setView("lobby");
    });
  };

  const handleJoin = () => {
    if (!validateName()) return;
    if (!roomCode.trim()) {
      setError("Enter a room code");
      return;
    }
    socket.emit(
      "room:join",
      { name: name.trim(), code: roomCode.trim().toUpperCase() },
      (res) => {
        if ("error" in res) {
          setError(res.error);
          return;
        }
        saveSession(res);
        setRoomCode(res.code);
        setPlayerId(res.playerId);
        setView("lobby");
      },
    );
  };

  const handleLeave = () => {
    clearSession();
    setRoom(null);
    setPlayerId("");
    setRoomCode("");
    setTypingIds([]);
    setIncomingPrompt(null);
    setPowerResult(null);
    setView("home");
  };

  const me = room?.players.find((p) => p.id === playerId);
  const isHost = Boolean(room && playerId && room.hostId === playerId);

  return (
    <Shell
      connected={connected}
      view={view}
      onEnter={() => setView("auth")}
      onHome={() => {
        setInvited(false);
        setView("home");
      }}
    >
      {toast && <div className="floating-toast">{toast}</div>}
      {view === "home" && (
        <HomeView onEnter={() => setView("auth")} connected={connected} />
      )}
      {view === "auth" && (
        <AuthView
          name={name}
          setName={setName}
          roomCode={roomCode}
          setRoomCode={setRoomCode}
          invited={invited}
          error={error}
          onCreate={handleCreate}
          onJoin={handleJoin}
          onBack={() => {
            setInvited(false);
            setView("home");
          }}
        />
      )}
      {view === "lobby" && room && (
        <LobbyView
          room={room}
          me={me}
          isHost={isHost}
          onLeave={handleLeave}
        />
      )}
      {view === "game" && room && (
        <GameView
          room={room}
          me={me}
          playerId={playerId}
          isHost={isHost}
          typingIds={typingIds}
          incomingPrompt={incomingPrompt}
          onClearPrompt={() => setIncomingPrompt(null)}
          powerResult={powerResult}
          onClearPowerResult={() => setPowerResult(null)}
          error={error}
        />
      )}
    </Shell>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
