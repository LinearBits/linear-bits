import type { PlatformResult } from '@/platform/api/platformClient';

/** Deduplicate concurrent `/api/auth/me` revalidations for the same identity version. */
export function createMeRevalidator<T>(fetchMe: () => Promise<PlatformResult<T>>) {
  let inFlight: { version: number; promise: Promise<PlatformResult<T>> } | null = null;
  return (version: number): Promise<PlatformResult<T>> => {
    if (inFlight && inFlight.version === version) return inFlight.promise;
    const promise = fetchMe().finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
    });
    inFlight = { version, promise };
    return promise;
  };
}

/** Coalesce concurrent stash-and-clear teardown calls for the same identity version. */
export function createSessionClearCoalescer() {
  let active: { version: number; promise: Promise<void> } | null = null;
  return {
    isClearing(version: number): boolean {
      return active?.version === version;
    },
    run(version: number, task: () => Promise<void>): Promise<void> {
      if (active?.version === version) return active.promise;
      const promise = task().finally(() => {
        if (active?.promise === promise) active = null;
      });
      active = { version, promise };
      return promise;
    },
  };
}
