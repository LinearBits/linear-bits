import { describe, expect, it } from 'vitest';
import { PROBLEM_GROUPS, groupIdForItem, groupProblemItems } from './problemGroups';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';

describe('PROBLEM_GROUPS', () => {
  it('every member id resolves to a catalog item', () => {
    const missing = PROBLEM_GROUPS.flatMap((group) =>
      group.memberIds
        .filter((id) => !authoringCatalog.getItem(id))
        .map((id) => `${group.id}: ${id}`),
    );
    expect(missing).toEqual([]);
  });

  it('finds the group of a curated twin listed under its legacy id', () => {
    expect(groupIdForItem('minimum-window-substring-core')).toBe(
      groupIdForItem('prep-sliding-window-minimum-window-substring'),
    );
    expect(groupIdForItem('minimum-window-substring-core')).toBeDefined();
  });

  it('no item id appears in more than one group', () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const group of PROBLEM_GROUPS) {
      for (const id of group.memberIds) {
        const prior = seen.get(id);
        if (prior) duplicates.push(`${id} in both ${prior} and ${group.id}`);
        else seen.set(id, group.id);
      }
    }
    expect(duplicates).toEqual([]);
  });

  it('every group has at least two members and a unique id', () => {
    const groupIds = new Set<string>();
    for (const group of PROBLEM_GROUPS) {
      expect(group.memberIds.length).toBeGreaterThanOrEqual(2);
      expect(groupIds.has(group.id)).toBe(false);
      groupIds.add(group.id);
    }
  });

  it('groupIdForItem maps members to their group and unknowns to undefined', () => {
    const group = PROBLEM_GROUPS[0]!;
    for (const id of group.memberIds) expect(groupIdForItem(id)).toBe(group.id);
    expect(groupIdForItem('not-a-real-item')).toBeUndefined();
  });
});

describe('groupProblemItems', () => {
  const group = PROBLEM_GROUPS[0]!;
  const [first, second] = group.memberIds;
  const item = (id: string) => ({ id });

  it('forms a stack at the first member position, keeping list order', () => {
    const items = [item('loose-a'), item(second!), item('loose-b'), item(first!)];
    const grouped = groupProblemItems(items);
    expect(grouped).toEqual([
      { kind: 'single', item: item('loose-a') },
      { kind: 'stack', group, items: [item(second!), item(first!)] },
      { kind: 'single', item: item('loose-b') },
    ]);
  });

  it('passes ungrouped items through as singles', () => {
    const items = [item('loose-a'), item('loose-b')];
    expect(groupProblemItems(items)).toEqual([
      { kind: 'single', item: item('loose-a') },
      { kind: 'single', item: item('loose-b') },
    ]);
  });

  it('passes a lone group member through as a single', () => {
    const items = [item(first!), item('loose-a')];
    expect(groupProblemItems(items)).toEqual([
      { kind: 'single', item: item(first!) },
      { kind: 'single', item: item('loose-a') },
    ]);
  });

  it('stacks members from two different groups independently', () => {
    const other = PROBLEM_GROUPS[1]!;
    const [otherFirst, otherSecond] = other.memberIds;
    const items = [item(first!), item(otherFirst!), item(second!), item(otherSecond!)];
    expect(groupProblemItems(items)).toEqual([
      { kind: 'stack', group, items: [item(first!), item(second!)] },
      { kind: 'stack', group: other, items: [item(otherFirst!), item(otherSecond!)] },
    ]);
  });

  it('returns an empty array for an empty list', () => {
    expect(groupProblemItems([])).toEqual([]);
  });
});
