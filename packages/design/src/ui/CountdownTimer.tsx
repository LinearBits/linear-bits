/**
 * CountdownTimer — counts down to a target time, ticking once a second.
 * `getCountdownParts` is the pure calculation; the component renders
 * labelled segments (or a `compact` "2d 03:04:05" string), fires
 * `onComplete` once when it reaches zero, and exposes a `role="timer"`
 * summary via `aria-label`. `timer` has an implicit `aria-live="off"`, and
 * the summary drops seconds until the final minute, so screen readers are
 * not spammed every second.
 *
 * Adapted from Supabase apps/studio/components/ui/CountdownTimer/CountdownTimerSpan.tsx and
 * packages/ui-patterns/src/CountdownWidget (Apache-2.0).
 */
import { forwardRef, useEffect, useRef, useState, type HTMLAttributes } from 'react';
import { cn } from './cn';

export interface CountdownParts {
  readonly days: number;
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
  /** Remaining milliseconds, never negative. */
  readonly totalMs: number;
  readonly done: boolean;
}

/** Splits the time left until `targetMs` (as seen at `nowMs`) into whole units. */
export function getCountdownParts(targetMs: number, nowMs: number): CountdownParts {
  const raw = targetMs - nowMs;
  const totalMs = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  // Round up so "0.4s left" still reads 00:00:01 until it is really over.
  const totalSeconds = Math.ceil(totalMs / 1000);
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalMs,
    done: totalSeconds === 0,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2d 03:04:05", or "03:04:05" when under a day. */
export function formatCountdownCompact(parts: CountdownParts): string {
  const clock = `${pad(parts.hours)}:${pad(parts.minutes)}:${pad(parts.seconds)}`;
  return parts.days > 0 ? `${parts.days}d ${clock}` : clock;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Human summary for assistive tech; seconds only in the final minute. */
export function describeCountdown(parts: CountdownParts): string {
  if (parts.done) return 'Time is up';
  const units: string[] = [];
  if (parts.days) units.push(plural(parts.days, 'day'));
  if (parts.hours) units.push(plural(parts.hours, 'hour'));
  if (parts.minutes) units.push(plural(parts.minutes, 'minute'));
  if (units.length === 0) units.push(plural(parts.seconds, 'second'));
  return units.join(', ');
}

export interface CountdownTimerLabels {
  readonly days?: string | undefined;
  readonly hours?: string | undefined;
  readonly minutes?: string | undefined;
  readonly seconds?: string | undefined;
}

export interface CountdownTimerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The moment to count down to. */
  readonly target: Date | number;
  /** Single-line "2d 03:04:05" output instead of labelled segments. */
  readonly compact?: boolean | undefined;
  /** Fired once when the countdown reaches zero (again only if `target` changes). */
  readonly onComplete?: (() => void) | undefined;
  /** Prefix of the accessible summary. Defaults to "Time remaining". */
  readonly label?: string | undefined;
  /** Segment captions. */
  readonly labels?: CountdownTimerLabels | undefined;
  /** Show the days segment even when it is zero. */
  readonly showZeroDays?: boolean | undefined;
  /** Clock source, for tests and server-synced time. Defaults to `Date.now`. */
  readonly now?: (() => number) | undefined;
}

export const CountdownTimer = forwardRef<HTMLDivElement, CountdownTimerProps>(
  function CountdownTimer(
    {
      target,
      compact = false,
      onComplete,
      label = 'Time remaining',
      labels,
      showZeroDays = false,
      now = Date.now,
      className,
      ...rest
    },
    ref,
  ) {
    const targetMs = target instanceof Date ? target.getTime() : target;
    const nowRef = useRef(now);
    nowRef.current = now;
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;
    const [nowMs, setNowMs] = useState(() => now());
    const parts = getCountdownParts(targetMs, nowMs);
    const firedFor = useRef<number | null>(null);

    useEffect(() => {
      setNowMs(nowRef.current());
      if (getCountdownParts(targetMs, nowRef.current()).done) return undefined;
      const id = setInterval(() => {
        const current = nowRef.current();
        setNowMs(current);
        if (getCountdownParts(targetMs, current).done) clearInterval(id);
      }, 1000);
      return () => clearInterval(id);
    }, [targetMs]);

    useEffect(() => {
      if (!parts.done || firedFor.current === targetMs) return;
      firedFor.current = targetMs;
      onCompleteRef.current?.();
    }, [parts.done, targetMs]);

    const segments: ReadonlyArray<readonly [string, number, string]> = [
      ...(parts.days > 0 || showZeroDays
        ? ([['days', parts.days, labels?.days ?? 'Days']] as const)
        : []),
      ['hours', parts.hours, labels?.hours ?? 'Hours'],
      ['minutes', parts.minutes, labels?.minutes ?? 'Minutes'],
      ['seconds', parts.seconds, labels?.seconds ?? 'Seconds'],
    ];

    return (
      <div
        ref={ref}
        role="timer"
        aria-label={`${label}: ${describeCountdown(parts)}`}
        {...rest}
        data-done={parts.done || undefined}
        className={cn(
          'countdown-timer tabular-nums text-ink',
          compact ? 'inline-block font-mono text-sm' : 'inline-flex items-start gap-2',
          className,
        )}
      >
        {compact ? (
          <span aria-hidden="true" suppressHydrationWarning>
            {formatCountdownCompact(parts)}
          </span>
        ) : (
          segments.map(([key, value, caption]) => (
            <span
              key={key}
              data-segment={key}
              aria-hidden="true"
              className="flex min-w-[3ch] flex-col items-center"
            >
              <span className="text-lg font-semibold leading-tight" suppressHydrationWarning>
                {key === 'days' ? value : pad(value)}
              </span>
              <span className="text-[11px] uppercase tracking-wide text-ink3">{caption}</span>
            </span>
          ))
        )}
      </div>
    );
  },
);
CountdownTimer.displayName = 'CountdownTimer';
