import React, { useEffect, useState } from "react";
import { Check, Copy, Link2, Share2, X } from "lucide-react";
import { SERVER_URL } from "../socket";

export function useInviteUrl(roomCode: string): {
  inviteUrl: string;
  isLocalOnly: boolean;
} {
  const [lanHost, setLanHost] = useState<string | null>(null);
  const host = window.location.hostname;
  const isLoopback = host === "localhost" || host === "127.0.0.1";

  useEffect(() => {
    if (!isLoopback) return;
    let active = true;
    fetch(`${SERVER_URL}/network`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { lanHost?: string | null } | null) => {
        if (active && data?.lanHost) setLanHost(data.lanHost);
      })
      .catch(() => {
        // fallback to current origin if /network is unreachable
      });
    return () => {
      active = false;
    };
  }, [isLoopback]);

  const origin =
    isLoopback && lanHost
      ? `${window.location.protocol}//${lanHost}${window.location.port ? `:${window.location.port}` : ""}`
      : window.location.origin;

  return {
    inviteUrl: `${origin}/?room=${encodeURIComponent(roomCode)}`,
    isLocalOnly: isLoopback && !lanHost,
  };
}

export function InviteModal({
  roomCode,
  onClose,
}: {
  roomCode: string;
  onClose: () => void;
}) {
  const { inviteUrl, isLocalOnly } = useInviteUrl(roomCode);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard?.writeText(value);
      setter(true);
      window.setTimeout(() => setter(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";
  const handleShare = async () => {
    try {
      await navigator.share({
        title: `Join UNMASKED room ${roomCode}`,
        text: `Find the undercover AI with us — room code ${roomCode}`,
        url: inviteUrl,
      });
    } catch {
      // user cancelled or share unavailable
    }
  };

  return (
    <div
      className="sideop-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Invite players"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sideop-window invite-modal">
        <button
          type="button"
          className="modal-close"
          aria-label="Close invite modal"
          onClick={onClose}
        >
          <X size={18} />
        </button>

        <span className="tiny">INVITE INVESTIGATORS</span>
        <h2>Share the link.</h2>
        <p className="muted">
          Send this link to friends to jump straight into room{" "}
          <strong className="invite-code-accent">{roomCode}</strong>.
        </p>

        <div className="invite-url-box">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            aria-label="Invite link"
            onFocus={(e) => e.currentTarget.select()}
          />
          <button
            type="button"
            className="primary invite-copy-btn"
            onClick={() => copyText(inviteUrl, setCopiedLink)}
          >
            {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
            {copiedLink ? "Copied" : "Copy link"}
          </button>
        </div>

        {isLocalOnly && (
          <p className="invite-note">
            Tip: open via your LAN IP so friends on the same Wi-Fi can join with
            this link.
          </p>
        )}

        <div className="invite-modal-actions">
          <button
            type="button"
            className="outline"
            onClick={() => copyText(roomCode, setCopiedCode)}
          >
            {copiedCode ? <Check size={14} /> : <Copy size={14} />}
            {copiedCode ? "Code copied" : `Code: ${roomCode}`}
          </button>
          {canShare && (
            <button type="button" className="outline" onClick={handleShare}>
              <Share2 size={14} /> Share
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
