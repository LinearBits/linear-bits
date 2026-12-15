import { beforeEach, expect, it } from 'vitest';
import {
  clearGuestPrepPlans,
  createGuestPrepPlan,
  getGuestPrepPlan,
  refreshGuestFreePracticePlan,
  updateGuestPrepPlan,
} from './prepPlansStore';

beforeEach(() => {
  localStorage.clear();
  clearGuestPrepPlans();
});

it('repairs an older Free Practice clone without losing completed work', () => {
  const plan = createGuestPrepPlan('Free Practice Plan', ['first'], {
    sourceTemplateId: 'free-practice',
  });
  updateGuestPrepPlan(plan.id, { completedItems: ['first'] });

  refreshGuestFreePracticePlan(plan.id, ['first', 'second', 'third']);
  refreshGuestFreePracticePlan(plan.id, ['first', 'second', 'third']);

  expect(getGuestPrepPlan(plan.id)?.items).toEqual([
    { itemId: 'first', position: 0, completed: true },
    { itemId: 'second', position: 1, completed: false },
    { itemId: 'third', position: 2, completed: false },
  ]);
});
