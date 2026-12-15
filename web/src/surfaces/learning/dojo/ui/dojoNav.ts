import { useMemo } from 'react';
import type { DojoProgress } from '@/store/dojo/dojoProgress';
import type { DojoStars } from './shared';

/**
 * A single entry in the unified frame's level list, normalized across every
 * dojo so one sidebar can render them all. Games build this from their own
 * engine level list + progress store; Vim builds it with chapter grouping.
 */
export interface DojoNavLevel {
  id: string;
  title: string;
  /** 0-based position; the sidebar shows `index + 1`. */
  index: number;
  unlocked: boolean;
  completed: boolean;
  stars: 0 | DojoStars;
  /** Optional chapter grouping label (Vim uses this; other games leave it undefined). */
  chapter?: string;
}

function clampStars(value: number | undefined): 0 | DojoStars {
  return Math.max(0, Math.min(3, Math.trunc(value ?? 0))) as 0 | DojoStars;
}

/**
 * Build the frame's level list for a standard dojo game from its engine level
 * list, ordered level ids, and persisted progress. Unlock/complete/star state
 * mirror what the old per-game LevelStrip computed; the store's map is already
 * normalized, so unlock reads straight off the predecessor's entry.
 */
function buildDojoNavLevels(
  levels: readonly { id: string; title: string }[],
  levelIds: readonly string[],
  progress: DojoProgress,
): DojoNavLevel[] {
  return levels.map((level, index) => {
    const saved = progress.levels[level.id];
    const prevId = index > 0 ? levelIds[index - 1] : undefined;
    return {
      id: level.id,
      title: level.title,
      index,
      unlocked:
        index < levelIds.length &&
        (index === 0 || (prevId !== undefined && progress.levels[prevId]?.completed === true)),
      completed: saved?.completed === true,
      stars: clampStars(saved?.stars),
    };
  });
}

/** The frame's level list, rebuilt only when the level set or progress changes. */
export function useDojoNavLevels(
  levels: readonly { id: string; title: string }[],
  levelIds: readonly string[],
  progress: DojoProgress,
): DojoNavLevel[] {
  return useMemo(
    () => buildDojoNavLevels(levels, levelIds, progress),
    [levels, levelIds, progress],
  );
}
