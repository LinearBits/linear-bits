import { describe, expect, it } from 'vitest';
import type { PackLessonBlock } from '@linearbits/sdk/plugin';
import { packCourses, packLessonById } from '@/plugins/authoringCatalog.testSupport';

const TOPIC_IDS = [
  'go-values-types',
  'go-arrays-slices',
  'go-maps-sets',
  'go-control-flow',
  'go-functions-recursion',
  'go-structs-pointers',
  'go-stacks-queues',
  'go-sorting-searching',
  'go-heaps-union-find',
  'go-graphs-traversal',
  'go-dp-backtracking',
  'go-bits-math-strings',
  'go-concurrency-testing',
] as const;

describe('Micro Coding curriculum', () => {
  const course = packCourses.find((candidate) => candidate.id === 'golang-tiny');

  it('ships the complete lesson path and release checkpoint', () => {
    expect(course).toBeDefined();
    expect(course?.title).toBe('Go (Micro)');
    expect(course?.topics.map((topic) => topic.id)).toEqual([
      ...TOPIC_IDS,
      'golang-tiny-checkpoint-topic',
    ]);

    const items = course?.topics.flatMap((topic) => topic.items) ?? [];
    const lessonItems = items.filter((item) => item.kind === 'reading');
    const checkpoint = items.find((item) => item.id === 'go-micro-checkpoint');
    expect(lessonItems).toHaveLength(48);
    expect(checkpoint).toMatchObject({ kind: 'quiz' });
    expect(checkpoint?.prereqs).toEqual(['go-tiny-table-driven-tests']);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const topic of course?.topics.slice(0, -1) ?? []) {
      const topicLessons = topic.items.filter((item) => item.kind === 'reading');
      expect(topicLessons[0]?.prereqs).toEqual([]);
      expect(
        topicLessons.slice(1).every((item, index) => item.prereqs?.[0] === topicLessons[index]?.id),
      ).toBe(true);
    }
    expect(lessonItems.every((item) => (item.learningObjectives?.length ?? 0) >= 3)).toBe(true);
    expect(lessonItems.every((item) => Boolean(item.contentVersion))).toBe(true);
  });

  it('gives every lesson a substantive runnable Go lab', () => {
    const lessonIds =
      course?.topics.flatMap((topic) =>
        topic.items.filter((item) => item.kind === 'reading').map((item) => item.id),
      ) ?? [];
    const lessons = lessonIds.map((id) => packLessonById.get(id));
    const missing = lessonIds.filter((_, index) => !lessons[index]);
    const incomplete = lessons.flatMap((lesson) => {
      if (!lesson) return [];
      const runnableBlocks = lesson.blocks.filter(
        (block): block is Extract<PackLessonBlock, { kind: 'code' }> =>
          block.kind === 'code' && block.run !== undefined,
      );
      const isIncomplete =
        !lesson.summary?.trim() ||
        !lesson.estimatedMinutes ||
        !lesson.blocks.some((block) => block.kind === 'keyPoints') ||
        runnableBlocks.length === 0 ||
        runnableBlocks.some(
          (block) =>
            !block.id ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(block.id) ||
            block.lang !== 'go' ||
            block.run?.expectedStdout === undefined ||
            (lesson.id !== 'go-tiny-program-shape-output' && !block.run.challenge?.trim()),
        );
      return isIncomplete ? [lesson.id] : [];
    });

    expect(missing).toEqual([]);
    expect(incomplete).toEqual([]);
  });

  it('gives every lesson a complete visual-model source table', () => {
    const lessonIds =
      course?.topics.flatMap((topic) =>
        topic.items.filter((item) => item.kind === 'reading').map((item) => item.id),
      ) ?? [];
    const missingVisualModels = lessonIds.filter((id) => {
      const syntaxTables = (packLessonById.get(id)?.blocks ?? []).filter(
        (block): block is Extract<PackLessonBlock, { kind: 'table' }> =>
          block.kind === 'table' &&
          block.withHeadings === true &&
          block.rows[0]?.[0] === 'Go shape',
      );
      const syntaxTable = syntaxTables[0];
      return (
        syntaxTables.length !== 1 ||
        !syntaxTable ||
        syntaxTable.rows.length < 4 ||
        syntaxTable.rows.slice(1).some((row) => !row[0]?.trim() || !row[1]?.trim())
      );
    });

    expect(missingVisualModels).toEqual([]);
  });

  it('teaches corpus-critical Go forms explicitly', () => {
    const lessonText = (id: string) =>
      (packLessonById.get(id)?.blocks ?? [])
        .map((block) => ('code' in block ? block.code : 'text' in block ? block.text : ''))
        .join('\n');
    const runnableCode = (id: string) =>
      (packLessonById.get(id)?.blocks ?? []).find(
        (block): block is Extract<PackLessonBlock, { kind: 'code' }> =>
          block.kind === 'code' && block.run !== undefined,
      )?.code ?? '';

    expect(lessonText('go-tiny-program-shape-output')).toContain('package main');
    expect(lessonText('go-tiny-signatures-multi-return-slices')).toContain('values ...int');
    expect(lessonText('go-tiny-io-errors-tests')).toContain('defer');
    expect(lessonText('go-tiny-variables-zero-values')).toContain('map[[2]int]int');
    expect(lessonText('go-tiny-conditional-queue')).toContain('queue = queue[1:]');
    expect(lessonText('go-tiny-bare-binary-tree')).toContain('Right *TreeNode');
    expect(lessonText('go-tiny-container-heap')).toContain('h[i] < h[j]');
    expect(lessonText('go-tiny-max-heap')).toContain('h[i] > h[j]');
    expect(lessonText('go-tiny-linked-list-surgery')).toContain('fast.Next.Next');
    expect(lessonText('go-tiny-grid-directions-flood-fill')).toContain('directions := [4][2]int');

    const variableNames = runnableCode('go-tiny-variables-zero-values')
      .split('\n')
      .filter((line) => line.includes('//'))
      .map((line) => line.split('//')[0]!.split(':=')[0]!.trim());
    expect(variableNames).toHaveLength(27);
    expect(variableNames).toEqual([...variableNames].sort());
    expect(runnableCode('go-tiny-bare-binary-tree')).not.toMatch(
      /\b(?:inorder|preorder|postorder|bfs|dfs|traverse|traversal)\b/i,
    );
  });
});
