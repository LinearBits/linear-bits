import { describe, expect, it } from 'vitest';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import type { SrsCard } from '@/store/persistence/srs';
import { canonicalSrsCards, schedulableSrsCards } from './reviewCatalog';

function item(id: string, pluginId?: string): Item {
  return {
    id,
    kind: 'problem',
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'course',
    topicId: 'topic',
    curriculumRole: 'practice',
    requiredForCompletion: true,
    skillIds: ['skill'],
    learningObjectives: ['Solve independently.'],
    contentVersion: '1',
    ...(pluginId ? { pluginId } : {}),
  };
}

function card(problemId: string, due: number, reps = 1, lastReviewMs?: number): SrsCard {
  const base: SrsCard = { problemId, due, intervalDays: 1, reps };
  if (lastReviewMs == null) return base;
  return {
    ...base,
    fsrs: { last_review: new Date(lastReviewMs), stability: 1 } as NonNullable<SrsCard['fsrs']>,
  };
}

describe('canonicalSrsCards', () => {
  it('keeps orphaned ids and preserves legacy plugin-id reviews under the current item id', () => {
    const current = item('current-item', 'legacy-plugin');
    const catalog = {
      items: [current],
      getItem: (id: string) => (id === current.id ? current : undefined),
    } as Catalog;

    expect(
      canonicalSrsCards(
        {
          stale: card('stale', 10),
          'legacy-plugin': card('legacy-plugin', 20),
        },
        catalog,
      ),
    ).toEqual({
      stale: card('stale', 10),
      'current-item': card('current-item', 20),
    });
  });

  it('merges plugin/item duplicates with mergeSrsCard (higher reps wins)', () => {
    const current = item('current-item', 'legacy-plugin');
    const catalog = {
      items: [current],
      getItem: (id: string) => (id === current.id ? current : undefined),
    } as Catalog;

    const merged = canonicalSrsCards(
      {
        'current-item': card('current-item', 10, 5, 1_000),
        'legacy-plugin': card('legacy-plugin', 99, 1, 5_000),
      },
      catalog,
    );
    expect(merged['current-item']?.reps).toBe(5);
    expect(merged['current-item']?.due).toBe(10);
    expect(merged['current-item']?.problemId).toBe('current-item');
  });

  it('drops memory-house cards from the Learn mirror deck', () => {
    const current = item('two-sum');
    const catalog = {
      items: [current],
      getItem: (id: string) => (id === current.id ? current : undefined),
    } as Catalog;

    expect(
      canonicalSrsCards(
        {
          'two-sum': card('two-sum', 10),
          'memory-house:two-pointers': card('memory-house:two-pointers', 20),
        },
        catalog,
      ),
    ).toEqual({
      'two-sum': card('two-sum', 10),
    });
  });
});

describe('schedulableSrsCards', () => {
  const current = item('current-item', 'legacy-plugin');
  const catalog = {
    items: [current],
    getItem: (id: string) => (id === current.id ? current : undefined),
  } as Catalog;

  it('drops the orphans canonicalization keeps, so nothing due points at a missing item', () => {
    const cards = {
      'current-item': card('current-item', 10),
      'retired-item': card('retired-item', 20),
    };

    // The history is still there — it just cannot be scheduled.
    expect(Object.keys(canonicalSrsCards(cards, catalog)).sort()).toEqual([
      'current-item',
      'retired-item',
    ]);
    expect(schedulableSrsCards(cards, catalog)).toEqual({
      'current-item': card('current-item', 10),
    });
  });

  it('schedules a legacy plugin-id card under the item it became', () => {
    // Canonicalization renames it first, so the catalog check must run after.
    expect(
      Object.keys(schedulableSrsCards({ 'legacy-plugin': card('legacy-plugin', 10) }, catalog)),
    ).toEqual(['current-item']);
  });
});
