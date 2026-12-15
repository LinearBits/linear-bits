import type { ItemStatus } from './types';

/** Progress fields needed to derive catalog item status (avoids content→store import). */
export type ItemProgressStat = {
  attempts: number;
  mastered: boolean;
};

export function resolveItemStatus(stat: ItemProgressStat): ItemStatus {
  if (stat.mastered) return 'done';
  if (stat.attempts > 0) return 'in-progress';
  return 'todo';
}
