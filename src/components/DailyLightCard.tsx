import { useEffect, useState } from "react";
import { Sun, ShieldCheck } from "lucide-react";
import { fetchDailyLight, type DailyLight } from "../lib/primus";

interface DailyLightCardProps {
  /** Called when the player wants to jump into today's puzzle. */
  onPlay: (puzzleIndex: number) => void;
}

export function DailyLightCard({ onPlay }: DailyLightCardProps) {
  const [daily, setDaily] = useState<DailyLight | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const dailyLight = await fetchDailyLight();
        if (!cancelled) {
          setDaily(dailyLight);
        }
      } catch (err) {
        if (!cancelled) {
          // Set error state by leaving daily null; UI will show error below.
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <section className="panel-block panel-primus">
        <h3 className="panel-title">Daily Light</h3>
        <p className="muted">Attesting today&rsquo;s beacon&hellip;</p>
      </section>
    );
  }

  if (!daily) {
    return (
      <section className="panel-block panel-primus panel-primus-error">
        <h3 className="panel-title">Daily Light</h3>
        <p className="muted">Could not load today's puzzle.</p>
        <p className="muted">Primus zkTLS runs server-side; the puzzle still works without it.</p>
      </section>
    );
  }

  const puzzleNumber = daily.puzzleIndex + 1;
  const attested = daily.verification && (daily.verification as { valid?: boolean }).valid === true;

  return (
    <section className="panel-block panel-primus">
      <div className="primus-head">
        <Sun size={18} aria-hidden="true" />
        <h3 className="panel-title">Daily Light</h3>
        <span
          className={`primus-badge ${attested ? "primus-badge-ok" : "primus-badge-wait"}`}
          title={daily.modeLabel}
        >
          {daily.mode === "primus-network" ? "Primus Network" : "Local demo attestor"}
        </span>
      </div>

      <p className="panel-date">Puzzle {puzzleNumber} &middot; {daily.date}</p>

      <div className="primus-details">
        {daily.randomness && (
          <div className="primus-row">
            <span className="primus-label">Beacon round</span>
            <span className="primus-value">{daily.round ?? "—"}</span>
          </div>
        )}
        <div className="primus-row">
          <span className="primus-label">Attested by</span>
          <span className="primus-value" title={daily.attestorAddress}>
            {daily.attestorAddress.slice(0, 6)}&hellip;{daily.attestorAddress.slice(-4)}
          </span>
        </div>
        <div className="primus-row">
          <span className="primus-label">Signature</span>
          <span className="primus-value">{daily.signature ? daily.signature.slice(0, 16) + "…" : "—"}</span>
        </div>
        {daily.fallbackReason && (
          <div className="primus-row primus-row-note">
            <span className="primus-label">Mode</span>
            <span className="primus-value primus-value-note">{daily.modeLabel}</span>
          </div>
        )}
      </div>

      {attested && (
        <div className="primus-verified">
          <ShieldCheck size={16} aria-hidden="true" />
          <span className="primus-verified-text">Verified by Primus zkTLS &middot; tamper-proof seal</span>
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary btn-full"
        onClick={() => onPlay(daily.puzzleIndex)}
        disabled={daily.randomness == null}
        title={attested ? "Play today&rsquo;s puzzle" : "Waiting for a valid attestation"}
      >
        {attested ? <span>Play today&rsquo;s puzzle &rsaquo;</span> : <span>Verifying beacon&hellip;</span>}
      </button>

      <p className="muted primus-note">
        {daily.cached ? `Cached at ${new Date(daily.cached).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
        {daily.mode === "local" ? " · No Primus credentials needed (demo attestor)" : ""}
      </p>
    </section>
  );
}
