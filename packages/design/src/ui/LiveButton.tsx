import { useEffect, useRef } from 'react';
import { CirclePauseIcon, CirclePlayIcon } from 'lucide-react';
import { cn } from './cn';
import { Btn } from './formControls';

export interface LiveButtonProps {
  /** Whether live polling is currently active. */
  readonly live: boolean;
  /** Called when the user toggles live polling on or off. */
  readonly onToggle: (nextLive: boolean) => void;
  /** Async refresh callback invoked every `intervalMs` while live (and optionally on activation). */
  readonly onRefresh?: (() => Promise<unknown> | void) | undefined;
  /** Invoke `onRefresh` immediately when live turns on. Defaults to true. */
  readonly refreshOnStart?: boolean | undefined;
  /** Polling interval in milliseconds. Defaults to 10s (matching Supabase Studio). */
  readonly intervalMs?: number | undefined;
  /** Visible button label. Defaults to `"Live"`. */
  readonly label?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * LiveButton — polling/streaming toggle button for audit logs, order queues,
 * webhook feeds, and live operational monitors.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/DataTable/LiveButton.tsx`
 * (Apache-2.0).
 */
export function LiveButton({
  live,
  onToggle,
  onRefresh,
  refreshOnStart = true,
  intervalMs = 10_000,
  label = 'Live',
  disabled = false,
  className,
}: LiveButtonProps) {
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!live || disabled || !onRefreshRef.current) return undefined;
    let active = true;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const delay = Math.max(1_000, intervalMs);

    const scheduleNext = () => {
      if (!active) return;
      timerId = setTimeout(() => {
        void tick();
      }, delay);
    };

    const tick = async () => {
      try {
        await onRefreshRef.current?.();
      } catch {
        // Keep polling gracefully across transient failures.
      }
      scheduleNext();
    };

    if (refreshOnStart) void tick();
    else scheduleNext();

    return () => {
      active = false;
      if (timerId !== undefined) clearTimeout(timerId);
    };
  }, [live, disabled, intervalMs, refreshOnStart]);

  return (
    <Btn
      type="button"
      size="xs"
      variant={live ? 'primary' : 'quiet'}
      disabled={disabled}
      aria-pressed={live}
      title={live ? 'Pause live updates' : 'Start live updates'}
      onClick={() => onToggle(!live)}
      className={cn('inline-flex items-center gap-1.5', className)}
    >
      {live ? (
        <CirclePauseIcon aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <CirclePlayIcon aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      <span>{label}</span>
      {live && (
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-current motion-safe:animate-pulse"
        />
      )}
    </Btn>
  );
}
