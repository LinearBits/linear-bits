/**
 * Shared countdown ring. Every client derives the remaining seconds from the
 * host-published `timerEndsAt`, already moved onto this device's clock, and
 * drains the ring against the duration the host started it with. The host
 * auto-reveals when it hits zero.
 */
import { useEffect, useState } from 'react';
import { TimerIcon } from 'lucide-react';
import { CountdownRing, usePrefersReducedMotion } from '../chrome';

const DEFAULT_WINDOW = 60;

export function PokerTimer({
  endsAt,
  durationMs,
  label,
}: {
  endsAt: number;
  /** Null for a timer published by an older host: the ring then uses a one-minute window. */
  durationMs?: number | null;
  label: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // Hidden tabs throttle timers; that's fine — the host owns the reveal.
    const id = window.setInterval(() => setNow(Date.now()), reduced ? 1000 : 250);
    return () => window.clearInterval(id);
  }, [reduced]);

  const remainingMs = Math.max(0, endsAt - now);
  const remaining = Math.ceil(remainingMs / 1000);
  // `max(remaining, 60)` as the total re-based the ring on every tick, so a
  // two-minute timer sat full for its first minute and a 30s one started half empty.
  const totalMs =
    durationMs && durationMs > 0 ? durationMs : Math.max(remaining, DEFAULT_WINDOW) * 1000;
  const progress = Math.min(1, remainingMs / totalMs);
  const tone = remaining <= 5 ? 'bad' : remaining <= 15 ? 'accent' : 'good';

  if (remaining <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300/45 bg-red-50/85 px-3 py-1 text-xs font-black text-red-700 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200">
        <TimerIcon className="h-3.5 w-3.5" />
        {label}
      </span>
    );
  }

  return <CountdownRing progress={progress} size={40} tone={tone} label={String(remaining)} />;
}
