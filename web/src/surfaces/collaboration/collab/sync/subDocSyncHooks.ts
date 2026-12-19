import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import type { Role } from '@/surfaces/collaboration/realtime';

/**
 * Coalesce writes into one per window: the first call arms a timer, later calls
 * replace the pending value, and the timer (or `flush`) delivers the newest one.
 */
export function useTrailingWrite<T>(windowMs: number, deliver: (value: T) => void) {
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliverRef = useRef(deliver);
  deliverRef.current = deliver;

  const flush = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    pending.current = null;
    if (next) deliverRef.current(next.value);
  }, []);

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value };
      if (timer.current == null) timer.current = setTimeout(flush, windowMs);
    },
    [flush, windowMs],
  );

  const cancel = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
  }, []);

  // Deliver pending writes on layout cleanup before ancestor sockets close.
  useLayoutEffect(() => flush, [flush]);

  return useMemo(() => ({ schedule, flush, cancel, pending }), [schedule, flush, cancel]);
}

/**
 * The seat's role for its own edit rights, with the host remembered across a
 * relay blip. The latch belongs to one shared document (`scope`).
 */
export function useLatchedHostRole(role: Role | null, scope: unknown): Role | null {
  const latch = useRef<{ scope: unknown; host: boolean }>({ scope, host: false });
  if (latch.current.scope !== scope) latch.current = { scope, host: false };
  if (role === 'host') latch.current.host = true;
  return role ?? (latch.current.host ? 'host' : null);
}
