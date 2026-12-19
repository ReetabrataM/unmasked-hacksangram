import React from "react";
import { ArrowRight, ChevronLeft } from "lucide-react";

export function AuthView({
  name,
  setName,
  roomCode,
  setRoomCode,
  error,
  onCreate,
  onJoin,
  onBack,
}: {
  name: string;
  setName: (v: string) => void;
  roomCode: string;
  setRoomCode: (v: string) => void;
  error: string;
  onCreate: () => void;
  onJoin: () => void;
  onBack: () => void;
}) {
  return (
    <div className="auth">
      <span className="tiny">IDENTITY CHECK // 01</span>
      <h2>Who are you in the room?</h2>
      <p className="muted">
        Use a name your friends will recognize. This is your visible player
        identity.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (roomCode.trim()) onJoin();
          else onCreate();
        }}
      >
        <input
          autoFocus
          maxLength={24}
          placeholder="YOUR CODENAME"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="authbuttons">
          <button type="button" className="primary" onClick={onCreate}>
            CREATE PRIVATE ROOM <ArrowRight size={16} />
          </button>
          <button type="button" className="outline" onClick={onJoin}>
            JOIN ROOM
          </button>
        </div>
        <div className="join">
          <input
            maxLength={12}
            placeholder="ROOM CODE"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          />
          <button type="button" className="outline" onClick={onJoin}>
            JOIN <ArrowRight size={14} />
          </button>
        </div>
      </form>
      {error && <div className="error">{error}</div>}
      <button className="back" onClick={onBack}>
        <ChevronLeft size={14} /> BACK
      </button>
    </div>
  );
}
