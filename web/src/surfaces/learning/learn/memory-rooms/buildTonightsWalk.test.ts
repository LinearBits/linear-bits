import { describe, expect, it } from 'vitest';
import { buildTonightsWalk, type TonightSource } from './buildTonightsWalk';
import { buildMemoryRoomWalk, type MemoryRoomDoor } from './useMemoryRoomWalk';

function door(itemId: string, ordinal: number): MemoryRoomDoor {
  return {
    itemId,
    pluginId: undefined,
    title: itemId,
    difficulty: 'Easy',
    courseId: 'arrays',
    courseTitle: 'Arrays',
    topicId: 'scanning',
    topicTitle: 'Scanning',
    ordinal,
    roomKey: itemId,
  };
}

/** A ten-door house, `a` through `j`. */
const HOUSE = buildMemoryRoomWalk(
  ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((id, index) => door(id, index + 1)),
);

function plan(
  patch: Partial<Parameters<typeof buildTonightsWalk>[1]> = {},
): readonly { itemId: string; source: TonightSource }[] {
  return buildTonightsWalk(HOUSE, {
    dueIds: new Set(),
    weakness: new Map(),
    visited: new Set(),
    size: 5,
    ...patch,
  });
}

const ids = (rooms: readonly { itemId: string }[]) => rooms.map((room) => room.itemId);

describe('buildTonightsWalk', () => {
  it('takes due rooms first, in house order', () => {
    const rooms = plan({ dueIds: new Set(['g', 'b', 'e']), visited: new Set(['a']) });
    expect(rooms.slice(0, 3)).toEqual([
      { itemId: 'b', source: 'due' },
      { itemId: 'e', source: 'due' },
      { itemId: 'g', source: 'due' },
    ]);
  });

  it('fills the rest with the shakiest rooms before any fresh one', () => {
    const rooms = plan({
      dueIds: new Set(['a']),
      weakness: new Map([
        ['c', 0.2],
        ['d', 0.9],
        ['e', 0.5],
      ]),
      visited: new Set(['a', 'c', 'd', 'e']),
      size: 4,
    });
    // Weakest first, and the whole shaky band lands before any fresh door.
    expect(rooms).toEqual([
      { itemId: 'a', source: 'due' },
      { itemId: 'd', source: 'weak' },
      { itemId: 'e', source: 'weak' },
      { itemId: 'c', source: 'weak' },
    ]);
  });

  it('treats a solidly drilled room as neither shaky nor fresh', () => {
    const rooms = plan({
      weakness: new Map([['c', 0]]),
      visited: new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']),
      size: 5,
    });
    expect(rooms).toEqual([{ itemId: 'j', source: 'fresh' }]);
  });

  it('reads a door that carries a legacy alias by its canonical log id', () => {
    // The drill and recall logs fold `imp-26-subsets` into `subsets`; a door
    // that still carries the alias is that same, shaky room — not a fresh one.
    const walk = buildMemoryRoomWalk([door('a', 1), door('imp-26-subsets', 2), door('c', 3)]);
    const rooms = buildTonightsWalk(walk, {
      dueIds: new Set(),
      weakness: new Map([['subsets', 0.6]]),
      visited: new Set(['a', 'subsets']),
      size: 5,
    });
    expect(rooms).toEqual([
      { itemId: 'imp-26-subsets', source: 'weak' },
      { itemId: 'c', source: 'fresh' },
    ]);
  });

  it('orders fresh rooms by distance along the loop, wrapping at the ends', () => {
    // Standing at door 2: `a` is one step back and `c` one step forward, while
    // `j` wraps round to be two steps back — nearer than `e`, three doors on.
    const rooms = plan({ startAt: 'b', size: 6 });
    expect(ids(rooms)).toEqual(['b', 'a', 'c', 'd', 'j', 'e']);
    expect(rooms.every((room) => room.source === 'fresh')).toBe(true);
  });

  it('falls back to house order when the start door is not on this walk', () => {
    expect(ids(plan({ startAt: 'not-a-door', size: 3 }))).toEqual(['a', 'b', 'c']);
    expect(ids(plan({ size: 3 }))).toEqual(['a', 'b', 'c']);
  });

  it('never returns a door the walk does not carry', () => {
    const rooms = plan({
      dueIds: new Set(['ghost', 'c']),
      weakness: new Map([['phantom', 1]]),
      size: 5,
    });
    expect(ids(rooms)).not.toContain('ghost');
    expect(ids(rooms)).not.toContain('phantom');
    expect(rooms[0]).toEqual({ itemId: 'c', source: 'due' });
  });

  it('lists each room once even when every band claims it', () => {
    const rooms = plan({
      dueIds: new Set(['c']),
      weakness: new Map([['c', 1]]),
      visited: new Set(),
      size: 10,
    });
    expect(ids(rooms).filter((id) => id === 'c')).toHaveLength(1);
    expect(new Set(ids(rooms)).size).toBe(rooms.length);
  });

  it('never exceeds the requested size, and refuses a nonsense one', () => {
    expect(plan({ dueIds: new Set(['a', 'b', 'c', 'd']), size: 2 })).toHaveLength(2);
    expect(plan({ size: 100 })).toHaveLength(10);
    expect(plan({ size: 0 })).toEqual([]);
    expect(plan({ size: -3 })).toEqual([]);
    expect(plan({ size: Number.NaN })).toEqual([]);
    expect(plan({ size: 2.7 })).toHaveLength(2);
  });

  it('plans nothing out of an empty walk', () => {
    const rooms = buildTonightsWalk(buildMemoryRoomWalk([]), {
      dueIds: new Set(['a']),
      weakness: new Map(),
      visited: new Set(),
      size: 5,
    });
    expect(rooms).toEqual([]);
  });
});
