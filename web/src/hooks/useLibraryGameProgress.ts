import { useMemo, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Item } from '@/content/types';
import { useDojoProgressSync } from '@/hooks/useDojoProgressSync';
import {
  getDojoProgressEpoch,
  listPersistedDojoGameIds,
  subscribeDojoProgressEpoch,
} from '@/store/dojo/dojoProgress';
import {
  libraryGameFor,
  libraryGameProgress,
  readLibraryGameProgress,
  type LibraryGameProgress,
} from '@/store/study/libraryGames';

export type LibraryGameProgressFor = (item: Item) => LibraryGameProgress | null;

const NO_PROGRESS = { levels: {} };

/**
 * Game progress for every library row, kept live off the dojo store's single
 * "progress moved" counter. Only games this device has progress for are read
 * from a store; every other row is a known zero, so the table never opens a
 * store (and its storage listener) per game in the catalog.
 */
export function useLibraryGameProgress(): LibraryGameProgressFor {
  const runtime = useAppRuntime();
  // Synced progress lands in the stores (and bumps the epoch) without a game opening first.
  useDojoProgressSync();
  const epoch = useSyncExternalStore(
    subscribeDojoProgressEpoch,
    getDojoProgressEpoch,
    getDojoProgressEpoch,
  );

  return useMemo(() => {
    // A fresh resolver per epoch: its cache is only valid until the next write.
    void epoch;
    const played = new Set(listPersistedDojoGameIds(runtime));
    const cache = new Map<string, LibraryGameProgress | null>();
    return (item: Item) => {
      let progress = cache.get(item.id);
      if (progress === undefined) {
        const game = libraryGameFor(item);
        progress = !game
          ? null
          : played.has(game.gameId)
            ? readLibraryGameProgress(game)
            : libraryGameProgress(game, NO_PROGRESS);
        cache.set(item.id, progress);
      }
      return progress;
    };
  }, [epoch, runtime]);
}
