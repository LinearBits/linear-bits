import { useMemo, useSyncExternalStore } from 'react';
import {
  getDojoProgressStore,
  dojoScopedStarTotal,
  dojoStarTotal,
  type DojoProgress,
  type DojoProgressStore,
} from '@/store/dojo/dojoProgress';
import { useVimProgress } from '@/store/vim/vimProgress';
import { VIM_LEVELS, starsForMoves } from '@/content/dojo/vimLevels';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { getDojoGameDefinition } from '@/content/dojo/dojoRegistry';

export interface DojoGameStats {
  completed: number;
  total: number;
  stars: number;
  maxStars: number;
  mastered: boolean;
}

export interface DojoHubStats {
  byGame: Record<string, DojoGameStats>;
}

let gameStores: { id: string; store: DojoProgressStore }[] | null = null;
/** Bumped by any game store write; the snapshot is rebuilt only when it moves. */
let storesVersion = 0;
const hubListeners = new Set<() => void>();

function onGameStoreChange(): void {
  storesVersion += 1;
  for (const listener of hubListeners) listener();
}

/**
 * The Vim Dojo keeps its own store; every other game uses getDojoProgressStore.
 * Created on first use rather than at import: the route opens on the problem
 * tab, and each store reads storage and adds a permanent listener. The stores
 * live for the session, so one permanent subscription each is enough to turn
 * any write into a single version bump and a single fan-out to the hub.
 */
function getGameStores(): { id: string; store: DojoProgressStore }[] {
  if (!gameStores) {
    gameStores = DOJO_GAMES.filter((g) => g.id !== 'vim').map((g) => ({
      id: g.id,
      store: getDojoProgressStore(g.id),
    }));
    for (const { store } of gameStores) store.subscribe(onGameStoreChange);
  }
  return gameStores;
}

let snapshotCache: { version: number; value: Record<string, DojoProgress> } | null = null;

// useSyncExternalStore needs a stable snapshot identity; it calls this on every
// render, so it must not touch the ~60 stores unless one of them has written.
function getGameProgressSnapshot(): Record<string, DojoProgress> {
  const stores = getGameStores();
  if (snapshotCache?.version === storesVersion) return snapshotCache.value;
  const value: Record<string, DojoProgress> = {};
  for (const { id, store } of stores) value[id] = store.read();
  snapshotCache = { version: storesVersion, value };
  return value;
}

function subscribeToGameStores(onChange: () => void): () => void {
  getGameStores();
  hubListeners.add(onChange);
  return () => {
    hubListeners.delete(onChange);
  };
}

/** Per-game progress for every dojo in the registry. */
export function useDojoHubStats(): DojoHubStats {
  const gameProgress = useSyncExternalStore(
    subscribeToGameStores,
    getGameProgressSnapshot,
    getGameProgressSnapshot,
  );
  const vimProgress = useVimProgress();

  return useMemo(() => {
    const byGame: Record<string, DojoGameStats> = {};
    for (const game of DOJO_GAMES) {
      let completed = 0;
      let stars = 0;
      if (game.id === 'vim') {
        for (const level of VIM_LEVELS) {
          const p = vimProgress.levels[level.id];
          if (!p?.completed) continue;
          completed += 1;
          // Same rule as the Vim arena's footer. A level restored from the account
          // has stored stars but no move count, and read as zero stars here.
          stars += Math.max(
            p.stars,
            p.bestMoves != null ? starsForMoves(p.bestMoves, level.parMoves) : 0,
          );
        }
      } else {
        const progress = gameProgress[game.id];
        if (progress) {
          // Scoped to THIS game's canonical level ids. Counting every key in the
          // persisted map included levels from earlier level sets, so `completed`
          // could exceed `total` and the card claimed "Mastered" for a game the
          // learner had not finished.
          const levelIds = getDojoGameDefinition(game.id)?.levelIds;
          completed = levelIds
            ? levelIds.filter((levelId) => progress.levels[levelId]?.completed).length
            : Object.values(progress.levels).filter((l) => l.completed).length;
          // Same scoping for stars — stale keys otherwise push the card past maxStars.
          stars = levelIds ? dojoScopedStarTotal(levelIds, progress) : dojoStarTotal(progress);
        }
      }
      byGame[game.id] = {
        completed,
        total: game.levelCount,
        stars,
        maxStars: game.levelCount * 3,
        mastered: game.levelCount > 0 && completed >= game.levelCount,
      };
    }
    return { byGame };
  }, [gameProgress, vimProgress]);
}
