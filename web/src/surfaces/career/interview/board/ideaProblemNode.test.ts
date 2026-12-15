import { describe, expect, it } from 'vitest';
import type { Item } from '@/content/types';
import {
  briefPointHiddenWhenBlind,
  caseValueText,
  isProblemView,
  problemBlurb,
  problemCompanies,
  problemLevel,
  problemSpread,
  problemsOnBoard,
  sharedTagNeighbours,
  solvedLabel,
  timedAttemptMinutes,
} from './ideaProblemNode';

function item(id: string, overrides: Partial<Item> = {}): Item {
  return {
    id,
    kind: 'problem',
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'arrays',
    topicId: 'searching',
    curriculumRole: 'core',
    requiredForCompletion: false,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
    ...overrides,
  } as Item;
}

describe('ideaProblemNode', () => {
  it('normalises difficulty and maps it to a timed-attempt length', () => {
    expect(problemLevel('Easy')).toBe('easy');
    expect(problemLevel(' HARD ')).toBe('hard');
    expect(problemLevel('expert')).toBeNull();
    expect(problemLevel(undefined)).toBeNull();
    expect(timedAttemptMinutes('easy')).toBe(15);
    expect(timedAttemptMinutes('medium')).toBe(25);
    expect(timedAttemptMinutes('hard')).toBe(40);
    expect(timedAttemptMinutes(null)).toBe(25);
  });

  it('says when a card was solved, and never throws on a stamp no date can hold', () => {
    expect(solvedLabel({ status: 'open', meta: {} })).toBeNull();
    expect(solvedLabel({ status: 'done', meta: {} })).toBe('Solved');
    expect(solvedLabel({ status: 'done', meta: { solvedAt: 1e20 } })).toBe('Solved');
    expect(solvedLabel({ status: 'done', meta: { solvedAt: -1e20 } })).toBe('Solved');
    expect(solvedLabel({ status: 'done', meta: { solvedAt: Date.now() - 2 * 86_400_000 } })).toBe(
      'Solved 2d ago',
    );
  });

  it('picks the statement from summary, then gist, then the first objective', () => {
    expect(problemBlurb(undefined)).toBe('');
    expect(problemBlurb({ summary: 'S', gist: 'G', learningObjectives: ['O'] })).toBe('S');
    expect(problemBlurb({ gist: 'G', learningObjectives: ['O'] })).toBe('G');
    expect(problemBlurb({ learningObjectives: ['O'] })).toBe('O');
  });

  it('collects problem ids already on the board', () => {
    const ids = problemsOnBoard([
      { kind: 'problem', referenceId: 'a' },
      { kind: 'room', referenceId: 'b' },
      { kind: 'problem', referenceId: '' },
    ]);
    expect([...ids]).toEqual(['a']);
  });

  it('ranks neighbours by section, shared tags and course, skipping excluded and non-problems', () => {
    const source = item('src', { tags: ['array', 'hash-table'], topicId: 'searching' });
    const items = [
      source,
      item('course-only', { topicId: 'other', tags: [] }),
      item('two-tags', { topicId: 'other', tags: ['Array', 'hash-table'] }),
      item('same-topic', { tags: [] }),
      item('reading', { kind: 'reading', tags: ['array'] }),
      item('excluded', { tags: ['array'] }),
      item('unrelated', { topicId: 'x', courseId: 'y', tags: ['graph'] }),
    ];
    const picks = sharedTagNeighbours(source, items, new Set(['excluded']), 3).map(
      (pick) => pick.id,
    );
    expect(picks).toEqual(['two-tags', 'same-topic', 'course-only']);
    expect(sharedTagNeighbours(source, items, new Set(), 1)).toHaveLength(1);
  });

  it('validates the shared face and keeps approach-revealing points back when blind', () => {
    expect(isProblemView('cases')).toBe(true);
    expect(isProblemView('brief')).toBe(true);
    expect(isProblemView('statement')).toBe(false);
    expect(briefPointHiddenWhenBlind('recipe')).toBe(true);
    expect(briefPointHiddenWhenBlind('equation')).toBe(true);
    expect(briefPointHiddenWhenBlind('pitfall')).toBe(false);
    expect(briefPointHiddenWhenBlind('constraints')).toBe(false);
  });

  it('prints case values: strings as written, structures as JSON, nothing as a dash', () => {
    expect(caseValueText(' nums=[2,7] ')).toBe('nums=[2,7]');
    expect(caseValueText(42)).toBe('42');
    expect(caseValueText(undefined)).toBe('—');
    expect(caseValueText('')).toBe('—');
    expect(caseValueText([0, 1])).toContain('0');
    expect(caseValueText({ nums: [3, 3] })).toContain('"nums"');
  });

  it('lists the companies a problem was reported at, capped', () => {
    const twoSum = problemCompanies({ id: 'two-sum', pluginId: 'prep-arrays-two-sum' }, 2);
    expect(twoSum.shown.length).toBeLessThanOrEqual(2);
    expect(twoSum.more).toBeGreaterThanOrEqual(0);
    expect(problemCompanies(undefined)).toEqual({ shown: [], more: 0 });
  });

  it('finds the page panels already on the board for a problem', () => {
    const notes = [
      { id: 'a', kind: 'animation' as const, referenceId: 'two-sum', meta: {} },
      {
        id: 'c',
        kind: 'code' as const,
        referenceId: '',
        meta: { problem: 'two-sum', reference: true },
      },
      { id: 'd', kind: 'code' as const, referenceId: '', meta: { problem: 'two-sum' } },
      { id: 'r', kind: 'room' as const, referenceId: 'room-two-sum', meta: {} },
      { id: 'g', kind: 'app' as const, referenceId: 'two-sum', meta: { entity: 'dojo' } },
      { id: 'x', kind: 'app' as const, referenceId: 'two-sum', meta: { entity: 'lesson' } },
    ];
    const spread = problemSpread(notes, 'two-sum', 'room-two-sum');
    expect(spread.animation?.id).toBe('a');
    expect(spread.solution?.id).toBe('c');
    expect(spread.room?.id).toBe('r');
    expect(spread.game?.id).toBe('g');
    expect(problemSpread(notes, 'two-sum', null).room).toBeUndefined();
    expect(problemSpread(notes, '', null)).toEqual({});
  });

  it('finds the rest of a study set: code, scratch, similar, doodles and scene', () => {
    const notes = [
      { id: 'ac', kind: 'anim-code' as const, referenceId: 'two-sum', meta: {} },
      {
        id: 's',
        kind: 'code' as const,
        referenceId: 'two-sum',
        meta: { problem: 'two-sum', scratch: true },
      },
      { id: 'sim', kind: 'similar' as const, referenceId: 'two-sum', meta: {} },
      { id: 'dd', kind: 'doodle' as const, referenceId: 'two-sum', meta: {} },
      { id: 'sc', kind: 'scene-link' as const, referenceId: '', meta: { sceneId: 'two-sum' } },
      { id: 'other', kind: 'doodle' as const, referenceId: 'three-sum', meta: {} },
    ];
    expect(problemSpread(notes, 'two-sum', null)).toMatchObject({
      code: { id: 'ac' },
      scratch: { id: 's' },
      similar: { id: 'sim' },
      doodle: { id: 'dd' },
      scene: { id: 'sc' },
    });
    expect(problemSpread(notes, 'two-sum', null).solution).toBeUndefined();
  });
});
