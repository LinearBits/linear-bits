import { describe, expect, it } from 'vitest';
import { planLockedNeed } from './PlanTemplateCard';

describe('planLockedNeed', () => {
  it('names only the plan while no token price is published', () => {
    expect(planLockedNeed(null, false, null)).toBe('Pro');
    expect(planLockedNeed(null, false, 0)).toBe('Pro');
  });

  it('names one token when the server prices a problem at one', () => {
    expect(planLockedNeed(null, false, 1)).toBe('a token or Pro');
  });

  it('names the server price when a problem costs more than one token', () => {
    expect(planLockedNeed(null, false, 4)).toBe('4 tokens or Pro');
    expect(planLockedNeed(null, false, 4, 0)).toBe('4 tokens or Pro');
  });

  it('names a leftover that cannot cover the problem', () => {
    expect(planLockedNeed(null, false, 4, 1)).toBe('1 token left cannot cover it, or Pro');
  });

  it('keeps the hold and the sign-in ask ahead of any price', () => {
    expect(planLockedNeed('pending', false, 4)).toBe('the plan to finish loading');
    expect(planLockedNeed('unconfirmed', false, 4)).toBe('a confirmed plan');
    expect(planLockedNeed(null, true, 4)).toBe('a free account');
  });
});
