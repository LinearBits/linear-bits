import { describe, expect, it } from 'vitest';
import {
  buildRoomUrl,
  entrySection,
  GAMES_PATHS,
  planningPokerHref,
  roomCodeFrom,
  sectionPath,
  toolPath,
} from './gamesRoute';

describe('games routes', () => {
  it('reads a room code from a URL segment or query value', () => {
    expect(roomCodeFrom('abcd')).toBe('ABCD');
    expect(roomCodeFrom(' ab-cd9 ')).toBe('ABCD9');
    expect(roomCodeFrom('wx%yz')).toBe('WXYZ');
  });

  it('refuses short codes, empty values, and an unfilled route pattern', () => {
    expect(roomCodeFrom(undefined)).toBeUndefined();
    expect(roomCodeFrom('')).toBeUndefined();
    expect(roomCodeFrom('AB')).toBeUndefined();
    expect(roomCodeFrom(':roomId')).toBeUndefined();
    // 0, 1, I and O are outside the room alphabet.
    expect(roomCodeFrom('a1f0o')).toBeUndefined();
  });

  it('maps sections, tools, and entries to arcade pages', () => {
    expect(sectionPath('games')).toBe('/games');
    expect(sectionPath('tools')).toBe('/games/tools');
    expect(toolPath('shared-timer')).toBe('/games/timer');
    expect(GAMES_PATHS.room('ABCD')).toBe('/games/room/ABCD');
    expect(GAMES_PATHS.play('tic-tac-toe')).toBe('/games/play/tic-tac-toe');
    expect(entrySection({ screen: 'tool', tool: 'shared-timer' })).toBe('tools');
    expect(entrySection({ screen: 'tools' })).toBe('tools');
    expect(entrySection({ screen: 'room', room: 'ABCD' })).toBe('games');
    expect(entrySection({ screen: 'play', gameId: 'four' })).toBe('games');
  });

  it('sends Planning Poker to the interview board', () => {
    expect(planningPokerHref()).toBe('/interview?tool=poker');
  });

  it('builds invite links under the application basename', () => {
    expect(buildRoomUrl('https://linearbits.com', '/', 'abcd')).toBe(
      'https://linearbits.com/games/room/ABCD',
    );
    expect(buildRoomUrl('https://linearbits.com', '/learn/', 'WXYZ')).toBe(
      'https://linearbits.com/learn/games/room/WXYZ',
    );
  });
});
