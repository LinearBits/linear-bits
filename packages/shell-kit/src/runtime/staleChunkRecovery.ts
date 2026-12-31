import { safeSession, safeSessionStorage } from '@linearbits/shared/safeStorage';

const STALE_RELOAD_KEY = 'linearbits:stale-chunk-reload';

export function isStaleChunkError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Loading chunk \d+ failed/i.test(msg) ||
    /Unable to preload CSS/i.test(msg)
  );
}

export function isStaleChunkReloadPending(): boolean {
  try {
    return Boolean(safeSessionStorage()?.getItem(STALE_RELOAD_KEY));
  } catch {
    return false;
  }
}

export function reloadOnceForStaleChunk(buildKey = 'default'): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (safeSession.getItem(STALE_RELOAD_KEY) === buildKey) return false;
    safeSession.setItem(STALE_RELOAD_KEY, buildKey);
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function clearStaleChunkReloadFlag(): void {
  try {
    safeSessionStorage()?.removeItem(STALE_RELOAD_KEY);
  } catch {
    // Ignore restricted sessionStorage.
  }
}
