import { beforeEach, expect, it } from 'vitest';
import { readStoredMultiWeekParams } from '@/domain/learn/multiWeekParams';
import { clearGuestPrepPlans, createGuestPrepPlan, getGuestPrepPlan } from './prepPlansStore';

beforeEach(() => {
  localStorage.clear();
  clearGuestPrepPlans();
});

it('keeps the week buckets of a signed-out multi-week schedule', () => {
  const weekBuckets = [
    { week: 1, label: 'Week 1', totalMinutes: 40, itemIds: ['first'], categories: ['arrays'] },
    { week: 2, label: 'Week 2', totalMinutes: 50, itemIds: ['second'], categories: ['trees'] },
  ];
  const plan = createGuestPrepPlan('2-Week Interview Schedule', ['first', 'second'], {
    origin: 'generated',
    generationParams: {
      budgetMinutes: 90,
      seed: 'multi-week:2w:1h',
      scheduleKind: 'multi-week',
      weeks: 2,
      hoursPerWeek: 1,
      groupBy: 'week',
      weekBuckets,
    },
  });

  expect(readStoredMultiWeekParams(getGuestPrepPlan(plan.id)?.generationParams)).toMatchObject({
    weeks: 2,
    hoursPerWeek: 1,
    weekBuckets,
  });
});
