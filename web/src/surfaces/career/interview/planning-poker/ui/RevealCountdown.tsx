/**
 * The synchronized 3·2·1 reveal flourish. Every client derives the count from
 * the host-published `revealAt` wall-clock, so the whole room flips together.
 * Purely presentational — the host owns the actual reveal (see
 * `usePlanningPoker`). Respects reduced motion; each tick plays a soft cue.
 */
import { useEffect, useRef, useState } from 'react';
import { playCue, usePrefersReducedMotion } from '../chrome';
import { usePokerStrings } from '../strings';
import { REVEAL_COUNTDOWN_MS } from '../usePlanningPoker';

const STEP = REVEAL_COUNTDOWN_MS / 3;

export function RevealCountdown({ revealAt }: { revealAt: number }) {
  const t = usePokerStrings();
  const reduced = usePrefersReducedMotion();
  const [now, setNow] = useState(() => Date.now());
  const lastN = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), reduced ? 200 : 70);
    return () => window.clearInterval(id);
  }, [reduced]);

  const remaining = Math.max(0, revealAt - now);
  // Clamp to 0–3: a client whose clock lags the host could otherwise briefly
  // show "4" before "3" (remaining is derived from the host's wall-clock).
  const n = Math.min(3, Math.max(0, Math.ceil(remaining / STEP)));

  // One cue per number as it changes (respects the global mute).
  useEffect(() => {
    if (lastN.current === n) return;
    lastN.current = n;
    if (n >= 1) playCue('countdown');
    else playCue('go');
  }, [n]);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
      role="status"
      aria-live="polite"
      aria-label={t.poker.revealingSoon}
    >
      <div className="flex flex-col items-center gap-3">
        {n >= 1 ? (
          <span key={n} className={reduced ? 'poker-count poker-count--static' : 'poker-count'}>
            {n}
          </span>
        ) : (
          <span className="poker-count poker-count--go">✦</span>
        )}
        <span className="rounded-full bg-slate-950/70 px-3 py-1 text-xs font-black uppercase tracking-[0.2em] text-white/90 shadow-lg backdrop-blur">
          {t.poker.revealingSoon}
        </span>
      </div>
    </div>
  );
}
