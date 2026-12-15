import { parseDojoHash, writeDojoHash } from './dojoRoute';

/** Parsed Vim Dojo deep-link target from the URL hash. */
export interface VimHashTarget {
  levelId?: string;
}

const VIM_GAME_ID = 'vim';

/**
 * The Vim Dojo is a full page at `/learn/dojo#g/vim` (optionally
 * `/learn/dojo#g/vim/{levelId}`). These helpers keep the vim-specific
 * target shape while delegating to the dojo route.
 */

/** Parse `/dojo#g/vim` and `/dojo#g/vim/{levelId}`. */
export function parseVimHash(hash: string, pathname?: string): VimHashTarget | null {
  const target = parseDojoHash(hash, pathname);
  if (!target || target.gameId !== VIM_GAME_ID) return null;
  return target.levelId ? { levelId: target.levelId } : {};
}

/** Write the Vim route without a full page reload. */
export function writeVimHash(target?: VimHashTarget | null, opts?: { replace?: boolean }): void {
  writeDojoHash({ gameId: VIM_GAME_ID, levelId: target?.levelId?.trim() || undefined }, opts);
}
