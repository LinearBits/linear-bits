import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { normalizeMemoryAlphabetDocument } from './memoryAlphabetDocument';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  ROOM_CUE_IDS,
  ROOM_LOCI,
  ROOM_PRESET_TIMES,
  normalizeMemoryAlphabetRoom,
  normalizeMemoryAlphabetRoomItem,
  validRoomCueLocus,
  type MemoryAlphabetRoomItem,
} from './memoryAlphabetRoom';

const item: MemoryAlphabetRoomItem = {
  id: 'room-ring',
  locus: 'entry',
  cueId: 'inside',
  pegId: 'n0',
  optionId: 'n0-ring',
  memory: 'Remember my keys',
  timeCue: 'dawn',
  time: '06:00',
};

describe('memory alphabet room model', () => {
  it('normalizes all six slots into a stable route and freezes an independent snapshot', () => {
    const source = {
      version: 1,
      title: '  My kitchen  ',
      items: ROOM_LOCI.map((locus, index) => ({ ...item, locus, id: `item-${index}` })).reverse(),
    };
    const room = normalizeMemoryAlphabetRoom(source)!;
    expect(room.title).toBe('My kitchen');
    expect(room.items.map((candidate) => candidate.locus)).toEqual(ROOM_LOCI);
    expect(room.items).toHaveLength(6);
    source.items[0]!.memory = 'Changed later';
    expect(room.items.every((candidate) => candidate.memory === item.memory)).toBe(true);
    expect(Object.isFrozen(room)).toBe(true);
    expect(Object.isFrozen(room.items)).toBe(true);
    expect(Object.isFrozen(room.items[0])).toBe(true);
    expect(normalizeMemoryAlphabetRoom(EMPTY_MEMORY_ALPHABET_ROOM)).toEqual(
      EMPTY_MEMORY_ALPHABET_ROOM,
    );
  });

  it('keeps preset clock times honest and accepts the complete custom clock range', () => {
    for (const [timeCue, time] of Object.entries(ROOM_PRESET_TIMES)) {
      expect(normalizeMemoryAlphabetRoomItem({ ...item, timeCue, time })?.time).toBe(time);
      expect(normalizeMemoryAlphabetRoomItem({ ...item, timeCue, time: '13:45' })).toBeNull();
    }
    for (const time of ['00:00', '09:05', '12:30', '23:59'])
      expect(normalizeMemoryAlphabetRoomItem({ ...item, timeCue: 'custom', time })?.time).toBe(
        time,
      );
    for (const time of ['24:00', '23:60', '9:05', '09:5', '٠٩:٠٥', '12:00:00', ' 12:00', '', 1200])
      expect(normalizeMemoryAlphabetRoomItem({ ...item, timeCue: 'custom', time })).toBeNull();
  });

  it('rejects position cues that contradict the room route', () => {
    const special: Record<string, readonly string[]> = {
      near: ['entry', 'floor'],
      far: ['back-wall'],
      entry: ['entry'],
      corner: ['left-wall', 'right-wall'],
    };
    for (const cueId of ROOM_CUE_IDS) {
      for (const locus of ROOM_LOCI) {
        const expected = special[cueId]?.includes(locus) ?? true;
        expect(validRoomCueLocus(cueId, locus)).toBe(expected);
        expect(Boolean(normalizeMemoryAlphabetRoomItem({ ...item, cueId, locus }))).toBe(expected);
      }
    }
    expect(validRoomCueLocus('outside', 'entry')).toBe(false);
    expect(validRoomCueLocus('inside', 'ceiling')).toBe(false);
  });

  it('preserves Unicode memories and owning personal picture snapshots', () => {
    const optionId = encodeMemoryAlphabetPersonal('a', { name: 'جدتي', emoji: '🏡', why: '' })!;
    const personal = { ...item, pegId: 'a', optionId, memory: '  مفاتيحي مع جدتي  ' };
    expect(normalizeMemoryAlphabetRoomItem(personal)).toEqual({
      ...personal,
      memory: 'مفاتيحي مع جدتي',
    });
    expect(normalizeMemoryAlphabetRoomItem({ ...personal, pegId: 'b' })).toBeNull();
    expect(normalizeMemoryAlphabetRoomItem({ ...item, optionId: 'a-anchor' })).toBeNull();
    expect(normalizeMemoryAlphabetRoomItem({ ...item, optionId: 'custom:v1:broken' })).toBeNull();
  });

  it('rejects duplicate IDs or loci and oversized, incomplete, or foreign room schemas', () => {
    const room = { ...EMPTY_MEMORY_ALPHABET_ROOM, items: [item] };
    for (const value of [
      null,
      [],
      { ...room, version: 2 },
      { ...room, extra: true },
      { ...room, title: '' },
      { ...room, title: 'x'.repeat(61) },
      { ...room, items: {} },
      { ...room, items: [item, item] },
      { ...room, items: [item, { ...item, id: 'another' }] },
      { ...room, items: [item, { ...item, locus: 'center' }] },
      {
        ...room,
        items: Array.from({ length: 7 }, (_, index) => ({ ...item, id: `item-${index}` })),
      },
    ])
      expect(normalizeMemoryAlphabetRoom(value)).toBeNull();
    for (const patch of [
      { id: '' },
      { id: '__proto__' },
      { id: 'x'.repeat(81) },
      { locus: 'ceiling' },
      { cueId: 'outside' },
      { pegId: 'n10' },
      { optionId: 123 },
      { timeCue: 'sunset' },
      { memory: '' },
      { memory: 'x'.repeat(121) },
      { memory: 123 },
      { unknown: true },
    ])
      expect(normalizeMemoryAlphabetRoomItem({ ...item, ...patch })).toBeNull();
  });

  it('accepts the exact field limits without truncating a value beyond them', () => {
    const longest = { ...item, id: 'x'.repeat(80), memory: 'x'.repeat(120) };
    const room = { version: 1, title: 'x'.repeat(60), items: [longest] };
    expect(normalizeMemoryAlphabetRoom(room)).toEqual(room);
    expect(normalizeMemoryAlphabetRoom({ ...room, title: `${room.title}x` })).toBeNull();
  });

  it('accepts room-only v2 backups while rejecting room fields nested in legacy v1', () => {
    const legacy = { version: 1, choices: {}, hooks: {} };
    const room = { ...EMPTY_MEMORY_ALPHABET_ROOM, items: [item] };
    const combined = { ...legacy, version: 2, stories: [], room };
    expect(normalizeMemoryAlphabetDocument(legacy, true)).toEqual(legacy);
    expect(normalizeMemoryAlphabetDocument(combined, true)).toEqual(combined);
    expect(normalizeMemoryAlphabetDocument({ ...legacy, room }, true)).toBeNull();
    expect(normalizeMemoryAlphabetDocument({ ...combined, stories: undefined }, true)).toBeNull();
    expect(normalizeMemoryAlphabetDocument({ ...combined, room: null }, true)).toBeNull();
  });
});
