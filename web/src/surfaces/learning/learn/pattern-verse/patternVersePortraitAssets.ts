export const PATTERN_VERSE_CHARACTER_IDS = [
  'buffer',
  'bitty',
  'dex',
  'leo',
  'gigabyte',
  'bruno',
  'ness',
  'link',
  'h',
  'quest',
  'tya',
] as const;

export type PatternVerseCharacterId = (typeof PATTERN_VERSE_CHARACTER_IDS)[number];

export function patternVersePortraitThumb(
  id: PatternVerseCharacterId,
  width: 128 | 512 = 128,
): string {
  return `${import.meta.env.BASE_URL}assets/city-cast/${id}-${width}.webp`;
}
