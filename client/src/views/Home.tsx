import React from "react";
import { ArrowRight, Eye, Radio, Vote, Zap } from "lucide-react";

export function HomeView({ onEnter }: { onEnter: () => void }) {
  return (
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
        A hidden intelligence has entered the room. Talk to your friends. Read
        between the lines. Unmask the machine before it learns how to win.
      </p>
      <button className="primary xl" onClick={onEnter}>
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
              Cast your vote. The server reveals the undercover intelligence.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
