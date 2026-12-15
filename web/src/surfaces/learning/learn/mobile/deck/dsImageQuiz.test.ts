import { describe, expect, it } from 'vitest';

import {
  DS_IMAGE_QUIZ_PROMPT,
  buildDataStructureImageQuiz,
  dataStructureImageQuizItem,
  dataStructureImageQuizItemId,
  isDataStructureImageQuizItemId,
} from './dsImageQuiz';

describe('buildDataStructureImageQuiz', () => {
  it('builds one card per quiz still with four choices and a correct label', () => {
    const bank = buildDataStructureImageQuiz('strings', 'Strings');
    // Canonical room + 3 gallery metaphors.
    expect(bank).toHaveLength(4);
    expect(bank.every((q) => q.prompt === DS_IMAGE_QUIZ_PROMPT)).toBe(true);
    expect(bank.every((q) => q.choices.length === 4)).toBe(true);
    expect(bank[0]?.imageUrl).toMatch(/\/data-structures-cabin\/string(?:\.[^/]+)?\.webp$/);
    expect(bank.slice(1).every((q) => q.imageUrl.includes('/gallery/'))).toBe(true);
    for (const question of bank) {
      const correct = question.choices.filter((c) => c.correct);
      expect(correct).toHaveLength(1);
      expect(correct[0]?.label).toBe('String');
      expect(new Set(question.choices.map((c) => c.label)).size).toBe(4);
      expect(question.explain.toLowerCase()).toContain('string');
    }
  });

  it('uses an indefinite article that matches the scene label', () => {
    const arrays = buildDataStructureImageQuiz('arrays', 'Arrays');
    expect(arrays[0]?.explain).toMatch(/for an array\.$/);
    const strings = buildDataStructureImageQuiz('strings', 'Strings');
    expect(strings[0]?.explain).toMatch(/for a string\.$/);
  });

  it('uses scene grain for stacks-queues and hash-maps', () => {
    const stacks = buildDataStructureImageQuiz('stacks-queues', 'Stacks & Queues');
    // 2 canonical + 3 gallery + stack/queue alts.
    expect(stacks).toHaveLength(7);
    const labels = new Set(
      stacks.flatMap((q) => q.choices.filter((c) => c.correct).map((c) => c.label)),
    );
    expect(labels.has('Stack')).toBe(true);
    expect(labels.has('Queue')).toBe(true);

    const maps = buildDataStructureImageQuiz('hash-maps', 'Hash Maps');
    expect(maps.some((q) => q.choices.some((c) => c.correct && c.label === 'Hash table'))).toBe(
      true,
    );
    expect(maps.some((q) => q.choices.some((c) => c.correct && c.label === 'Set'))).toBe(true);
    expect(maps.some((q) => q.imageUrl.includes('/alternatives/hash-map-alt-01'))).toBe(true);
  });

  it('covers courses that only have canonical (and optional alt) stills', () => {
    expect(buildDataStructureImageQuiz('tries', 'Tries')).toHaveLength(2);
    expect(buildDataStructureImageQuiz('database', 'Database')).toHaveLength(1);
    expect(buildDataStructureImageQuiz('design', 'Design')).toHaveLength(2);
    expect(buildDataStructureImageQuiz('golang-tiny', 'Go')).toEqual([]);
  });

  it('keeps synthetic item ids stable and recognizable', () => {
    expect(dataStructureImageQuizItemId('strings')).toBe('ds-image-quiz:strings');
    expect(isDataStructureImageQuizItemId('ds-image-quiz:strings')).toBe(true);
    expect(isDataStructureImageQuizItemId('two-sum')).toBe(false);
    const item = dataStructureImageQuizItem('strings', 'Strings', 'browse-strings');
    expect(item.id).toBe('ds-image-quiz:strings');
    expect(item.title).toBe('Strings memory scenes');
    expect(item.kind).toBe('quiz');
  });
});
