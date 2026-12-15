// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  claimLegacyPlanActivePointer,
  clampPlanRunnerIndex,
  createAccountPlanActivePointer,
  planActivePointer,
} from './planActivePointer';

describe('planActivePointer', () => {
  beforeEach(() => localStorage.clear());

  it('clamps runner indices to valid plan bounds', () => {
    expect(clampPlanRunnerIndex(5, 3)).toBe(2);
    expect(clampPlanRunnerIndex(-1, 3)).toBe(0);
    expect(clampPlanRunnerIndex(1, 0)).toBe(0);
  });

  it('exposes read/write/clear pointer API', () => {
    expect(typeof planActivePointer.read).toBe('function');
    expect(typeof planActivePointer.write).toBe('function');
    expect(typeof planActivePointer.clear).toBe('function');
  });

  it('keeps each account resume position separate', () => {
    const first = createAccountPlanActivePointer('learner-a');
    const second = createAccountPlanActivePointer('learner-b');
    first.write({ planId: 'plan-a', running: true, index: 2 });
    second.write({ planId: 'plan-b', running: false, index: 0 });

    expect(first.read()).toEqual({ planId: 'plan-a', running: true, index: 2 });
    expect(second.read()).toEqual({ planId: 'plan-b', running: false, index: 0 });
    first.clear();
    expect(first.read()).toBeNull();
    expect(second.read()?.planId).toBe('plan-b');
  });

  it('recovers a legacy pointer only after that account opens its plan', () => {
    planActivePointer.write({ planId: 'old-plan', running: true, index: 1 });
    const first = createAccountPlanActivePointer('learner-a');
    const second = createAccountPlanActivePointer('learner-b');
    expect(first.read()?.planId).toBe('old-plan');

    second.clear();
    expect(second.read()).toBeNull();
    claimLegacyPlanActivePointer('learner-a', 'old-plan');

    expect(first.read()).toEqual({ planId: 'old-plan', running: true, index: 1 });
    expect(planActivePointer.read()).toBeNull();
    expect(second.read()).toBeNull();
  });
});
