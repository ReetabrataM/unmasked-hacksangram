import React from "react";
import type { PublicRoom } from "@unmasked/shared";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";

/**
 * Identical role-neutral intro cinematic for every guest.
 * Never displays role, AI count breakdown per seat, or secret words.
 */
export function IntroCinematic({ room }: { room: PublicRoom }) {
  return (
    <div className="cinematic-overlay intro-cinematic" role="status" aria-live="polite">
      <div className="cinematic-inner">
        <span className="tiny">{room.caseIntro.caseNumber} // BLACKWOOD MANOR</span>
        <h1 className="cinematic-title">One of you is not human.</h1>
        <p className="muted">
          Complete manor errands. Watch who lingers. Ring the Midnight Bell at the Table.
        </p>
        <div className="intro-lineup">
          {room.players.map((p) => (
            <div className="intro-guest" key={p.id}>
              <img
                src={renderPortraitDataUrl(p.appearance, 3)}
                alt={p.name}
                className="pixel-img"
              />
              <span>{p.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
