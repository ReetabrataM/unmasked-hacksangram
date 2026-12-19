import React from "react";

export function Shell({
  connected,
  children,
}: {
  connected: boolean;
  children: React.ReactNode;
}) {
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
