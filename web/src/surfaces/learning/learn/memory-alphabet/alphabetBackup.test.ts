import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import {
  parseMemoryAlphabetBackup,
  readMemoryAlphabetBackup,
  serializeMemoryAlphabetBackup,
} from './alphabetBackup';
import { ALL_PEGS } from './pegs';
import { STORY_LIMITS } from '@/store/user-prefs/memoryAlphabetStories';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  type MemoryAlphabetRoom,
} from '@/store/user-prefs/memoryAlphabetRoom';

const valid = {
  version: 1,
  choices: { n0: 'n0-ring', a: 'a-anchor' },
  hooks: { a: { text: 'Notebook', scene: 'An anchor writes in my notebook.' } },
};

const story = {
  id: 'moon-story',
  title: 'Moon pancakes',
  digits: '0120',
  themeId: 'moon-diner',
  scene: 'A ring rolls past a candle and the Twin Tyas, then returns to the ring.',
  chunkSize: 2,
  intensity: 'silly',
  favorite: false,
  cast: { n0: 'n0-ring', n1: 'n1-candle', n2: 'n2-tya-twins' },
};

const room: MemoryAlphabetRoom = {
  version: 1,
  title: 'My kitchen',
  items: [
    {
      id: 'room-ring',
      locus: 'back-wall',
      cueId: 'far',
      pegId: 'n0',
      optionId: 'n0-ring',
      memory: 'My keys',
      timeCue: 'night',
      time: '00:00',
    },
  ],
};

/** Valid in every field, and too large for a backup only because of its multilingual text. */
function oversizedMultilingualBackup() {
  const choices = Object.fromEntries(
    ALL_PEGS.map((peg) => [
      peg.id,
      encodeMemoryAlphabetPersonal(peg.id, {
        name: 'ش'.repeat(60),
        emoji: '🌟',
        why: 'ش'.repeat(240),
      })!,
    ]),
  );
  const hooks = Object.fromEntries(
    ALL_PEGS.map((peg) => [peg.id, { text: 'ش'.repeat(120), scene: 'ش'.repeat(400) }]),
  );
  return { version: 1 as const, choices, hooks };
}

describe('memory alphabet backup import', () => {
  it('round trips mixed stories and spatial room snapshots independently of alphabet edits', () => {
    const optionId = encodeMemoryAlphabetPersonal('a', { name: 'جدتي', emoji: '🏡', why: '' })!;
    const personalRoom = { ...room, items: [{ ...room.items[0]!, pegId: 'a', optionId }] };
    const document = { ...valid, version: 2, stories: [story], room: personalRoom };
    expect(parseMemoryAlphabetBackup(JSON.parse(JSON.stringify(document)))).toEqual(document);
    const roomOnly = { version: 2, choices: {}, hooks: {}, stories: [], room };
    expect(parseMemoryAlphabetBackup(roomOnly)).toEqual(roomOnly);
    expect(parseMemoryAlphabetBackup({ ...roomOnly, room: EMPTY_MEMORY_ALPHABET_ROOM })).toEqual({
      ...roomOnly,
      room: EMPTY_MEMORY_ALPHABET_ROOM,
    });
  });

  it('rejects invalid room snapshots without discarding the valid alphabet or stories', () => {
    for (const invalid of [
      null,
      { ...room, unknown: true },
      { ...room, title: 'x'.repeat(61) },
      { ...room, items: [room.items[0], room.items[0]] },
      ...[
        { locus: 'entry' },
        { time: '12:00' },
        { timeCue: 'custom', time: '24:00' },
        { memory: 'x'.repeat(121) },
        { extra: true },
      ].map((patch) => ({ ...room, items: [{ ...room.items[0], ...patch }] })),
    ])
      expect(
        parseMemoryAlphabetBackup({ ...valid, version: 2, stories: [story], room: invalid }),
      ).toBeNull();
  });

  it('keeps legacy backups valid but rejects room fields without the combined v2 boundary', () => {
    expect(parseMemoryAlphabetBackup(valid)).toEqual(valid);
    expect(parseMemoryAlphabetBackup({ ...valid, room })).toBeNull();
    expect(parseMemoryAlphabetBackup({ ...valid, version: 2, room })).toBeNull();
  });

  it('imports private story snapshots independently of the current alphabet', () => {
    const document = { version: 2, choices: {}, hooks: {}, stories: [story] };
    expect(parseMemoryAlphabetBackup(document)).toEqual(document);
    expect(
      parseMemoryAlphabetBackup({ ...document, stories: [{ ...story, digits: '٠1-۲۰' }] }),
    ).toEqual(document);
  });

  it('round trips personal story cast snapshots even when the alphabet changed', () => {
    const personal = encodeMemoryAlphabetPersonal('n0', {
      name: 'My garden',
      emoji: '🌳',
      why: '',
    })!;
    const document = {
      ...valid,
      version: 2,
      stories: [{ ...story, cast: { ...story.cast, n0: personal } }],
    };
    expect(parseMemoryAlphabetBackup(document)).toEqual(document);
  });

  it('rejects invalid, duplicate, unknown, or incomplete story snapshots atomically', () => {
    for (const stories of [
      [story, story],
      [{ ...story, cast: { n0: 'n0-ring' } }],
      [{ ...story, title: 'x'.repeat(61) }],
      [{ ...story, scene: 'x'.repeat(STORY_LIMITS.maxSceneLength + 1) }],
      [{ ...story, extra: true }],
      [{ ...story, digits: '12+3' }],
      [{ ...story, themeId: 'future-theme' }],
      [{ ...story, chunkSize: 5 }],
      Array.from({ length: 13 }, (_, index) => ({ ...story, id: `story-${index}` })),
      {},
    ])
      expect(parseMemoryAlphabetBackup({ ...valid, version: 2, stories })).toBeNull();
  });

  it('imports complete valid stock and personal choices with Unicode memory hooks', () => {
    const personal = encodeMemoryAlphabetPersonal('a', {
      name: 'بيت جدتي',
      emoji: '🏡',
      why: 'أعرفه جيدًا',
    })!;
    const backup = { ...valid, choices: { ...valid.choices, a: personal } };
    expect(parseMemoryAlphabetBackup(backup)).toEqual(backup);
    expect(parseMemoryAlphabetBackup({ version: 1, choices: {}, hooks: {} })).toEqual({
      version: 1,
      choices: {},
      hooks: {},
    });
  });

  it('imports the current pictures and counts the stale or foreign ones it skipped', () => {
    const foreign = encodeMemoryAlphabetPersonal('b', { name: 'Butterfly', emoji: '🦋', why: '' })!;
    for (const stale of [
      { b: 'removed-picture' },
      { b: 'b-anchor-gone', c: 'a-anchor' },
      { unknown: 'a-anchor' },
      { c: foreign },
      { b: 'custom:v1:broken' },
    ]) {
      const read = readMemoryAlphabetBackup({ ...valid, choices: { ...valid.choices, ...stale } });
      expect(read).toEqual({ document: valid, skipped: Object.keys(stale).length });
    }
  });

  it('drops the hook of a skipped picture with it', () => {
    const read = readMemoryAlphabetBackup({
      ...valid,
      choices: { n0: 'n0-ring', a: 'a-removed' },
      hooks: valid.hooks,
    });
    expect(read).toEqual({
      document: { version: 1, choices: { n0: 'n0-ring' }, hooks: {} },
      skipped: 1,
    });
  });

  it('skips a story or room item that names a picture this version no longer has', () => {
    const staleItem = {
      ...room.items[0]!,
      id: 'room-stale',
      locus: 'left-wall',
      optionId: 'n0-gone',
    };
    const read = readMemoryAlphabetBackup({
      ...valid,
      version: 2,
      stories: [story, { ...story, id: 'stale-story', cast: { ...story.cast, n1: 'n1-gone' } }],
      room: { ...room, items: [...room.items, staleItem, { ...staleItem, id: 'x', pegId: 'n10' }] },
    });
    expect(read).toEqual({
      document: { ...valid, version: 2, stories: [story], room },
      skipped: 3,
    });
  });

  it('refuses a backup whose every entry is outdated rather than clearing the alphabet', () => {
    expect(
      readMemoryAlphabetBackup({ version: 1, choices: { a: 'a-gone' }, hooks: {} }),
    ).toBeNull();
  });

  it('rejects any hook that would be discarded or truncated', () => {
    for (const hooks of [
      { b: { text: 'Missing picture', scene: 'No B was picked.' } },
      { a: { text: 123, scene: 'Invalid memory' } },
      { a: { text: 'x'.repeat(121), scene: 'Valid scene' } },
      { a: { text: 'Valid memory', scene: 'x'.repeat(401) } },
      { a: { text: 'Memory', scene: 'Scene', hidden: 'Unexpected' } },
    ])
      expect(parseMemoryAlphabetBackup({ ...valid, hooks })).toBeNull();
  });

  it('rejects unsupported top-level schemas and unexpected properties', () => {
    for (const value of [
      null,
      [],
      { ...valid, version: 2 },
      { ...valid, other: true },
      { choices: valid.choices },
      { ...valid, hooks: [] },
    ])
      expect(parseMemoryAlphabetBackup(value)).toBeNull();
  });

  it('rejects oversized otherwise valid multilingual backups', () => {
    expect(parseMemoryAlphabetBackup(oversizedMultilingualBackup())).toBeNull();
  });

  it('downloads only a backup it would import back', () => {
    const document = parseMemoryAlphabetBackup({ ...valid, version: 2, stories: [story], room })!;
    const json = serializeMemoryAlphabetBackup(document);
    expect(json).not.toBeNull();
    expect(parseMemoryAlphabetBackup(JSON.parse(json!))).toEqual(document);
    expect(serializeMemoryAlphabetBackup(oversizedMultilingualBackup())).toBeNull();
  });
});
