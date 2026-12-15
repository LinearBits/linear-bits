import { describe, expect, it } from 'vitest';
import type { Mistake } from '@/store/persistence';
import { groupMistakesByProblem } from './mistakeGroups';

function mistake(id: string, problemId: string, problemTitle = problemId): Mistake {
  return { id, problemId, problemTitle, prompt: `q-${id}`, picked: 'a', answer: 'b' };
}

describe('groupMistakesByProblem', () => {
  it('returns no groups for an empty log', () => {
    expect(groupMistakesByProblem([])).toEqual([]);
  });

  it('groups by problem and preserves the newest-first log order', () => {
    const log = [
      mistake('m3', 'two-sum'),
      mistake('m2', 'binary-search'),
      mistake('m1', 'two-sum'),
    ];
    const groups = groupMistakesByProblem(log);
    expect(groups.map((g) => g.problemId)).toEqual(['two-sum', 'binary-search']);
    expect(groups[0]!.mistakes.map((m) => m.id)).toEqual(['m3', 'm1']);
    expect(groups[1]!.mistakes.map((m) => m.id)).toEqual(['m2']);
  });

  it('takes the title from the most recent entry for a problem', () => {
    const groups = groupMistakesByProblem([
      mistake('m2', 'two-sum', 'Two Sum (renamed)'),
      mistake('m1', 'two-sum', 'Two Sum'),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.problemTitle).toBe('Two Sum (renamed)');
  });
});
