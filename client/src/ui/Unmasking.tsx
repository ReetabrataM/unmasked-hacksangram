import React, { useEffect } from "react";
import type { UnmaskingData } from "@unmasked/shared";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";
import { playUnmaskingSting } from "../game/audio/synth";

export function Unmasking({ data }: { data: UnmaskingData }) {
  useEffect(() => {
    playUnmaskingSting(data.wasAI);
  }, [data.wasAI, data.targetId]);

  const portrait = data.appearance
    ? renderPortraitDataUrl(data.appearance, 5)
    : null;

  return (
    <div className="cinematic-overlay unmasking-overlay" role="status" aria-live="assertive">
      <div className="cinematic-inner">
        <span className="tiny">THE FOYER DOOR OPENS // UNMASKING</span>
        {portrait && (
          <div className={`unmask-stage ${data.wasAI ? "is-ai" : "is-human"}`}>
            <img
              src={portrait}
              alt={data.targetName ?? "Guest"}
              className="pixel-img unmask-sprite"
            />
          </div>
        )}
        <h1 className="cinematic-title glitch-text">
          {data.targetName
            ? data.wasAI
              ? `${data.targetName} was NOT human.`
              : `${data.targetName} was a human guest.`
            : "No guest was unmasked."}
        </h1>
        <p className="muted">
          {data.targetName
            ? data.wasAI
              ? data.remainingAI > 0
                ? `${data.remainingAI} hidden intelligence still remains inside the manor…`
                : "Blackwood Manor is safe."
              : data.wasMole
                ? "Wait — they were secretly aiding the hidden intelligence!"
                : "An innocent guest was sent into the night."
            : "A divided vote leaves the mask hidden."}
        </p>
      </div>
    </div>
  );
}
