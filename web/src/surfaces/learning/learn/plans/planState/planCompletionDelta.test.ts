import { describe, expect, it } from 'vitest';
import { planCompletionDelta } from './planCompletionDelta';

const baseline = [
  { itemId: 'one', completed: false },
  { itemId: 'two', completed: true },
  { itemId: 'three', completed: false },
  { itemId: 'four', completed: true },
  { itemId: 'five', completed: false },
];
const all = new Set(baseline.map((item) => item.itemId));

describe('planCompletionDelta', () => {
  it('names only the items whose state changed since the plan was loaded', () => {
    // The stale desktop tab: it loaded before the phone finished "three" and
    // now marks "five". Nothing about "three" is sent, so nothing can erase it.
    expect(planCompletionDelta(baseline, all, new Set(['two', 'four', 'five']))).toEqual({
      completedAdd: ['five'],
      completedRemove: [],
    });
  });

  it('sends an explicit remove when an item is unchecked', () => {
    expect(planCompletionDelta(baseline, all, new Set(['four']))).toEqual({
      completedAdd: [],
      completedRemove: ['two'],
    });
  });

  it('is empty when the desired set matches the baseline', () => {
    expect(planCompletionDelta(baseline, all, new Set(['two', 'four']))).toEqual({
      completedAdd: [],
      completedRemove: [],
    });
  });

  it('never touches items the learner cannot see', () => {
    // "four" is hidden from this view: it is absent from the desired set
    // because it cannot be toggled, not because it was unchecked.
    const visible = new Set(['one', 'two', 'three']);
    expect(planCompletionDelta(baseline, visible, new Set(['one', 'two']))).toEqual({
      completedAdd: ['one'],
      completedRemove: [],
    });
  });

  it('ignores desired ids that are not in the plan', () => {
    expect(planCompletionDelta(baseline, all, new Set(['two', 'four', 'ghost']))).toEqual({
      completedAdd: [],
      completedRemove: [],
    });
  });

  it('restates items whose earlier save was never acknowledged', () => {
    // "one" was sent as done in a save whose response was dropped, then
    // unchecked: against the baseline that is no change, but the server may
    // hold it as done, so the removal has to be said out loud.
    const unsettled = new Set(['one', 'two']);
    expect(planCompletionDelta(baseline, all, new Set(['two', 'four']), unsettled)).toEqual({
      completedAdd: ['two'],
      completedRemove: ['one'],
    });
  });
});
