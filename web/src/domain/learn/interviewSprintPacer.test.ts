import { describe, expect, it } from 'vitest';
import { computeInterviewSprintPlan } from './interviewSprintPacer';

describe('interviewSprintPacer', () => {
  it('computes final taper sprint when <= 7 days left', () => {
    const plan = computeInterviewSprintPlan({
      readiness: 62,
      daysToInterview: 5,
      dailyMinutes: 60,
      weakAreaNames: ['Dynamic Programming'],
      dueReviewsCount: 6,
      targetCompany: 'Stripe',
    });
    expect(plan.phaseName).toBe('Mock & Taper');
    expect(plan.readinessGap).toBe(18);
    expect(plan.headline).toContain('Stripe');
    expect(plan.actionLine).toContain('Dynamic Programming');
  });

  it('marks candidate Interview Ready at >= 80 readiness', () => {
    const plan = computeInterviewSprintPlan({
      readiness: 86,
      daysToInterview: 12,
      dailyMinutes: 45,
      weakAreaNames: [],
      dueReviewsCount: 2,
    });
    expect(plan.phaseName).toBe('Interview Ready');
    expect(plan.readinessGap).toBe(0);
    expect(plan.phaseTone).toBe('good');
  });
});
