import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { setLivePatterns } from './patternsLive';
import { ALL_PATTERN_CARDS, getPatternCard, patternsForTags } from './patterns';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';

function catalogProblemTags(): string[] {
  const tags = new Set<string>();
  for (const item of authoringCatalog.items) {
    if (item.kind !== 'problem') continue;
    for (const tag of item.tags) tags.add(tag);
  }
  return [...tags].sort();
}

describe('patternsForTags', () => {
  // The regression this guards: card ids and the catalog tag vocabulary were
  // authored independently, so two thirds of the library silently resolved to no
  // card at all — an empty Pattern panel, no cheat sheet and a one-line hint ladder.
  it('resolves every catalog problem tag to at least one pattern card', () => {
    const tags = catalogProblemTags();
    expect(tags.length).toBeGreaterThan(30);

    const unmatched = tags.filter((tag) => patternsForTags([tag]).length === 0);

    expect(unmatched).toEqual([]);
  });

  it('folds synonym tags onto the card that carries the content', () => {
    expect(patternsForTags(['dynamic-programming']).map((c) => c.id)).toEqual(['dp']);
    expect(patternsForTags(['breadth-first-search']).map((c) => c.id)).toEqual(['bfs']);
    expect(patternsForTags(['hash-table']).map((c) => c.id)).toEqual(['hash-map']);
    expect(patternsForTags(['priority-queue']).map((c) => c.id)).toEqual(['heap']);
  });

  it('deduplicates a tag and its alias so the same card is not listed twice', () => {
    expect(patternsForTags(['dp', 'dynamic-programming', 'DP ']).map((c) => c.id)).toEqual(['dp']);
  });

  it('keeps unknown tags out of the result instead of throwing', () => {
    expect(patternsForTags(['not-a-real-tag'])).toEqual([]);
  });

  it('ignores tags that collide with Object prototype members', () => {
    expect(patternsForTags(['constructor', 'toString'])).toEqual([]);
  });

  // Callers that render a single card (header chip, complexity answer, the design
  // board's playbook) all read index 0, and a topic card there is the weaker lead.
  it('leads with the technique card, not the topic card, whatever the tag order', () => {
    expect(patternsForTags(['array', 'two-pointers']).map((c) => c.id)).toEqual([
      'two-pointers',
      'array',
    ]);
    expect(patternsForTags(['string', 'sliding-window']).map((c) => c.id)).toEqual([
      'sliding-window',
      'string',
    ]);
  });

  it('keeps deleted authored cards absent from a live corpus', () => {
    const runtime = createTestRuntime();
    const bfs = ALL_PATTERN_CARDS.find((c) => c.id === 'bfs')!;
    setLivePatterns([{ ...bfs, idea: 'live idea' }], runtime);

    expect(patternsForTags(['bfs'], runtime)[0]?.idea).toBe('live idea');
    expect(patternsForTags(['string'], runtime)).toEqual([]);
    expect(getPatternCard('string', runtime)).toBeUndefined();
    setLivePatterns([], runtime);
    expect(patternsForTags(['bfs'], runtime)).toEqual([]);
  });
});

describe('getPatternCard', () => {
  it('resolves aliases for the per-problem pattern field too', () => {
    expect(getPatternCard('dynamic-programming')?.id).toBe('dp');
    expect(getPatternCard('matrix')?.id).toBe('grid');
    expect(getPatternCard(undefined)).toBeUndefined();
  });

  it('prefers a live card over the static one', () => {
    const runtime = createTestRuntime();
    const dp = ALL_PATTERN_CARDS.find((c) => c.id === 'dp')!;
    setLivePatterns([{ ...dp, title: 'Live DP' }], runtime);

    expect(getPatternCard('dynamic-programming', runtime)?.title).toBe('Live DP');
  });
});

describe('pattern card shape', () => {
  it('gives every card the fields the panels render', () => {
    for (const card of ALL_PATTERN_CARDS) {
      expect(card.id, card.id).toMatch(/^[a-z0-9-]+$/);
      for (const field of [
        'title',
        'idea',
        'whenToUse',
        'complexity',
        'realWorld',
        'interviewTip',
      ] as const) {
        expect(card[field]?.trim().length, `${card.id}.${field}`).toBeGreaterThan(0);
      }
    }
  });
});
