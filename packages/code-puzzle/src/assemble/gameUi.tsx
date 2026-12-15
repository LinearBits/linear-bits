import { useMemo, type ReactNode } from 'react';
import { cn } from '@linearbits/design/ui/cn';

/* --------------------------------- HUD ------------------------------------ */
/* Family frame band 1: LEFT progress · CENTER chase stat · RIGHT lives/best. */

export function GameHud({
  left,
  center,
  right,
}: {
  left: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="game-hud flex min-h-[44px] shrink-0 items-center gap-2 px-1">
      <div className="game-hud__left flex min-w-0 flex-1 items-center gap-1.5">{left}</div>
      {center && (
        <div className="game-hud__center flex shrink-0 items-center gap-1.5">{center}</div>
      )}
      <div className="game-hud__right flex min-w-0 flex-1 items-center justify-end gap-1.5 text-ink2">
        {right}
      </div>
    </div>
  );
}

export function HudChip({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'accent' | 'good' | 'bad';
}) {
  return (
    <span
      className={cn(
        'hud-chip inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
        tone === 'muted' && 'hud-chip--muted bg-panel2 text-ink2',
        tone === 'accent' && 'hud-chip--accent bg-accentbg text-accent',
        tone === 'good' && 'hud-chip--good bg-goodbg text-good',
        tone === 'bad' && 'hud-chip--bad bg-badbg text-bad',
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------- confetti --------------------------------- */

export function ConfettiBurst({ count = 14 }: { count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${8 + (i * 84) / count + (i % 3) * 3}%`,
        delay: `${(i % 5) * 40}ms`,
        hue: ['var(--good)', 'var(--accent)', 'var(--edge-active)'][i % 3],
        dur: `${700 + (i % 4) * 160}ms`,
      })),
    [count],
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {bits.map((b, i) => (
        <span
          key={i}
          className="asm-confetti"
          style={{
            left: b.left,
            background: b.hue,
            animationDelay: b.delay,
            animationDuration: b.dur,
          }}
        />
      ))}
    </div>
  );
}
