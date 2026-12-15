/**
 * Re-reads a store when a server-reported refill time passes.
 *
 * The run allowance (`resets_at`) and the token wallet (`period_end`) refill on
 * the server at a known instant, but a ready snapshot is never re-read on its
 * own, so an open tab kept showing the spent figure until a reload. `schedule`
 * is called after every snapshot change with the instant to watch (or null).
 * A refill time that is already past is refetched once, never in a loop.
 */
const REFILL_SLACK_MS = 2_000;
const MAX_TIMER_MS = 2_147_483_647;

/** A failed refresh may retain a balance only while its server period is still current. */
export function refillTimeIsFuture(refillAt: string | null | undefined, now = Date.now()): boolean {
  if (!refillAt) return true;
  const at = Date.parse(refillAt);
  return Number.isFinite(at) && at > now;
}

export interface RefillTimer {
  schedule(refillAt: string | null | undefined): void;
  reset(): void;
}

export function createRefillTimer(refresh: () => unknown): RefillTimer {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let refilledFor: string | null = null;

  function clear(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function schedule(refillAt: string | null | undefined): void {
    clear();
    if (!refillAt || refillAt === refilledFor) return;
    const at = Date.parse(refillAt);
    if (!Number.isFinite(at)) return;
    const delay = Math.min(Math.max(at - Date.now() + REFILL_SLACK_MS, 0), MAX_TIMER_MS);
    timer = setTimeout(() => {
      timer = null;
      if (Date.now() < at) {
        schedule(refillAt);
        return;
      }
      refilledFor = refillAt;
      void refresh();
    }, delay);
  }

  return {
    schedule,
    reset() {
      clear();
      refilledFor = null;
    },
  };
}
