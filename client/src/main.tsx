import React, { Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type {
  Interrogation,
  PowerResult,
  PublicRoom,
  Sighting,
  Whisper,
} from "@unmasked/shared";
import { clearSession, loadSession, saveSession, socket } from "./socket";
import { Shell } from "./components/Shell";
import { HomeView } from "./views/Home";
import { AuthView } from "./views/Auth";
import { LobbyView } from "./views/Lobby";
import { GameView } from "./views/Game";
import { GameCanvas } from "./game/GameCanvas";
import { ErrandModal } from "./game/errands/ErrandModal";
import { RoamHud } from "./ui/Hud";
import { IntroCinematic } from "./ui/IntroCinematic";
import { Unmasking } from "./ui/Unmasking";
import { Joystick } from "./ui/Joystick";
import { DialogueBox } from "./ui/DialogueBox";
import { RoomChatSidebar } from "./ui/RoomChatSidebar";
import { useGameStore } from "./store/gameStore";

const Manor3D = React.lazy(() => import("./game3d/Manor3D"));
import { playPower, playWhisper } from "./utils/sound";
import {
  playMidnightBell,
  startAmbientDrone,
  stopAmbientDrone,
  unlockAudio,
} from "./game/audio/synth";
import "./styles.css";

function App() {
  const [view, setView] = useState<"home" | "auth" | "lobby" | "game">(
    () => (window.location.pathname === "/game" ? "auth" : "home"),
  );
  const leavingRef = useRef(false);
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
  const [renderMode, setRenderMode] = useState<"3d" | "2d">("3d");
  const [playView, setPlayView] = useState<"manor" | "chat">("manor");

  const activeErrand = useGameStore((s) => s.activeErrand);
  const activeDialogueTargetId = useGameStore((s) => s.activeDialogueTargetId);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const setActiveErrand = useGameStore((s) => s.setActiveErrand);
  const setActiveDialogueTargetId = useGameStore(
    (s) => s.setActiveDialogueTargetId,
  );
  const setStoreRoom = useGameStore((s) => s.setRoom);
  const setStorePlayerId = useGameStore((s) => s.setPlayerId);
  const setMeter = useGameStore((s) => s.setMeter);
  const setSightings = useGameStore((s) => s.setSightings);
  const triggerBellShake = useGameStore((s) => s.triggerBellShake);

  const navigate = (path: string, nextView: "home" | "auth" | "lobby" | "game") => {
    window.history.pushState({}, "", path);
    setView(nextView);
  };

  useEffect(() => {
    const urlCode = new URLSearchParams(window.location.search).get("room");
    if (urlCode) {
      setRoomCode(urlCode.toUpperCase());
      setInvited(true);
      setView("auth");
    }

    const attemptRejoin = () => {
      if (leavingRef.current || window.location.pathname === "/") return;
      const saved = loadSession();
      if (!saved) return;
      socket.emit("room:rejoin", saved, (res) => {
        if ("error" in res) {
          clearSession();
          return;
        }
        setRoomCode(res.code);
        setPlayerId(res.playerId);
        setStorePlayerId(res.playerId);
        saveSession(res);
      });
    };

    const onConnect = () => {
      setConnected(true);
      attemptRejoin();
    };
    const onDisconnect = () => setConnected(false);

    const onState = (r: PublicRoom) => {
      if (leavingRef.current) return;
      setRoom(r);
      setStoreRoom(r);
      setError("");
      setView(r.phase === "lobby" ? "lobby" : "game");
      if (r.phase === "lobby") {
        setPowerResult(null);
        setActiveErrand(null);
        setActiveDialogueTargetId(null);
        setPlayView(r.experience === "chat" ? "chat" : "manor");
        stopAmbientDrone();
      } else if (r.phase === "intro") {
        setPlayView("manor");
      } else if (r.phase === "roam") {
        startAmbientDrone();
      } else {
        setActiveErrand(null);
        setActiveDialogueTargetId(null);
        stopAmbientDrone();
      }
      if (r.phase === "discussion" && r.meetingTriggerReason === "bell") {
        playMidnightBell();
        triggerBellShake();
      }
      if (r.phase !== "discussion" && r.phase !== "roam") {
        setTypingIds([]);
        setIncomingPrompt(null);
      }
    };

    const onMeter = ({ value, goal }: { value: number; goal: number }) => {
      setMeter(value, goal);
    };

    const onSightings = ({ items }: { items: Sighting[] }) => {
      setSightings(items);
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
      setActiveDialogueTargetId(prompt.fromId);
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
      setToast(message);
      window.setTimeout(() => setToast(null), 2400);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", onState);
    socket.on("meter:update", onMeter);
    socket.on("sightings:list", onSightings);
    socket.on("player:typing", onTyping);
    socket.on("interrogate:prompt", onPrompt);
    socket.on("whisper:incoming", onWhisper);
    socket.on("power:result", onPowerResult);
    socket.on("room:error", onError);

    const onPopState = () => {
      if (window.location.pathname === "/") {
        clearSession();
        setRoom(null);
        setView("home");
      } else if (window.location.pathname === "/game") {
        setView((current) => current === "lobby" || current === "game" ? current : "auth");
      }
    };
    window.addEventListener("popstate", onPopState);

    if (socket.connected) {
      setConnected(true);
      attemptRejoin();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", onState);
      socket.off("meter:update", onMeter);
      socket.off("sightings:list", onSightings);
      socket.off("player:typing", onTyping);
      socket.off("interrogate:prompt", onPrompt);
      socket.off("whisper:incoming", onWhisper);
      socket.off("power:result", onPowerResult);
      socket.off("room:error", onError);
      window.removeEventListener("popstate", onPopState);
      stopAmbientDrone();
    };
  }, [setActiveDialogueTargetId, setActiveErrand, setMeter, setSightings, setStorePlayerId, setStoreRoom, triggerBellShake]);

  // Press E to interact with nearby errand or Midnight Bell
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "e") return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (room?.phase === "roam" && !activeErrand && !activeDialogueTargetId) {
        triggerNearbyAction();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    document.body.dataset.view = view;
    if (view === "home") window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }),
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
    unlockAudio();
    if (!validateName()) return;
    leavingRef.current = false;
    if (window.location.pathname !== "/game") window.history.pushState({}, "", "/game");
    socket.emit("room:create", { name: name.trim() }, (res) => {
      if ("error" in res) {
        setError(res.error);
        return;
      }
      saveSession(res);
      setRoomCode(res.code);
      setPlayerId(res.playerId);
      setStorePlayerId(res.playerId);
      setView("lobby");
    });
  };

  const handleJoin = () => {
    unlockAudio();
    if (!validateName()) return;
    if (!roomCode.trim()) {
      setError("Enter a room code");
      return;
    }
    leavingRef.current = false;
    if (window.location.pathname !== "/game") window.history.pushState({}, "", "/game");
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
        setStorePlayerId(res.playerId);
        setView("lobby");
      },
    );
  };

  const handleLeave = () => {
    leavingRef.current = true;
    if (room?.code) socket.emit("room:leave", { code: room.code });
    clearSession();
    setRoom(null);
    setStoreRoom(null);
    setPlayerId("");
    setStorePlayerId("");
    setRoomCode("");
    setTypingIds([]);
    setIncomingPrompt(null);
    setPowerResult(null);
    setActiveErrand(null);
    setActiveDialogueTargetId(null);
    stopAmbientDrone();
    window.history.replaceState({}, "", "/");
    setView("home");
  };

  const triggerNearbyAction = () => {
    if (!room || !nearbyPrompt) return;
    unlockAudio();
    if (nearbyPrompt.kind === "bell") {
      if (!nearbyPrompt.canRing) return;
      socket.emit("bell:ring", { code: room.code }, (res) => {
        if (!res?.ok && res?.error) {
          setToast(res.error);
          window.setTimeout(() => setToast(null), 2200);
        } else {
          playMidnightBell();
          triggerBellShake();
        }
      });
    } else if (nearbyPrompt.kind === "guest") {
      setActiveDialogueTargetId(nearbyPrompt.guestId);
    } else if (nearbyPrompt.kind === "errand") {
      socket.emit(
        "errand:start",
        { code: room.code, stationId: nearbyPrompt.station.id },
        (res) => {
          if (res?.ok) {
            setActiveErrand(nearbyPrompt.station);
          } else if (res?.error) {
            setToast(res.error);
            window.setTimeout(() => setToast(null), 2200);
          }
        },
      );
    }
  };

  const me = room?.players.find((p) => p.id === playerId);
  const isHost = Boolean(room && playerId && room.hostId === playerId);

  return (
    <Shell
      connected={connected}
      view={view}
      onEnter={() => navigate("/game", "auth")}
      onHome={() => {
        setInvited(false);
        navigate("/", "home");
      }}
    >
      {toast && <div className="floating-toast">{toast}</div>}
      {view === "home" && (
        <HomeView onEnter={() => navigate("/game", "auth")} connected={connected} />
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
            navigate("/", "home");
          }}
        />
      )}
      {view === "lobby" && room && (
        <LobbyView
          room={room}
          me={me}
          isHost={isHost}
          onLeave={handleLeave}
          renderMode={renderMode}
          onToggleRenderMode={() =>
            setRenderMode((m) => (m === "3d" ? "2d" : "3d"))
          }
        />
      )}
      {view === "game" && room && room.phase === "intro" && (
        <IntroCinematic room={room} />
      )}
      {view === "game" &&
        room &&
        (room.phase === "roam" || room.phase === "discussion") &&
        playView === "manor" && (
          <div className="roam-split">
            <div className="roam-stage">
              {renderMode === "3d" ? (
                <Suspense fallback={<GameCanvas />}>
                  <Manor3D />
                </Suspense>
              ) : (
                <GameCanvas />
              )}
              <RoamHud
                room={room}
                isHost={isHost}
                renderMode={renderMode}
                onToggleRenderMode={() =>
                  setRenderMode((m) => (m === "3d" ? "2d" : "3d"))
                }
                onSwitchToChat={() => {
                  setActiveErrand(null);
                  setActiveDialogueTargetId(null);
                  setPlayView("chat");
                }}
                onAction={triggerNearbyAction}
                onHostCallMeeting={() =>
                  socket.emit("game:beginVote", { code: room.code })
                }
                onLeave={handleLeave}
              />
              <Joystick
                actionLabel={
                  nearbyPrompt
                    ? nearbyPrompt.kind === "bell"
                      ? "RING BELL"
                      : nearbyPrompt.kind === "guest"
                        ? "TALK"
                        : "ERRAND"
                    : null
                }
                actionDisabled={
                  nearbyPrompt?.kind === "bell" && !nearbyPrompt.canRing
                }
                onAction={triggerNearbyAction}
              />
              {activeDialogueTargetId &&
                (() => {
                  const targetGuest = room.players.find(
                    (p) => p.id === activeDialogueTargetId,
                  );
                  if (!targetGuest) return null;
                  return (
                    <DialogueBox
                      room={room}
                      playerId={playerId}
                      guest={targetGuest}
                      typingIds={typingIds}
                      incomingPrompt={incomingPrompt}
                      onClearPrompt={() => setIncomingPrompt(null)}
                      onClose={() => setActiveDialogueTargetId(null)}
                    />
                  );
                })()}
              {activeErrand && (
                <ErrandModal
                  station={activeErrand}
                  onCancel={() => setActiveErrand(null)}
                  onComplete={(proof) => {
                    socket.emit(
                      "errand:complete",
                      {
                        code: room.code,
                        stationId: activeErrand.id,
                        proof,
                      },
                      () => {
                        setActiveErrand(null);
                      },
                    );
                  }}
                />
              )}
            </div>
            <RoomChatSidebar
              room={room}
              playerId={playerId}
              typingIds={typingIds}
              onSwitchToChat={() => {
                setActiveErrand(null);
                setActiveDialogueTargetId(null);
                setPlayView("chat");
              }}
            />
          </div>
        )}
      {view === "game" && room && room.phase === "unmasking" && room.unmasking && (
        <Unmasking data={room.unmasking} />
      )}
      {view === "game" &&
        room &&
        room.phase !== "intro" &&
        room.phase !== "unmasking" &&
        !(
          (room.phase === "roam" || room.phase === "discussion") &&
          playView === "manor"
        ) && (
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
            onSwitchToManor={
              room.phase === "roam" || room.phase === "discussion"
                ? () => setPlayView("manor")
                : undefined
            }
            error={error}
          />
        )}
    </Shell>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
