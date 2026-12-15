import { useMemo } from 'react';

export interface DojoLevelSet<L extends { id: string; par: number }> {
  levels: readonly L[];
  levelIds: readonly string[];
  getLevel: (id: string) => L | undefined;
  nextLevelId: (id: string) => string | null;
}

/**
 * Props every dojo game takes so it can run on more than one level list: the
 * catalog game runs on its authored LEVELS under its catalog id, and a
 * per-problem instance runs on levels generated for that one problem under its
 * own `problem-arcade:` id, with its own progress.
 */
export interface DojoGameInstanceProps<L> {
  /** Progress namespace; defaults to the catalog game id. */
  gameId?: string;
  /** Level list to play; defaults to the game's authored levels. */
  levels?: readonly L[];
}

/**
 * Level plumbing derived from whichever list a game instance was handed —
 * identity-stable per list, so the game shell does not resync every render.
 */
export function useDojoLevelSet<L extends { id: string; par: number }>(
  levels: readonly L[],
): DojoLevelSet<L> {
  return useMemo(() => {
    const levelIds = levels.map((level) => level.id);
    return {
      levels,
      levelIds,
      getLevel: (id: string) => levels.find((level) => level.id === id),
      nextLevelId: (id: string) => {
        const index = levelIds.indexOf(id);
        return index < 0 ? null : (levelIds[index + 1] ?? null);
      },
    };
  }, [levels]);
}
