/**
 * Board games — the cozy canvas games (formerly the standalone Game Night
 * page) plugged into the unified hub as regular GameDefs. They render their
 * own locked-viewport xyflow board and sync moves over the room relay via
 * useGameNightChannel, so they work solo (pass the phone) or with a friend.
 */
import type { GameDef } from '../../types';
import { ConnectFourGame } from '../../puzzle';
import { JigsawGame } from '../../puzzle';
import { MemoryGame } from '../../puzzle';
import { SlidingGame } from '../../puzzle';
import { guardGame } from '../shared/GameBoundary';

const jigsaw: GameDef = {
  id: 'jigsaw',
  title: 'Cat Jigsaw',
  tagline: 'Snap the picture back together — solo or live with a friend.',
  minutes: '~6 min',
  pace: 'simultaneous',
  glyph:
    '<path d="M14 10h9v3.5a3.5 3.5 0 1 0 7 0V10h8v9h-3.5a3.5 3.5 0 1 0 0 7H38v12h-9v-3.5a3.5 3.5 0 1 0-7 0V38h-8v-9h3.5a3.5 3.5 0 1 0 0-7H14z"/>',
  minPlayers: 1,
  maxPlayers: 2,
  accent: '#0ea5e9',
  category: 'board',
  Component: guardGame(JigsawGame),
};

const memory: GameDef = {
  id: 'memory',
  title: 'Memory Match',
  tagline: 'Flip, remember, match — pass the phone or play over a room.',
  minutes: '~4 min',
  pace: 'turns',
  glyph:
    '<rect x="8" y="11" width="17" height="24" rx="3"/><rect x="23" y="13" width="17" height="24" rx="3"/><circle cx="16.5" cy="23" r="3.5"/><path d="M29 22c0-1.7 1.4-3 3.1-3 1.7 0 3 1.3 3 3s-1.7 2.2-3.1 3.2v1.6"/>',
  minPlayers: 1,
  maxPlayers: 2,
  accent: '#a855f7',
  category: 'board',
  Component: guardGame(MemoryGame),
};

const slide: GameDef = {
  id: 'slide',
  title: 'Photo Slide',
  tagline: 'Slide the tiles into place and restore the photo together.',
  minutes: '~5 min',
  pace: 'simultaneous',
  glyph:
    '<rect x="9" y="9" width="30" height="30" rx="4"/><path d="M19 9v30M29 9v30M9 19h30M9 29h30"/><path d="M31.5 34h5m0 0-2-2m2 2-2 2"/>',
  minPlayers: 1,
  maxPlayers: 2,
  accent: '#f59e0b',
  category: 'board',
  Component: guardGame(SlidingGame),
};

const four: GameDef = {
  id: 'four',
  title: 'Connect Four',
  tagline: 'Drop discs, block your rival — at home or across the world.',
  minutes: '~4 min',
  pace: 'turns',
  glyph:
    '<rect x="8" y="14" width="32" height="26" rx="4"/><circle cx="16" cy="22" r="3"/><circle cx="24" cy="22" r="3"/><circle cx="32" cy="22" r="3"/><circle cx="16" cy="32" r="3"/><circle cx="24" cy="32" r="3"/><circle cx="32" cy="32" r="3"/><path d="M24 4v6"/>',
  minPlayers: 1,
  maxPlayers: 2,
  accent: '#ef4444',
  category: 'board',
  Component: guardGame(ConnectFourGame),
};

export const BOARD_GAMES: GameDef[] = [jigsaw, memory, slide, four];
