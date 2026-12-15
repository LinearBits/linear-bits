import { describe, expect, it } from 'vitest';
import { pictographForWord, splitBriefPictographs } from './briefPictographs';

describe('briefPictographs', () => {
  it('maps animal and door nouns to real emoji icons', () => {
    expect(pictographForWord('Tortoise')).toMatchObject({
      id: 'tortoise',
      emoji: '🐢',
      twemoji: '1f422',
    });
    expect(pictographForWord('hare')?.emoji).toBe('🐇');
    expect(pictographForWord('doors')?.emoji).toBe('🚪');
    expect(pictographForWord('door')?.id).toBe('door');
    expect(pictographForWord('cycle')).toBeUndefined();
  });

  it('splits prose so pictograph words are isolated', () => {
    const segments = splitBriefPictographs('Race the tortoise and hare through numbered doors.');
    const icons = segments
      .filter((segment) => segment.kind === 'pictograph')
      .map((segment) => (segment.kind === 'pictograph' ? segment.pictograph.id : ''));
    expect(icons).toEqual(['tortoise', 'hare', 'doors']);
    expect(
      segments
        .map((segment) => (segment.kind === 'text' ? segment.text : `[${segment.pictograph.id}]`))
        .join(''),
    ).toBe('Race the [tortoise] and [hare] through numbered [doors].');
  });

  it('safely handles nullish or non-string inputs', () => {
    expect(pictographForWord(undefined as unknown as string)).toBeUndefined();
    expect(pictographForWord(null as unknown as string)).toBeUndefined();
    expect(pictographForWord('')).toBeUndefined();
    expect(splitBriefPictographs(undefined as unknown as string)).toEqual([]);
    expect(splitBriefPictographs(null as unknown as string)).toEqual([]);
  });
});
