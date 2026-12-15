import { describe, expect, it } from 'vitest';
import { ARRAY_MEMORY_PROBLEMS } from '@/content/memorizeArrayData';
import type { SrsCard } from '@/store/persistence/srs';
import {
  canvasLauncherLabel,
  codeGapFor,
  dueLabel,
  isStepOrderCorrect,
  landmarkReviewState,
  reviewSummaryFor,
  shiftedSteps,
  swapStep,
  teachBackPromptsFor,
  toggledSet,
} from './memorizeArrayCanvasModel';

const NOW = 1_700_000_000_000;
const card = (due: number) => ({ due }) as SrsCard;
const problem = ARRAY_MEMORY_PROBLEMS[0]!;

describe('memorizeArrayCanvasModel', () => {
  it('labels due times relative to now', () => {
    expect(dueLabel('x', {}, NOW)).toBe('Unseen');
    expect(dueLabel('x', { x: card(NOW) }, NOW)).toBe('Due now');
    expect(dueLabel('x', { x: card(NOW + 10 * 60_000) }, NOW)).toBe('Due in 1h');
    expect(dueLabel('x', { x: card(NOW + 5 * 3_600_000) }, NOW)).toBe('Due in 5h');
    expect(dueLabel('x', { x: card(NOW + 72 * 3_600_000) }, NOW)).toBe('Due in 3d');
  });

  it('labels atlas launchers', () => {
    expect(canvasLauncherLabel('teach-back')).toBe('Teach-back');
    expect(canvasLauncherLabel('forge')).toBe('Story Forge');
    expect(canvasLauncherLabel('flashcards')).toBe('Flashcards');
  });

  it('toggles set membership without mutating the input', () => {
    const start = new Set(['a']);
    expect([...toggledSet(start, 'b')]).toEqual(['a', 'b']);
    expect([...toggledSet(start, 'a')]).toEqual([]);
    expect([...start]).toEqual(['a']);
  });

  it('rotates steps so the rebuild never starts solved', () => {
    expect(shiftedSteps({ ...problem, steps: ['a', 'b', 'c'] })).toEqual(['b', 'c', 'a']);
    expect(shiftedSteps({ ...problem, steps: ['only'] })).toEqual(['only']);
  });

  it('swaps neighbouring steps and ignores out-of-range moves', () => {
    const order = ['a', 'b', 'c'];
    expect(swapStep(order, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(swapStep(order, 2, -1)).toEqual(['a', 'c', 'b']);
    expect(swapStep(order, 0, -1)).toBe(order);
    expect(swapStep(order, 2, 1)).toBe(order);
    expect(isStepOrderCorrect(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(isStepOrderCorrect(['b', 'a'], ['a', 'b'])).toBe(false);
    expect(isStepOrderCorrect(['a'], ['a', 'b'])).toBe(false);
  });

  it('blanks the first substantive code line', () => {
    const gap = codeGapFor(
      ['package main', 'import "fmt"', '', 'func solve(nums []int) int {', '  return 0', '}'].join(
        '\n',
      ),
    );
    expect(gap.gapIndex).toBe(3);
    expect(gap.gapLine).toBe('func solve(nums []int) int {');
    expect(gap.previewStart).toBe(1);
    expect(gap.previewLines).toHaveLength(5);
    expect(codeGapFor(undefined)).toEqual({
      gapIndex: 0,
      gapLine: '',
      previewStart: 0,
      previewLines: [],
    });
  });

  it('builds four teach-back prompts from the problem', () => {
    const prompts = teachBackPromptsFor(problem);
    expect(prompts.map(({ id }) => id)).toEqual(['recognize', 'plan', 'prove', 'analyze']);
    expect(prompts[1]!.checklist).toEqual([...problem.steps]);
  });

  it('classifies landmark chips with the same weak threshold the summary counts use', () => {
    expect(landmarkReviewState(undefined, 0, NOW)).toBe('unseen');
    expect(landmarkReviewState(card(NOW), 0.9, NOW)).toBe('due');
    expect(landmarkReviewState(card(NOW + 1), 0.9, NOW)).toBe('scheduled');
    // 0.546 rounds to 55% but is below the 0.55 weak threshold.
    expect(landmarkReviewState(card(NOW + 1), 0.546, NOW)).toBe('weak');

    const { totals } = reviewSummaryFor(
      { [problem.id]: card(NOW + 1) },
      (id) => (id === problem.id ? 0.546 : 0),
      () => 'New',
      NOW,
    );
    expect(totals.weak).toBe(1);
    expect(totals.unseen).toBe(ARRAY_MEMORY_PROBLEMS.length - 1);
    expect(totals.due).toBe(0);
  });
});
