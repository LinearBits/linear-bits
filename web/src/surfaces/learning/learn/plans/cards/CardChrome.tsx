/** Shared chrome for the plan-art cards: time chip, progress ring, difficulty dots. */
import { ClockIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { DIFFICULTY_TINT } from '@/content/difficultyTint';
import type { Difficulty } from '@/content/types';

/** "45 min" under an hour, "1h 20m" above. */
export function formatMinutes(minutes: number): string {
  const mins = Math.max(0, Math.round(minutes));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Frosted pill showing an estimated duration, for overlaying on art. */
export function TimeChip({ minutes, className }: { minutes: number; className?: string }) {
  return (
    <span
      className={cn(
        'plan-art-card__chip inline-flex items-center gap-1 rounded-full px-2 py-0.5',
        'font-mono text-[length:var(--fs-2xs)] font-medium tabular-nums text-ink2',
        className,
      )}
    >
      <ClockIcon className="h-3 w-3" />
      {formatMinutes(minutes)}
    </span>
  );
}

/** Compact completion ring with the completed count centered inside. */
export function ProgressRing({
  value,
  max,
  size = 34,
}: {
  value: number;
  max: number;
  size?: number;
}) {
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const complete = max > 0 && value >= max;
  return (
    <span
      role="img"
      aria-label={`${value} of ${max} complete`}
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth="3"
          style={{ stroke: 'var(--surface-2)' }}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{
            stroke: complete ? 'var(--good)' : 'var(--accent)',
            transition: 'stroke-dashoffset 300ms ease',
          }}
        />
      </svg>
      <span className="absolute font-mono text-[length:var(--fs-2xs)] font-semibold tabular-nums text-ink2">
        {value}
      </span>
    </span>
  );
}

export interface DifficultyCounts {
  Easy: number;
  Medium: number;
  Hard: number;
}

const DIFFICULTY_ORDER: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

/** Compact difficulty readout — tinted dot plus letter and count, not color-only. */
export function DifficultyDots({
  counts,
  className,
}: {
  counts: DifficultyCounts;
  className?: string;
}) {
  const total = counts.Easy + counts.Medium + counts.Hard;
  if (total === 0) return null;
  return (
    <span
      className={cn('inline-flex items-center gap-2', className)}
      aria-label={`${counts.Easy} easy, ${counts.Medium} medium, ${counts.Hard} hard`}
    >
      {DIFFICULTY_ORDER.map((k) =>
        counts[k] > 0 ? (
          <span
            key={k}
            className="inline-flex items-center gap-1 font-mono text-[length:var(--fs-2xs)] tabular-nums text-ink3"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: DIFFICULTY_TINT[k] }}
              aria-hidden
            />
            {k.charAt(0)}
            {counts[k]}
          </span>
        ) : null,
      )}
    </span>
  );
}
