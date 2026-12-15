/**
 * Per-device hub preferences — starred games and the mobile map/deck view —
 * persisted in localStorage. Pure read/write helpers are exported for tests;
 * hooks wrap them with React state.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  accountLocalKey,
  createModuleStateStore,
  readAccountLocalItem,
} from '@/lib/persistence/moduleState';
import { subscribeAccountSession } from '@/lib/session/accountSession';

const ERP_GAMES_CLOUD_EXTENSION = 'erp-games';
const FAVORITES_KEY = 'lb.erp.games.favorites.v1';
const VIEW_KEY = 'lb.erp.games.hubview.v1';
const stateStore = createModuleStateStore(ERP_GAMES_CLOUD_EXTENSION, {
  localPrefix: 'lb.erp.games.',
});

export type HubViewMode = 'map' | 'deck' | 'grid';

const VIEW_MODES: readonly HubViewMode[] = ['map', 'deck', 'grid'];

export function readFavorites(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
  accountId?: string | null,
): string[] {
  try {
    const raw = readAccountLocalItem(storage, FAVORITES_KEY, accountId);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteIn(list: string[], gameId: string): string[] {
  return list.includes(gameId) ? list.filter((id) => id !== gameId) : [...list, gameId];
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function writeFavorites(list: string[]): void {
  try {
    safeStorage()?.setItem(accountLocalKey(FAVORITES_KEY), JSON.stringify(list));
  } catch {
    // best-effort persistence
  }
  stateStore.scheduleWrite('favorites.v1', list);
}

/** Starred games, pinned first across the map list, sidebar, and deck. */
export function useFavorites(): {
  favorites: ReadonlySet<string>;
  toggleFavorite: (gameId: string) => void;
} {
  const [list, setList] = useState<string[]>(() => readFavorites());
  useEffect(() => subscribeAccountSession(() => setList(readFavorites())), []);
  useEffect(() => {
    return stateStore.hydrate<unknown>('favorites.v1', (remote, accountId) => {
      if (!Array.isArray(remote)) return;
      const remoteIds = remote.filter((v): v is string => typeof v === 'string');
      if (remoteIds.length === 0) return;
      const local = readFavorites(safeStorage(), accountId);
      const merged = [...new Set([...local, ...remoteIds])];
      if (merged.length === local.length) return;
      try {
        safeStorage()?.setItem(accountLocalKey(FAVORITES_KEY, accountId), JSON.stringify(merged));
      } catch {
        // ignore
      }
      setList(merged);
    });
  }, []);
  const toggleFavorite = useCallback((gameId: string) => {
    setList((cur) => {
      const next = toggleFavoriteIn(cur, gameId);
      writeFavorites(next);
      return next;
    });
  }, []);
  const favorites = useMemo<ReadonlySet<string>>(() => new Set(list), [list]);
  return { favorites, toggleFavorite };
}

function readHubViewMode(fallback: HubViewMode): HubViewMode {
  try {
    const raw = readAccountLocalItem(safeStorage(), VIEW_KEY);
    return VIEW_MODES.includes(raw as HubViewMode) ? (raw as HubViewMode) : fallback;
  } catch {
    return fallback;
  }
}

/** Mobile browse mode: swipe deck (default on phones) or the shared map. */
export function useHubViewMode(fallback: HubViewMode): [HubViewMode, (mode: HubViewMode) => void] {
  const [mode, setMode] = useState<HubViewMode>(() => readHubViewMode(fallback));
  useEffect(() => subscribeAccountSession(() => setMode(readHubViewMode(fallback))), [fallback]);
  useEffect(() => {
    return stateStore.hydrate<unknown>('hubview.v1', (remote, accountId) => {
      if (typeof remote === 'string' && VIEW_MODES.includes(remote as HubViewMode)) {
        const key = accountLocalKey(VIEW_KEY, accountId);
        if (!safeStorage()?.getItem(key)) {
          try {
            safeStorage()?.setItem(key, remote);
          } catch {
            // ignore
          }
          setMode(remote as HubViewMode);
        }
      }
    });
  }, []);
  const set = useCallback((next: HubViewMode) => {
    setMode(next);
    try {
      safeStorage()?.setItem(accountLocalKey(VIEW_KEY), next);
    } catch {
      // best-effort persistence
    }
    stateStore.scheduleWrite('hubview.v1', next);
  }, []);
  return [mode, set];
}
