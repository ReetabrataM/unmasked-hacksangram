import React from "react";
import { ArrowRight, ChevronLeft, Link2 } from "lucide-react";

export function AuthView({
  name,
  setName,
  roomCode,
  setRoomCode,
  invited,
  error,
  onCreate,
  onJoin,
  onBack,
}: {
  name: string;
  setName: (v: string) => void;
  roomCode: string;
  setRoomCode: (v: string) => void;
  invited?: boolean;
  error: string;
  onCreate: () => void;
  onJoin: () => void;
  onBack: () => void;
}) {
  return (
    <div className="auth">
      <span className="tiny">IDENTITY CHECK // 01</span>
      <h2>{invited ? "You've been invited." : "Who are you in the room?"}</h2>
      <p className="muted">
        {invited
          ? "Pick a codename to jump straight into the investigation."
          : "Use a name your friends will recognize. This is your visible player identity."}
      </p>
      {invited && roomCode && (
        <div className="invite-banner">
          <Link2 size={14} /> JOINING ROOM <b>{roomCode}</b>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (invited || roomCode.trim()) onJoin();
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
          {invited ? (
            <>
              <button type="submit" className="primary">
                Join room {roomCode} <ArrowRight size={16} />
              </button>
              <button type="button" className="outline" onClick={onCreate}>
                Create new
              </button>
            </>
          ) : (
            <>
              <button type="button" className="primary" onClick={onCreate}>
                Create private room <ArrowRight size={16} />
              </button>
              <button type="button" className="outline" onClick={onJoin}>
                Join room
              </button>
            </>
          )}
        </div>
        <div className="join">
          <input
            maxLength={12}
            placeholder="ROOM CODE"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          />
          <button type="button" className="outline" onClick={onJoin}>
            Join <ArrowRight size={14} />
          </button>
        </div>
      </form>
      {error && <div className="error">{error}</div>}
      <button className="back" onClick={onBack}>
        <ChevronLeft size={14} /> Back
      </button>
    </div>
  );
}
