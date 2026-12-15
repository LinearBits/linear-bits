import { describe, expect, it } from 'vitest';
import { curatedCourses } from './courses';
import { getLesson } from './lessons';
import { NOTEBOOK_SKIN_LESSON_IDS } from '../surfaces/learning/learn/studio/notebook/notebookSkinLessonIds';

const TOPIC_IDS = [
  'patterns-scanning',
  'patterns-search-order',
  'patterns-links-bits',
  'patterns-graph-traversal',
  'patterns-graph-connectivity',
  'patterns-choices',
] as const;

describe('Algorithm Patterns curriculum', () => {
  const course = curatedCourses.find((candidate) => candidate.id === 'algorithm-patterns');
  const items = course?.topics.flatMap((topic) => topic.items) ?? [];
  const lessonItems = items.filter((item) => item.kind === 'reading');

  it('ships the complete lesson path and release checkpoint', () => {
    expect(course).toBeDefined();
    expect(course?.title).toBe('Algorithm Patterns');
    expect(course?.topics.map((topic) => topic.id)).toEqual([
      ...TOPIC_IDS,
      'algorithm-patterns-checkpoint-topic',
    ]);

    expect(lessonItems).toHaveLength(24);
    expect(items.find((item) => item.id === 'algorithm-patterns-checkpoint')).toMatchObject({
      kind: 'quiz',
      passPct: 100,
      prereqs: ['pattern-divide-and-conquer'],
    });
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const topic of course?.topics.slice(0, -1) ?? []) {
      expect(topic.items[0]?.prereqs).toEqual([]);
      expect(
        topic.items.slice(1).every((item, index) => item.prereqs?.[0] === topic.items[index]?.id),
      ).toBe(true);
    }
    expect(lessonItems.every((item) => (item.learningObjectives?.length ?? 0) >= 3)).toBe(true);
    expect(
      (course?.topics.slice(0, -1) ?? []).every((topic) =>
        topic.items.every((item) => item.skillIds?.includes(topic.id) ?? false),
      ),
    ).toBe(true);
    expect(lessonItems.every((item) => item.contentVersion === '1.0.0')).toBe(true);
    expect(items.find((item) => item.id === 'algorithm-patterns-checkpoint')?.contentVersion).toBe(
      '1.2.0',
    );
  });

  it('backs every pattern lesson with a runnable notebook-shaped body', () => {
    for (const item of lessonItems) {
      const lesson = getLesson(item.id);
      expect(lesson, item.id).toBeDefined();
      if (!lesson) continue;
      expect(lesson.summary, item.id).toBeTruthy();
      expect(lesson.estimatedMinutes ?? 0, item.id).toBeGreaterThan(0);
      expect(lesson.tags?.length ?? 0, item.id).toBeGreaterThan(0);

      const blocks = lesson.blocks;
      expect(blocks[0]?.kind, item.id).toBe('prose');
      expect(
        blocks.some((block) => block.kind === 'keyPoints'),
        item.id,
      ).toBe(true);
      expect(
        blocks.some((block) => block.kind === 'callout' && block.tone === 'warn'),
        item.id,
      ).toBe(true);
      expect(
        blocks.filter((block) => block.kind === 'problemRef'),
        item.id,
      ).toHaveLength(1);

      const runnable = blocks.filter((block) => block.kind === 'code' && block.run !== undefined);
      expect(runnable, item.id).toHaveLength(1);
      const lab = runnable[0];
      if (lab?.kind === 'code') {
        expect(lab.lang, item.id).toBe('go');
        expect(lab.id, item.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(lab.run?.expectedStdout, item.id).toBeDefined();
        expect(lab.run?.challenge, item.id).toBeTruthy();
      }

      const shapeTables = blocks.filter(
        (block) =>
          block.kind === 'table' &&
          block.withHeadings === true &&
          block.rows[0]?.[0] === 'Pattern shape',
      );
      expect(shapeTables, item.id).toHaveLength(1);
      const table = shapeTables[0];
      if (table?.kind === 'table') {
        expect(table.rows.length, item.id).toBeGreaterThanOrEqual(4);
        expect(
          table.rows.every((row) => row.every((cell) => cell.trim().length > 0)),
          item.id,
        ).toBe(true);
      }
    }
  });

  it('renders every pattern lesson with the notebook skin', () => {
    for (const item of lessonItems) {
      expect(NOTEBOOK_SKIN_LESSON_IDS.has(item.id), item.id).toBe(true);
    }
  });
});
