import type { GameDef } from '../../types';
import { GAME_ID_TIC_TAC_TOE } from '../../_generated/gameIds';
import { TicTacToe } from './TicTacToe';
import { guardGame } from '../shared/GameBoundary';

const ticTacToe: GameDef = {
  id: GAME_ID_TIC_TAC_TOE,
  title: 'Tic-Tac-Toe',
  tagline: 'Three in a row — X moves first, O answers back.',
  minutes: '~1 min',
  pace: 'turns',
  glyph:
    '<path d="M20 8v32M28 8v32M8 20h32M8 28h32"/><path d="M11 11l6 6M17 11l-6 6"/><circle cx="38" cy="38" r="4"/>',
  category: 'couple',
  accent: '#0ea5e9',
  Component: guardGame(TicTacToe),
};

export default ticTacToe;
