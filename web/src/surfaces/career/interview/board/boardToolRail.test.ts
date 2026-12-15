import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  canReplaceRailSession,
  followsBoardHost,
  readSharedRail,
  sharedRailMap,
} from './boardToolRail';

describe('shared tool rail, read from the board', () => {
  it('keeps only room codes the realtime server mints and spotlights stamped about now', () => {
    const doc = new Y.Doc();
    const map = sharedRailMap(doc);
    map.set('session', { code: 'ULPTFXD44ZJT', by: 'host-1' });
    map.set('spotlight', { tool: 'polls', by: 'host-1', name: 'H'.repeat(500), at: Date.now() });
    const rail = readSharedRail(doc);
    expect(rail.session).toEqual({ code: 'ULPTFXD44ZJT', by: 'host-1' });
    expect(rail.spotlight?.name).toHaveLength(60);

    // An O, a 1, a space or a very long string: not a code anyone minted.
    for (const code of ['OOPS', 'AB1D', 'AB CD', 'A'.repeat(40)]) {
      map.set('session', { code, by: 'host-1' });
      expect(readSharedRail(doc).session).toBeNull();
    }
    // A clock some minutes fast is fine; hours ahead is no clock.
    map.set('spotlight', { tool: 'polls', by: 'host-1', name: 'H', at: Date.now() + 10 * 60_000 });
    expect(readSharedRail(doc).spotlight).not.toBeNull();
    map.set('spotlight', { tool: 'polls', by: 'host-1', name: 'H', at: Date.now() + 3 * 3600_000 });
    expect(readSharedRail(doc).spotlight).toBeNull();
    map.set('spotlight', { tool: 'polls', by: 'host-1', name: 'H', at: Number.POSITIVE_INFINITY });
    expect(readSharedRail(doc).spotlight).toBeNull();
  });

  it('follows the board host (or this viewer), not any teammate', () => {
    const peers = [
      { id: 'host-1', role: 'host' },
      { id: 'guest-1', role: 'player' },
    ];
    expect(followsBoardHost('host-1', 'guest-2', peers)).toBe(true);
    expect(followsBoardHost('guest-1', 'guest-2', peers)).toBe(false);
    expect(followsBoardHost('guest-2', 'guest-2', peers)).toBe(true);
    expect(followsBoardHost('', 'guest-2', peers)).toBe(false);
    // No host in the roster: whoever is on the board.
    expect(followsBoardHost('guest-1', 'guest-2', [{ id: 'guest-1' }])).toBe(true);
    expect(followsBoardHost('gone', 'guest-2', [{ id: 'guest-1' }])).toBe(false);
    // No roster at all (no live room): nobody to check against.
    expect(followsBoardHost('someone', 'me', [])).toBe(true);
  });

  it('lets the facilitator take back the session slot from a session nobody follows', () => {
    const peers = [
      { id: 'host-1', role: 'host' },
      { id: 'guest-1', role: 'player' },
    ];
    const guests = { code: 'ULPTFXD44ZJT', by: 'guest-1' };
    const host = { selfId: 'host-1', published: null, facilitator: true, peers };
    expect(canReplaceRailSession(guests, host)).toBe(true);
    expect(canReplaceRailSession(guests, { ...host, selfId: 'guest-2', facilitator: false })).toBe(
      false,
    );
    expect(
      canReplaceRailSession({ code: 'ULPTFXD44ZJT', by: 'host-1' }, { ...host, selfId: 'x' }),
    ).toBe(false);
  });
});
