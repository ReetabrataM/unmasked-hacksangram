import React from "react";
import {
  ACCESSORY_TYPES,
  GUEST_PALETTES,
  MASK_TYPES,
  type Appearance,
} from "@unmasked/shared";
import { renderPortraitDataUrl } from "../game/sprites/SpriteFactory";

export function CustomizeMask({
  appearance,
  onChange,
}: {
  appearance: Appearance;
  onChange: (next: Appearance) => void;
}) {
  const portrait = renderPortraitDataUrl(appearance, 4);

  return (
    <div className="customize-panel">
      <div className="customize-preview">
        <img
          src={portrait}
          alt={`Guest preview wearing ${appearance.mask} mask`}
          className="pixel-img"
        />
        <span className="tiny">YOUR DISGUISE</span>
        <div className="silhouette-toggle">
          <button
            type="button"
            className={appearance.silhouette === "coat" ? "active" : ""}
            onClick={() => onChange({ ...appearance, silhouette: "coat" })}
          >
            COAT
          </button>
          <button
            type="button"
            className={appearance.silhouette === "gown" ? "active" : ""}
            onClick={() => onChange({ ...appearance, silhouette: "gown" })}
          >
            GOWN
          </button>
        </div>
      </div>

      <div className="customize-controls">
        <div>
          <span className="tiny">MASK ({MASK_TYPES.length})</span>
          <div className="chip-grid">
            {MASK_TYPES.map((mask) => (
              <button
                type="button"
                key={mask}
                className={`masq-chip ${appearance.mask === mask ? "active" : ""}`}
                onClick={() => onChange({ ...appearance, mask })}
              >
                {mask.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="tiny">PALETTE ({GUEST_PALETTES.length})</span>
          <div className="palette-grid">
            {GUEST_PALETTES.map((pal) => (
              <button
                type="button"
                key={pal.id}
                title={pal.label}
                aria-label={pal.label}
                className={`palette-swatch ${appearance.paletteId === pal.id ? "active" : ""}`}
                style={{
                  background: `linear-gradient(135deg, ${pal.coat} 55%, ${pal.trim} 100%)`,
                }}
                onClick={() => onChange({ ...appearance, paletteId: pal.id })}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="tiny">ACCESSORY ({ACCESSORY_TYPES.length})</span>
          <div className="chip-grid">
            {ACCESSORY_TYPES.map((acc) => (
              <button
                type="button"
                key={acc}
                className={`masq-chip ${appearance.accessory === acc ? "active" : ""}`}
                onClick={() => onChange({ ...appearance, accessory: acc })}
              >
                {acc.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
