import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  Hash,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { isMuted, toggleMute } from "../utils/sound";

type View = "home" | "auth" | "lobby" | "game";

function BrandMark() {
  return (
    <span className="site-logo" aria-hidden="true">
      <svg viewBox="0 0 30 18" fill="none">
        <path
          d="M2 13.5C6.2 6 10.6 3.2 15 3.2s8.8 2.8 13 10.3"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M8.2 13.5c2.1-3.9 4.4-5.7 6.8-5.7s4.7 1.8 6.8 5.7"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="15" cy="11.4" r="2" fill="currentColor" />
      </svg>
    </span>
  );
}

export function Shell({
  connected,
  view = "home",
  onEnter,
  onHome,
  children,
}: {
  connected: boolean;
  view?: View;
  onEnter?: () => void;
  onHome?: () => void;
  children: React.ReactNode;
}) {
  const [muted, setMuted] = useState(isMuted());
  const [menuOpen, setMenuOpen] = useState(false);
  const [overDark, setOverDark] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isHome = view === "home";
  const inverted = view === "game" || (isHome && overDark);

  useEffect(() => {
    setMenuOpen(false);
  }, [view]);

  useEffect(() => {
    if (!isHome) {
      setOverDark(false);
      return;
    }
    const check = () => {
      const el = document.getElementById("protocol");
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setOverDark(rect.top <= 58);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [isHome, view]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const scrollTo = (id: string) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const handleBrand = () => {
    setMenuOpen(false);
    if (isHome) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (view === "auth" && onHome) {
      onHome();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const toggleSound = () => setMuted(toggleMute());

  return (
    <main className={`app app--${view}`}>
      <div className="grain" />

      <header
        className={`site-nav${inverted ? " is-inverted" : ""} ${
          isHome ? "site-nav--home" : "site-nav--app"
        }`}
      >
        <div className="site-nav-left">
          <button
            type="button"
            className="site-brand"
            onClick={handleBrand}
            aria-label="UNMASKED — back to top"
          >
            <BrandMark />
            <span className="site-brand-name">UNMASKED</span>
          </button>

          {isHome ? (
            <>
              <div className="nav-menu-wrap" ref={menuRef}>
                <button
                  type="button"
                  className={`nav-pill nav-pill--ink nav-menu-btn${
                    menuOpen ? " is-open" : ""
                  }`}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  <span className="nav-orb">
                    <i />
                  </span>
                  <span className="nav-pill-label">Menu</span>
                </button>

                {menuOpen && (
                  <div className="nav-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      className="nav-menu-item"
                      onClick={() => {
                        setMenuOpen(false);
                        onEnter?.();
                      }}
                    >
                      <span className="nav-menu-icon">
                        <Play size={14} strokeWidth={1.8} />
                      </span>
                      <span className="nav-menu-text">
                        <b>Enter the hunt</b>
                        <small>Create or join a room</small>
                      </span>
                      <ArrowUpRight size={15} strokeWidth={1.7} />
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="nav-menu-item"
                      onClick={() => scrollTo("protocol")}
                    >
                      <span className="nav-menu-icon">
                        <Hash size={14} strokeWidth={1.8} />
                      </span>
                      <span className="nav-menu-text">
                        <b>The protocol</b>
                        <small>Trust no one — the big idea</small>
                      </span>
                      <ArrowUpRight size={15} strokeWidth={1.7} />
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="nav-menu-item"
                      onClick={() => scrollTo("protocol-steps")}
                    >
                      <span className="nav-menu-icon">
                        <Hash size={14} strokeWidth={1.8} />
                      </span>
                      <span className="nav-menu-text">
                        <b>How to play</b>
                        <small>Three moves, one machine</small>
                      </span>
                      <ArrowUpRight size={15} strokeWidth={1.7} />
                    </button>

                    <div className="nav-menu-sep" />

                    <div className="nav-menu-row">
                      <span
                        className={`nav-status${
                          connected ? "" : " is-off"
                        }`}
                      >
                        <i />
                        {connected ? "Server online" : "Reconnecting…"}
                      </span>
                      <button
                        type="button"
                        className="nav-sfx"
                        onClick={toggleSound}
                        aria-label={
                          muted ? "Unmute sound effects" : "Mute sound effects"
                        }
                      >
                        {muted ? (
                          <VolumeX size={13} strokeWidth={1.8} />
                        ) : (
                          <Volume2 size={13} strokeWidth={1.8} />
                        )}
                        <span>{muted ? "SFX off" : "SFX on"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="nav-pill nav-pill--soft nav-links">
                <button type="button" onClick={() => scrollTo("protocol")}>
                  How to play
                </button>
                <button type="button" onClick={() => scrollTo("protocol-steps")}>
                  Hunt modes
                </button>
              </div>
            </>
          ) : (
            <div className="nav-pill nav-pill--soft nav-crumb">
              <span className="nav-crumb-dot" aria-hidden="true" />
              <span>
                {view === "auth"
                  ? "Identity check"
                  : view === "lobby"
                    ? "War room"
                    : "Live hunt"}
              </span>
            </div>
          )}
        </div>

        <div className="site-nav-right">
          {isHome ? (
            <button
              type="button"
              className="nav-pill nav-pill--soft nav-cta"
              onClick={onEnter}
              aria-label="Enter the hunt"
            >
              <span className="nav-orb nav-orb--dark">
                <ArrowUpRight size={13} strokeWidth={2} />
              </span>
              <span className="nav-pill-label">Enter the hunt</span>
              <span className="nav-cta-dot" aria-hidden="true" />
            </button>
          ) : (
            <>
              <span
                className={`nav-status-chip${connected ? "" : " is-off"}`}
                role="status"
              >
                <i />
                <span>{connected ? "Online" : "Reconnecting…"}</span>
              </span>
              <button
                type="button"
                className="nav-pill nav-pill--soft nav-sfx-pill"
                onClick={toggleSound}
                aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
                title={muted ? "Unmute SFX" : "Mute SFX"}
              >
                {muted ? (
                  <VolumeX size={14} strokeWidth={1.8} />
                ) : (
                  <Volume2 size={14} strokeWidth={1.8} />
                )}
                <span className="nav-pill-label">
                  {muted ? "SFX off" : "SFX on"}
                </span>
              </button>
              {view === "auth" && onHome && (
                <button
                  type="button"
                  className="nav-pill nav-pill--ink"
                  onClick={onHome}
                >
                  <span className="nav-orb">
                    <ChevronLeft size={13} strokeWidth={2.2} />
                  </span>
                  <span className="nav-pill-label">Back</span>
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {children}

      {!isHome && (
        <footer className="site-foot">
          <span>UNMASKED © 2026</span>
          <span>SHREYAN DASGUPTA · TAMAJIT GHOSH · REETABRATA MANDAL</span>
          <span>CLASSIC HUNT // PROTOCOL 02</span>
        </footer>
      )}
    </main>
  );
}
