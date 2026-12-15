import { getDojoGameDefinition } from '@/content/dojo/dojoRegistry';
import { isProblemArcadeGameId } from '@/content/dojo/problem-arcade/problemArcadeId';

/**
 * True when this dojo plays in the arena layout: every catalog game, Vim
 * included, and every problem's own arcade copy of one. Retired Recall and
 * Flow Forge sessions keep the rail frame. The dialog host reads this to size
 * the sheet and fold the reactions before the game's chunk has loaded.
 */
export function isDojoArenaGame(gameId: string | null | undefined): boolean {
  if (!gameId) return false;
  return isProblemArcadeGameId(gameId) || getDojoGameDefinition(gameId) !== undefined;
}
