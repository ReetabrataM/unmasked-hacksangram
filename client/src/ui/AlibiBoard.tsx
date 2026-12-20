import React from "react";
import { Eye } from "lucide-react";
import type { Sighting } from "@unmasked/shared";

export function AlibiBoard({ sightings }: { sightings: Sighting[] }) {
  return (
    <div className="alibi-board">
      <div className="alibi-head">
        <Eye size={13} />
        <span className="tiny">YOUR ALIBI BOARD</span>
      </div>
      {sightings.length === 0 ? (
        <small className="muted">
          No room sightings recorded yet. Roam the manor to spot guests.
        </small>
      ) : (
        <div className="alibi-list">
          {sightings.slice(-8).reverse().map((s) => (
            <div className="alibi-item" key={s.id}>
              <b>{s.otherName}</b>
              <span>{s.roomName}</span>
              <time>{s.elapsedLabel}</time>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
