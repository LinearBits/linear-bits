/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import type { LessonBlock, LessonDef } from '@/content/lessons';
import { packLessonById, packLessons } from '@/plugins/authoringCatalog.testSupport';
import {
  partitionLessonBlocks,
  partitionLessonBookBlocks,
  partitionMicroCodingLessonBlocks,
} from './lessonPagePartition';

const MICRO_CODING_LESSONS: LessonDef[] = packLessons
  .filter(
    (lesson) =>
      lesson.id.startsWith('go-tiny-') ||
      lesson.id.startsWith('java-micro-') ||
      lesson.id.startsWith('python-micro-'),
  )
  .map((lesson) => lesson as unknown as LessonDef);

describe('partitionLessonBlocks', () => {
  it('paginates contiguous authored sections without detaching headings', () => {
    const blocks: LessonBlock[] = [
      { kind: 'prose', text: 'Lead.' },
      { kind: 'heading', level: 2, text: 'Syntax' },
      { kind: 'table', rows: [['shape', 'meaning']] },
      { kind: 'heading', level: 2, text: 'Run it' },
      { kind: 'code', lang: 'go', code: 'package main\n\nfunc main() {}' },
      { kind: 'callout', tone: 'note', text: 'Use it here.' },
      { kind: 'heading', level: 2, text: 'Remember' },
      { kind: 'keyPoints', points: ['One focused rule.'] },
    ];

    const { left, right } = partitionLessonBlocks(blocks);
    const combined = [...left, ...right];

    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBeGreaterThan(0);
    expect(combined.map((entry) => entry.index)).toEqual(blocks.map((_, index) => index));
    expect(left.at(-1)?.block.kind).not.toBe('heading');
  });

  it('balances lessons without headings at a safe block boundary', () => {
    const blocks: LessonBlock[] = [
      { kind: 'prose', text: 'Lead.' },
      { kind: 'steps', steps: [{ caption: 'Define the state.' }] },
      { kind: 'code', lang: 'go', code: 'func solve() int { return 1 }' },
      { kind: 'callout', tone: 'note', text: 'Keep the invariant.' },
      { kind: 'keyPoints', points: ['One focused rule.'] },
      { kind: 'problemRef', itemId: 'climbing-stairs' },
    ];

    const { left, right } = partitionLessonBlocks(blocks);

    expect([...left, ...right].map((entry) => entry.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBeGreaterThan(0);
  });

  it('handles empty, single-block, and inseparable heading pairs', () => {
    expect(partitionLessonBlocks([])).toEqual({ left: [], right: [] });
    expect(partitionLessonBlocks([{ kind: 'prose', text: 'Only.' }]).right).toEqual([]);

    const headingPair: LessonBlock[] = [
      { kind: 'heading', level: 2, text: 'Only section' },
      { kind: 'code', lang: 'go', code: 'package main' },
    ];
    const pair = partitionLessonBlocks(headingPair);
    expect(pair.left).toHaveLength(2);
    expect(pair.right).toHaveLength(0);
  });

  it('preserves section ownership and exact reading order across all 146 Micro Coding lessons', () => {
    expect(MICRO_CODING_LESSONS).toHaveLength(146);

    for (const lesson of MICRO_CODING_LESSONS) {
      const { left, right } = partitionMicroCodingLessonBlocks(lesson.blocks);
      const sideByIndex = new Map([
        ...left.map((entry) => [entry.index, 'left'] as const),
        ...right.map((entry) => [entry.index, 'right'] as const),
      ]);

      expect(left.length, lesson.id).toBeGreaterThan(0);
      expect(right.length, lesson.id).toBeGreaterThan(0);
      expect(
        [...left, ...right].map((entry) => entry.index),
        lesson.id,
      ).toEqual(lesson.blocks.map((_, index) => index));
      expect(left.at(-1)?.block.kind, lesson.id).not.toBe('heading');

      for (let index = 0; index < lesson.blocks.length - 1; index++) {
        if (lesson.blocks[index]?.kind !== 'heading') continue;
        expect(sideByIndex.get(index), `${lesson.id} heading ${index}`).toBe(
          sideByIndex.get(index + 1),
        );
      }
    }
  });

  it('keeps the Java arrays and grids runnable lab on the practice leaf', () => {
    const lesson = packLessonById.get('java-micro-arrays-grids') as unknown as
      | LessonDef
      | undefined;
    expect(lesson).toBeDefined();

    const { left, right } = partitionMicroCodingLessonBlocks(lesson!.blocks);

    expect(left.every((entry) => entry.block.kind !== 'code' || !entry.block.run)).toBe(true);
    expect(right[0]?.block).toMatchObject({
      kind: 'heading',
      text: 'Run the smallest complete version',
    });
    expect(right.some((entry) => entry.block.kind === 'code' && entry.block.run)).toBe(true);
    expect(right.some((entry) => entry.block.kind === 'keyPoints')).toBe(true);
  });
});

describe('partitionLessonBookBlocks', () => {
  const kinds = (entries: { block: LessonBlock }[]) =>
    entries.map(({ block }) => (block.kind === 'heading' ? `h:${block.text}` : block.kind));

  it('opens the code page at the practice heading', () => {
    const { left, right } = partitionLessonBookBlocks([
      { kind: 'heading', level: 2, text: 'Idea' },
      { kind: 'prose', text: 'A limit is where f(x) heads.' },
      { kind: 'heading', level: 3, text: 'Holes' },
      { kind: 'prose', text: 'Cancel the factor.' },
      { kind: 'heading', level: 2, text: 'Practice: squeeze' },
      { kind: 'code', lang: 'python', code: 'print(2)', run: { expectedStdout: '2\n' } },
      { kind: 'keyPoints', points: ['Trend, not value.'] },
    ]);
    expect(kinds(left)).toEqual(['h:Idea', 'prose', 'h:Holes', 'prose']);
    expect(kinds(right)).toEqual(['h:Practice: squeeze', 'code', 'keyPoints']);
  });

  it('opens the code page at the heading that owns the first code block', () => {
    const { left, right } = partitionLessonBookBlocks([
      { kind: 'prose', text: 'Text first.' },
      { kind: 'heading', level: 2, text: 'In code' },
      { kind: 'prose', text: 'Here it is.' },
      { kind: 'code', lang: 'go', code: 'x := 1' },
      { kind: 'keyPoints', points: ['Done.'] },
    ]);
    expect(kinds(left)).toEqual(['prose']);
    expect(kinds(right)).toEqual(['h:In code', 'prose', 'code', 'keyPoints']);
  });

  it('balances instead when the code section would take nearly the whole lesson', () => {
    const blocks: LessonBlock[] = [
      { kind: 'prose', text: 'Save the next pointer before you rewire.' },
      { kind: 'heading', level: 2, text: 'Reverse in place' },
      { kind: 'code', lang: 'go', code: 'a\nb\nc', run: { expectedStdout: '' } },
      { kind: 'prose', text: 'x'.repeat(400) },
      { kind: 'heading', level: 2, text: 'Find the middle' },
      { kind: 'code', lang: 'go', code: 'a\nb\nc', run: { expectedStdout: '' } },
      { kind: 'keyPoints', points: ['Done.'] },
    ];
    const { left, right } = partitionLessonBookBlocks(blocks);
    expect(kinds(left)).toEqual(['prose', 'h:Reverse in place', 'code', 'prose']);
    expect(kinds(right)).toEqual(['h:Find the middle', 'code', 'keyPoints']);
  });

  it('balances a lesson with no code', () => {
    const blocks: LessonBlock[] = [
      { kind: 'heading', level: 2, text: 'One' },
      { kind: 'prose', text: 'a'.repeat(400) },
      { kind: 'heading', level: 2, text: 'Two' },
      { kind: 'prose', text: 'b'.repeat(400) },
    ];
    const { left, right } = partitionLessonBookBlocks(blocks);
    expect(kinds(left)).toEqual(['h:One', 'prose']);
    expect(kinds(right)).toEqual(['h:Two', 'prose']);
  });
});
