import React, { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isMuted, toggleMute } from "../utils/sound";

export function Shell({
  connected,
  children,
}: {
  connected: boolean;
  children: React.ReactNode;
}) {
  const [muted, setMuted] = useState(isMuted());

  return (
    <main>
      <div className="grain" />
      <nav>
        <div className="brand">
          <span className="mark">◈</span> UNMASKED
        </div>
        <div className="navright">
          <span className={`live ${connected ? "" : "offline-pill"}`}>
            <i /> {connected ? "SERVER ONLINE" : "RECONNECTING…"}
          </span>
          <button
            type="button"
            className="sound-toggle"
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            onClick={() => setMuted(toggleMute())}
            title={muted ? "Unmute SFX" : "Mute SFX"}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{muted ? "SFX OFF" : "SFX ON"}</span>
          </button>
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
        <span>CLASSIC HUNT // PROTOCOL 02</span>
      </footer>
    </main>
  );
}
