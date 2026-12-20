import React, { useEffect, useRef } from "react";
import { useGameStore } from "../store/gameStore";

/**
 * Dynamically imports Phaser 3 so initial landing-page JS stays lightweight.
 * Mounts exactly one Phaser.Game instance and destroys it cleanly on unmount.
 */
export function GameCanvas({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<import("phaser").Game | null>(null);
  const reducedEffects = useGameStore((s) => s.reducedEffects);

  useEffect(() => {
    let cancelled = false;

    async function mount() {
      const container = containerRef.current;
      if (!container || gameRef.current) return;

      const [{ default: Phaser }, { BootScene }, { ManorScene }] =
        await Promise.all([
          import("phaser"),
          import("./scenes/Boot"),
          import("./scenes/Manor"),
        ]);

      if (cancelled || !containerRef.current || gameRef.current) return;

      const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: containerRef.current,
        backgroundColor: "#0e0c14",
        pixelArt: true,
        roundPixels: true,
        antialias: false,
        scale: {
          mode: Phaser.Scale.RESIZE,
          width: "100%",
          height: "100%",
        },
        scene: [BootScene, ManorScene],
      });

      gameRef.current = game;
    }

    void mount();

    return () => {
      cancelled = true;
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`phaser-wrap ${reducedEffects ? "reduced-fx" : ""} ${className}`}
      aria-label="Blackwood Manor live masquerade world"
    />
  );
}
