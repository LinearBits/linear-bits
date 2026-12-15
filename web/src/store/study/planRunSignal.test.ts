import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  planItemIdFor,
  publishPlanScope,
  readPlanScope,
  registerPlanRunStepper,
  resetPlanRunningForTests,
  settlePlanScope,
  stepPlanRunTo,
  type PlanScopeSignal,
} from './planRunSignal';

const SCOPE: PlanScopeSignal = {
  planId: 'plan-1',
  title: 'Graphs week',
  itemIds: ['a', 'b-core', 'c'],
  planItemIds: ['a', 'legacy-b', 'c'],
  completed: new Set(['a']),
  running: true,
  runnerIndex: 1,
};

describe('planRunSignal', () => {
  afterEach(() => resetPlanRunningForTests());

  it('maps a catalog id back to the plan’s own id', () => {
    expect(planItemIdFor(SCOPE, 'b-core')).toBe('legacy-b');
    expect(planItemIdFor(SCOPE, 'c')).toBe('c');
    expect(planItemIdFor(SCOPE, 'z')).toBeNull();
    const { planItemIds: _ignored, ...withoutPlanIds } = SCOPE;
    expect(planItemIdFor(withoutPlanIds, 'b-core')).toBe('b-core');
  });

  it('steps a running plan by index and declines outside it', () => {
    const step = vi.fn();
    publishPlanScope(SCOPE);
    registerPlanRunStepper(step);
    expect(stepPlanRunTo('c')).toBe(true);
    expect(step).toHaveBeenCalledWith(2);
    expect(stepPlanRunTo('z')).toBe(false);
    publishPlanScope({ ...SCOPE, running: false });
    expect(stepPlanRunTo('c')).toBe(false);
  });

  it('keeps the set and its ticks when the provider leaves, but not the run', () => {
    publishPlanScope(SCOPE);
    settlePlanScope();
    expect(readPlanScope()).toMatchObject({
      planId: 'plan-1',
      itemIds: ['a', 'b-core', 'c'],
      running: false,
      runnerIndex: 0,
    });
    expect(readPlanScope().completed.has('a')).toBe(true);
  });
});
