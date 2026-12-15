import { describe, expect, it } from 'vitest';
import { getGame } from '../registry';
import { notLiveSurface } from './NotLiveView';

const base = {
  pendingGame: null,
  prefillRoom: undefined,
  section: 'games' as const,
  toolIntent: null,
  joiningWithCode: false,
};

describe('notLiveSurface', () => {
  it('browses the games catalog by default', () => {
    expect(notLiveSurface(base)).toBe('games-gallery');
  });

  it('keeps the open sheet ahead of the room code it wrote to the URL', () => {
    const game = getGame('tic-tac-toe') ?? null;
    expect(notLiveSurface({ ...base, pendingGame: game, prefillRoom: 'ABCD' })).toBe('open-game');
  });

  it('sends invite links and join-with-code to the lobby', () => {
    expect(notLiveSurface({ ...base, prefillRoom: 'ABCD' })).toBe('lobby');
    expect(notLiveSurface({ ...base, joiningWithCode: true })).toBe('lobby');
  });

  it('shows the tools catalog until a tool is picked', () => {
    expect(notLiveSurface({ ...base, section: 'tools' })).toBe('tools-gallery');
    expect(notLiveSurface({ ...base, section: 'tools', toolIntent: 'shared-timer' })).toBe('lobby');
  });
});
