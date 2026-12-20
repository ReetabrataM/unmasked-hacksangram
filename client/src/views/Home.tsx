import React, { useEffect, useRef } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Eye,
  MessagesSquare,
  Radar,
  Vote,
} from "lucide-react";

const STEPS = [
  {
    n: "01",
    icon: <Radar size={19} strokeWidth={1.6} />,
    title: "Enter the room",
    tag: "ROOM CODE · ANY DEVICE",
    body: "Open a private room or start a solo hunt. Share the code — your friends drop in from any browser, no downloads, no accounts.",
  },
  {
    n: "02",
    icon: <MessagesSquare size={19} strokeWidth={1.6} />,
    title: "Read the room",
    tag: "LIVE CHAT · SECRET ROLES",
    body: "Everyone gets a secret role and one player is a machine. Question alibis, test memories, and watch who adapts a little too well.",
  },
  {
    n: "03",
    icon: <Vote size={19} strokeWidth={1.6} />,
    title: "Expose the mask",
    tag: "VOTE · LIVE REVEAL",
    body: "Spend your role power, interrogate a suspect, then cast your vote. The server unmasks the undercover AI in a live reveal.",
  },
];

export function HomeView({
  onEnter,
  connected = true,
}: {
  onEnter: () => void;
  connected?: boolean;
}) {
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = heroRef.current;
    if (!node) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;

    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = node.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        node.style.setProperty("--px", x.toFixed(3));
        node.style.setProperty("--py", y.toFixed(3));
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(frame);
      node.style.setProperty("--px", "0");
      node.style.setProperty("--py", "0");
    };

    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="mf-home">
      <section className="mf-hero" ref={heroRef}>
        <div className="mf-hero-canvas">
          <div className="mf-orb-wrap" aria-hidden="true">
            <div className="mf-orb">
              <i className="mf-orb-core" />
              <i className="mf-orb-ring" />
            </div>
          </div>

          <div className="mf-hero-title-wrap">
            <h1 className="mf-hero-title">
              <span className="mf-title-line mf-title-line--1">
                <span>Find the AI.</span>
              </span>
              <span className="mf-title-line mf-title-line--2">
                <span>
                  <em>Trust</em> no one.
                </span>
              </span>
            </h1>
          </div>

          <div className="mf-hand mf-hand--human" aria-hidden="true">
            {/* Human hand: Pexels photo 15003260 (Pexels License), background removed */}
            <img src="/assets/hand-human.png" alt="" draggable={false} />
          </div>
          <div className="mf-hand mf-hand--robot" aria-hidden="true">
            <img src="/assets/hand-robot.svg" alt="" draggable={false} />
          </div>

          <div className="mf-hero-meta">
            <div className="mf-hero-note">
              <span className="mf-kicker">// SOCIAL DEDUCTION PROTOCOL</span>
              <p>
                One of them isn&apos;t human. Talk, interrogate and read between
                the lines — then expose the machine before it learns to win.
              </p>
            </div>

            <div className="mf-hero-tick" aria-hidden="true">
              <i />
            </div>

            <div className="mf-hero-actions">
              <button
                type="button"
                className="mf-pill mf-pill--ink"
                onClick={onEnter}
              >
                Enter the hunt
                <ArrowUpRight size={15} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                className="mf-pill"
                onClick={() => scrollTo("protocol")}
              >
                How to play
              </button>
              <span
                className={`mf-pill mf-pill--meta ${
                  connected ? "" : "is-off"
                }`}
                role="status"
              >
                <i />
                {connected ? "Server online" : "Reconnecting…"}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section id="protocol" className="mf-dark">
        <div className="mf-dark-stage">
          <div className="mf-dark-flare" aria-hidden="true" />
          <span className="mf-dark-corner mf-dark-corner--tl">
            02 — The Protocol
          </span>
          <span className="mf-dark-corner mf-dark-corner--tr">
            Human / Machine
          </span>

          <h2 className="mf-dark-title reveal-on-scroll">
            <span>Trust</span>
            <span className="mf-dark-title-gap" aria-hidden="true">
              <i />
            </span>
            <span>No One</span>
          </h2>

          <div className="mf-dark-copy reveal-on-scroll">
            <strong>Nothing is as it seems.</strong>
            <p>
              A hidden intelligence sits in every room. Question alibis, test
              memories and unmask the machine before it learns how to win.
            </p>
          </div>

          <button
            type="button"
            className="mf-dark-scroll"
            onClick={() => scrollTo("protocol-steps")}
          >
            <span>Scroll to read the room</span>
            <ArrowDown size={14} strokeWidth={1.6} />
          </button>
        </div>

        <div className="mf-dark-steps" id="protocol-steps">
          <div className="mf-steps-head">
            <div>
              <span className="mf-kicker mf-kicker--light">
                // HOW THE HUNT WORKS
              </span>
              <h3>
                Three moves.
                <br />
                <span>One machine to unmask.</span>
              </h3>
            </div>
            <div className="mf-steps-cta">
              <p>
                No downloads. No accounts. Just a room code and your instincts.
              </p>
              <button
                type="button"
                className="mf-pill mf-pill--white"
                onClick={onEnter}
              >
                Start a hunt
                <ArrowUpRight size={15} strokeWidth={1.8} />
              </button>
            </div>
          </div>

          <div className="mf-steps-grid">
            {STEPS.map((step) => (
              <article key={step.n} className="mf-step reveal-on-scroll">
                <div className="mf-step-top">
                  <span className="mf-step-num">{step.n}</span>
                  <span className="mf-step-icon">{step.icon}</span>
                </div>
                <h4>{step.title}</h4>
                <p>{step.body}</p>
                <span className="mf-step-tag">{step.tag}</span>
              </article>
            ))}
          </div>

          <div className="mf-step-strip reveal-on-scroll">
            <div>
              <Eye size={16} strokeWidth={1.6} />
              <span>
                <b>Private rooms</b>
                Invite 3–8 friends with one code
              </span>
            </div>
            <div>
              <Radar size={16} strokeWidth={1.6} />
              <span>
                <b>Solo hunt</b>
                Test your instincts against the AI
              </span>
            </div>
            <div>
              <MessagesSquare size={16} strokeWidth={1.6} />
              <span>
                <b>Daily case</b>
                A fresh topic for every war room
              </span>
            </div>
          </div>

          <footer className="mf-dark-foot">
            <span>UNMASKED © 2026</span>
            <span className="mf-dark-credits">
              SHREYAN DASGUPTA · TAMAJIT GHOSH · REETABRATA MANDAL
            </span>
            <span>PROTOCOL 02 — CLASSIC HUNT</span>
          </footer>
        </div>
      </section>
    </div>
  );
}
