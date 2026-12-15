import { describe, expect, it } from 'vitest';
import { PROBLEM_GROUPS } from '@/content/problemGroups';
import { buildProblemRows } from './problemRows';

const group = PROBLEM_GROUPS[0]!;
const [first, second] = group.memberIds;
const item = (id: string) => ({ id });

describe('buildProblemRows', () => {
  it('collapses a group into a single stack row when not expanded', () => {
    const items = [item('loose-a'), item(first!), item(second!), item('loose-b')];
    expect(buildProblemRows(items, new Set())).toEqual([
      { type: 'item', item: item('loose-a') },
      { type: 'stack', group, items: [item(first!), item(second!)] },
      { type: 'item', item: item('loose-b') },
    ]);
  });

  it('inserts member rows after the stack when expanded', () => {
    const items = [item(first!), item(second!), item('loose-a')];
    expect(buildProblemRows(items, new Set([group.id]))).toEqual([
      { type: 'stack', group, items: [item(first!), item(second!)] },
      { type: 'member', item: item(first!), groupId: group.id },
      { type: 'member', item: item(second!), groupId: group.id },
      { type: 'item', item: item('loose-a') },
    ]);
  });

  it('keeps a lone group member as a plain item row', () => {
    const items = [item(first!), item('loose-a')];
    expect(buildProblemRows(items, new Set([group.id]))).toEqual([
      { type: 'item', item: item(first!) },
      { type: 'item', item: item('loose-a') },
    ]);
  });

  it('ignores expanded ids for groups not present in the list', () => {
    const items = [item('loose-a')];
    expect(buildProblemRows(items, new Set([group.id]))).toEqual([
      { type: 'item', item: item('loose-a') },
    ]);
  });

  it('returns an empty array for an empty list', () => {
    expect(buildProblemRows([], new Set())).toEqual([]);
  });
});
