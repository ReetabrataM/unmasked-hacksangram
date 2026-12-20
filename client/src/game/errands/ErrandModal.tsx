import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Flame, Mail, Wine, X } from "lucide-react";
import type { ErrandStation } from "@unmasked/shared";
import { playErrandChime } from "../audio/synth";

export function ErrandModal({
  station,
  onComplete,
  onCancel,
}: {
  station: ErrandStation;
  onComplete: (proof: string) => void;
  onCancel: () => void;
}) {
  const [done, setDone] = useState(false);
  const finishedRef = useRef(false);

  const finish = (proof: string) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setDone(true);
    playErrandChime();
    window.setTimeout(() => onComplete(proof), 420);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="masq-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={station.label}
    >
      <div className="masq-modal errand-window">
        <button
          type="button"
          className="modal-close"
          aria-label="Close errand"
          onClick={onCancel}
        >
          <X size={18} />
        </button>
        <span className="tiny">
          MANOR ERRAND // {station.roomId.toUpperCase()}
        </span>
        <h2>{station.label}</h2>

        {done ? (
          <div className="errand-success">
            <Check size={28} />
            <b>Errand Complete — Evening Meter increased!</b>
          </div>
        ) : station.kind === "portraits" ? (
          <PortraitMatchGame onSolve={() => finish("portraits_ok")} />
        ) : station.kind === "wine" ? (
          <WinePourGame onSolve={() => finish("wine_ok")} />
        ) : station.kind === "candelabras" ? (
          <CandelabraGame onSolve={() => finish("candles_ok")} />
        ) : station.kind === "clock" ? (
          <ClockWindGame onSolve={() => finish("clock_ok")} />
        ) : station.kind === "letters" ? (
          <LetterSortGame onSolve={() => finish("letters_ok")} />
        ) : (
          <CellarVintageGame onSolve={() => finish("vintage_ok")} />
        )}
      </div>
    </div>
  );
}

function PortraitMatchGame({ onSolve }: { onSolve: () => void }) {
  const symbols = ["🎭", "🦊", "🦉"];
  const deck = useMemo(
    () => [...symbols, ...symbols].sort(() => Math.random() - 0.5),
    [],
  );
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);

  const clickCard = (idx: number) => {
    if (flipped.length === 2 || flipped.includes(idx) || matched.includes(idx)) return;
    const next = [...flipped, idx];
    setFlipped(next);
    if (next.length === 2) {
      if (deck[next[0]] === deck[next[1]]) {
        const nextMatched = [...matched, next[0], next[1]];
        setMatched(nextMatched);
        setFlipped([]);
        if (nextMatched.length === deck.length) onSolve();
      } else {
        window.setTimeout(() => setFlipped([]), 520);
      }
    }
  };

  return (
    <div className="errand-body">
      <p className="muted">Match all 3 mask portrait pairs.</p>
      <div className="portrait-grid">
        {deck.map((sym, idx) => {
          const open = flipped.includes(idx) || matched.includes(idx);
          return (
            <button
              type="button"
              key={idx}
              className={`portrait-card ${open ? "open" : ""} ${matched.includes(idx) ? "matched" : ""}`}
              onClick={() => clickCard(idx)}
            >
              {open ? sym : "?"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WinePourGame({ onSolve }: { onSolve: () => void }) {
  const [level, setLevel] = useState(0);
  const [pouring, setPouring] = useState(false);

  useEffect(() => {
    if (!pouring) return;
    const id = window.setInterval(() => {
      setLevel((l) => {
        const next = l + 3.2;
        if (next >= 100) {
          setPouring(false);
          return 0; // spilled — try again
        }
        return next;
      });
    }, 45);
    return () => window.clearInterval(id);
  }, [pouring]);

  const stopPour = () => {
    setPouring(false);
    if (level >= 62 && level <= 84) {
      onSolve();
    }
  };

  return (
    <div className="errand-body">
      <p className="muted">Hold to pour wine into the golden target band (62–84%).</p>
      <div className="wine-glass">
        <div className="wine-target" />
        <div className="wine-fill" style={{ height: `${level}%` }} />
      </div>
      <small>{Math.round(level)}%</small>
      <button
        type="button"
        className="primary errand-action-btn"
        onMouseDown={() => setPouring(true)}
        onMouseUp={stopPour}
        onMouseLeave={() => pouring && stopPour()}
        onTouchStart={(e) => {
          e.preventDefault();
          setPouring(true);
        }}
        onTouchEnd={(e) => {
          e.preventDefault();
          stopPour();
        }}
      >
        <Wine size={15} /> {pouring ? "POURING..." : "HOLD TO POUR"}
      </button>
    </div>
  );
}

function CandelabraGame({ onSolve }: { onSolve: () => void }) {
  const order = useMemo(() => {
    const arr = [0, 1, 2, 3];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, []);
  const [lit, setLit] = useState<number[]>([]);
  const [hintIdx, setHintIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHintIdx((prev) => (prev + 1) % order.length);
    }, 650);
    return () => window.clearInterval(id);
  }, [order.length]);

  const pressCandle = (idx: number) => {
    const expected = order[lit.length];
    if (idx === expected) {
      const next = [...lit, idx];
      setLit(next);
      if (next.length === order.length) onSolve();
    } else {
      setLit([]);
    }
  };

  return (
    <div className="errand-body">
      <p className="muted">
        Light the 4 candelabras in order: <b>{order.map((n) => n + 1).join(" → ")}</b>
      </p>
      <div className="candle-row">
        {[0, 1, 2, 3].map((i) => {
          const isLit = lit.includes(i);
          const isHint = !isLit && order[hintIdx] === i;
          return (
            <button
              type="button"
              key={i}
              className={`candle-btn ${isLit ? "lit" : ""} ${isHint ? "hint" : ""}`}
              onClick={() => pressCandle(i)}
            >
              <Flame size={20} />
              <span>{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ClockWindGame({ onSolve }: { onSolve: () => void }) {
  const [hour, setHour] = useState(7);

  const wind = () => {
    const next = (hour % 12) + 1;
    setHour(next);
    if (next === 12) onSolve();
  };

  return (
    <div className="errand-body">
      <p className="muted">Wind the manor clock to midnight (12:00).</p>
      <div className="clock-dial">
        <div
          className="clock-hand"
          style={{ transform: `rotate(${(hour % 12) * 30}deg)` }}
        />
        <span className="clock-readout">{hour}:00</span>
      </div>
      <button type="button" className="primary errand-action-btn" onClick={wind}>
        WIND +1 HOUR
      </button>
    </div>
  );
}

function LetterSortGame({ onSolve }: { onSolve: () => void }) {
  const targetOrder = ["LIBRARY", "STUDY", "FOYER", "CELLAR"];
  const [placed, setPlaced] = useState<string[]>([]);
  const letters = useMemo(
    () => [...targetOrder].sort(() => Math.random() - 0.5),
    [],
  );

  const pick = (name: string) => {
    if (placed.includes(name)) return;
    if (name === targetOrder[placed.length]) {
      const next = [...placed, name];
      setPlaced(next);
      if (next.length === targetOrder.length) onSolve();
    } else {
      setPlaced([]);
    }
  };

  return (
    <div className="errand-body">
      <p className="muted">
        Deliver letters in order: <b>{targetOrder.join(" → ")}</b>
      </p>
      <div className="letter-grid">
        {letters.map((name) => {
          const done = placed.includes(name);
          return (
            <button
              type="button"
              key={name}
              disabled={done}
              className={`letter-btn ${done ? "done" : ""}`}
              onClick={() => pick(name)}
            >
              <Mail size={14} /> {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CellarVintageGame({ onSolve }: { onSolve: () => void }) {
  const years = ["1921", "1894", "1955", "1908"];
  const [wrong, setWrong] = useState("");

  return (
    <div className="errand-body">
      <p className="muted">Select the authentic Blackwood reserve vintage: <b>1894</b>.</p>
      <div className="letter-grid">
        {years.map((y) => (
          <button
            type="button"
            key={y}
            className="letter-btn"
            onClick={() => {
              if (y === "1894") onSolve();
              else setWrong(`Bottle ${y} is a decoy — check the wax seal.`);
            }}
          >
            <Wine size={14} /> {y}
          </button>
        ))}
      </div>
      {wrong && <small className="error">{wrong}</small>}
    </div>
  );
}
