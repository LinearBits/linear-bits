import type { GameDef } from './types';
import rockPaperScissors from './games/rock-paper-scissors';
import numberDuel from './games/number-duel';
import ticTacToe from './games/tic-tac-toe';
import mindMeld from './games/mind-meld';
import reactionDuel from './games/reaction-duel';
import wouldYouRather from './games/would-you-rather';
import { BOARD_GAMES } from './games/board';

/**
 * The ranked arcade games — every id here mirrors the db games catalog
 * (see `_generated/gameIds.ts`), so matches report into stats/leaderboards.
 * Add a game by dropping a folder under `games/<id>/` that default-exports a
 * {@link GameDef} and importing it here.
 */
export const GAMES: GameDef[] = [
  wouldYouRather,
  numberDuel,
  ticTacToe,
  rockPaperScissors,
  mindMeld,
  reactionDuel,
];

/**
 * Everything playable from the canvas hub: ranked arcade games plus the
 * casual board games. Board matches POST via `useBoardLocalMatch` using
 * `board:<id>` (catalog seeded in migration 038/040) and always keep local history.
 */
export const ALL_GAMES: GameDef[] = [...GAMES, ...BOARD_GAMES];

export function getGame(id: string | null | undefined): GameDef | undefined {
  if (!id) return undefined;
  return ALL_GAMES.find((g) => g.id === id);
}
