import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { normalizeMemoryAlphabetDocument } from './memoryAlphabetDocument';
import {
  STORY_LIMITS,
  normalizeMemoryAlphabetStory,
  normalizeMemoryAlphabetStories,
  normalizeStoryDigits,
} from './memoryAlphabetStories';

const story = {
  id: 'lunar-breakfast',
  title: 'Moon pancakes',
  digits: '0120',
  themeId: 'moon-diner',
  scene: 'A ring rolls past a candle and the Twin Tyas, then returns to the ring.',
  chunkSize: 2,
  intensity: 'silly',
  cast: { n0: 'n0-ring', n1: 'n1-candle', n2: 'n2-tya-twins' },
  favorite: false,
};

describe('story digit normalization', () => {
  it('keeps leading zeroes and normalizes both Arabic digit alphabets', () => {
    expect(normalizeStoryDigits('00 12-34')).toBe('001234');
    expect(normalizeStoryDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(normalizeStoryDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(normalizeStoryDigits(' ٠1-۲\n3\u00a04 ')).toBe('01234');
  });

  it.each(['', ' - ', '12a3', '1.23', '+123', '12/3', '1_2', '1e2', '１２', '1\u200b2', null, 123])(
    'rejects invalid input without deleting meaningful characters: %j',
    (value) => expect(normalizeStoryDigits(value)).toBeNull(),
  );

  it('enforces the limit on digits rather than formatting characters', () => {
    expect(normalizeStoryDigits('0-'.repeat(STORY_LIMITS.maxDigits))).toBe('0'.repeat(32));
    expect(normalizeStoryDigits('0'.repeat(STORY_LIMITS.maxDigits + 1))).toBeNull();
  });
});

describe('story snapshots', () => {
  it('normalizes and freezes each story and its independent cast snapshot', () => {
    const result = normalizeMemoryAlphabetStory(
      { ...story, title: ' Moon pancakes ', digits: '٠1-۲۰' },
      true,
    )!;
    expect(result).toEqual(story);
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.cast)).toBe(true);
    expect(result.cast).not.toBe(story.cast);
  });

  it.each([
    { id: '' },
    { id: 'unsafe/id' },
    { id: 'x'.repeat(81) },
    { title: '' },
    { scene: '' },
    { themeId: 'unrecognized' },
    { intensity: 'violent' },
    { chunkSize: 0 },
    { chunkSize: 5 },
    { chunkSize: 1.5 },
    { favorite: 'true' },
    { digits: '0123' },
    { cast: [] },
    { cast: { ...story.cast, a: 'a-anchor' } },
    { cast: { ...story.cast, n0: 'n1-candle' } },
    { cast: { ...story.cast, n0: 'bad' } },
    { cast: { ...story.cast, n0: 'custom:v1:broken' } },
    { extra: 'hidden data' },
  ])('rejects malformed story fields atomically: %j', (patch) => {
    expect(normalizeMemoryAlphabetStory({ ...story, ...patch }, true)).toBeNull();
  });

  it('rejects oversized copy in every mode without truncating the story', () => {
    const oversized = {
      ...story,
      title: 't'.repeat(61),
      scene: 's'.repeat(STORY_LIMITS.maxSceneLength + 1),
    };
    expect(normalizeMemoryAlphabetStory(oversized, true)).toBeNull();
    expect(normalizeMemoryAlphabetStory(oversized)).toBeNull();
    expect(normalizeMemoryAlphabetStory(oversized, false)).toBeNull();
  });

  it('preserves long scenes and repeated full cast names without truncation', () => {
    const scene = Array.from(
      { length: 32 },
      (_, index) =>
        `${index + 1}. ${'N'.repeat(60)} carries a giant pancake through the moon diner.`,
    ).join('\n');
    expect(scene.length).toBeGreaterThan(1200);
    expect(scene.length).toBeLessThanOrEqual(STORY_LIMITS.maxSceneLength);
    expect(normalizeMemoryAlphabetStory({ ...story, scene }, true)?.scene).toBe(scene);
  });

  it('accepts own-symbol personal snapshots and rejects a foreign personal picture', () => {
    const own = encodeMemoryAlphabetPersonal('n0', { name: 'Our garden', emoji: '🌳', why: '' })!;
    const foreign = encodeMemoryAlphabetPersonal('a', {
      name: 'Our garden',
      emoji: '🌳',
      why: '',
    })!;
    expect(
      normalizeMemoryAlphabetStory({ ...story, cast: { ...story.cast, n0: own } }, true)?.cast.n0,
    ).toBe(own);
    expect(
      normalizeMemoryAlphabetStory({ ...story, cast: { ...story.cast, n0: foreign } }, true),
    ).toBeNull();
  });

  it('requires a complete cast for every repeated digit without needing current choices', () => {
    expect(
      normalizeMemoryAlphabetStory({ ...story, digits: '0000', cast: { n0: 'n0-ring' } }, true),
    ).toBeTruthy();
    expect(normalizeMemoryAlphabetStory({ ...story, cast: { n0: 'n0-ring' } }, true)).toBeNull();
    const document = { version: 2, choices: {}, hooks: {}, stories: [story] };
    expect(normalizeMemoryAlphabetDocument(document, true)).toEqual(document);
  });

  it('keeps v1 documents without stories backwards-compatible', () => {
    const document = { version: 1, choices: { a: 'a-anchor' }, hooks: {} };
    expect(normalizeMemoryAlphabetDocument(document, true)).toEqual(document);
    expect(normalizeMemoryAlphabetDocument({ ...document, version: 2, stories: [] }, true)).toEqual(
      { ...document, version: 2, stories: [] },
    );
    expect(normalizeMemoryAlphabetDocument({ ...document, stories: [] }, true)).toBeNull();
  });

  it('rejects duplicate IDs, oversized libraries, and malformed entries without silently dropping stories', () => {
    expect(normalizeMemoryAlphabetStories([story, story], true)).toBeNull();
    expect(normalizeMemoryAlphabetStories([story, null], false)).toBeNull();
    const full = Array.from({ length: 12 }, (_, index) => ({ ...story, id: `story-${index}` }));
    expect(normalizeMemoryAlphabetStories(full, true)).toHaveLength(12);
    expect(
      normalizeMemoryAlphabetStories([...full, { ...story, id: 'thirteenth' }], true),
    ).toBeNull();
    expect(
      normalizeMemoryAlphabetDocument({ version: 2, choices: {}, stories: [story, story] }, true),
    ).toBeNull();
    expect(
      normalizeMemoryAlphabetDocument({ version: 2, choices: {}, stories: {} }, true),
    ).toBeNull();
  });
});
