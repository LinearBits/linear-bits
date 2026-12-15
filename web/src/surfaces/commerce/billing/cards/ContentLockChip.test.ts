import { describe, expect, it } from 'vitest';
import {
  catalogLockPresentation,
  lockAriaSuffix,
  LOCK_CHIP_TONE,
  lockChipKind,
  lockChipLabel,
  lockHoverLabel,
  lockPlanLabel,
} from './ContentLockChip';

describe('catalogLockPresentation', () => {
  it('returns open presentation when the verdict carries no reason', () => {
    expect(catalogLockPresentation({ unlock: { min_plan: 'pro' } }, { locked: false })).toEqual({
      locked: false,
      unlock: undefined,
      ariaSuffix: '',
    });
  });

  it('fails closed for a bare locked verdict', () => {
    expect(catalogLockPresentation(undefined, { locked: true })).toEqual({
      locked: true,
      unlock: { min_plan: 'pro' },
      ariaSuffix: ', locked — Pro plan',
    });
  });

  it('prefers the item painted unlock hint for a plan lock', () => {
    const unlock = { min_plan: 'pro' as const };
    const result = catalogLockPresentation({ unlock }, { locked: true, reason: 'plan' });
    expect(result.locked).toBe(true);
    expect(result.unlock).toBe(unlock);
    expect(result.ariaSuffix).toBe(', locked — Pro plan');
  });

  it('fabricates a hard sign-in hint when the item has none', () => {
    const result = catalogLockPresentation(undefined, { locked: true, reason: 'sign-in' });
    expect(result.unlock).toEqual({
      min_plan: 'free',
      required_entitlement: 'premium_content',
      requires_auth: true,
    });
    expect(result.ariaSuffix).toBe(', locked — sign in to unlock');
  });

  it('keeps the Pro label for a signed-out visitor to a Pro problem', () => {
    const result = catalogLockPresentation(
      { id: 'placed-pro', kind: 'problem', accessTier: 'pro' },
      { locked: true, reason: 'sign-in' },
    );
    expect(result.unlock?.requires_auth).toBe(true);
    expect(result.ariaSuffix).toBe(', locked — Pro plan');
    expect(lockChipLabel(result.unlock, 'problem')).toBe('Pro');
  });

  it('keeps a plan label when a restricted deployment supplies no unlock hint', () => {
    const result = catalogLockPresentation(undefined, { locked: true, reason: 'plan' });
    expect(result.locked).toBe(true);
    expect(lockPlanLabel(result.unlock)).toBe('Pro');
    expect(result.ariaSuffix).toBe(', locked — Pro plan');
  });

  it('keeps a stale painted sign-in hint hard-locked', () => {
    const result = catalogLockPresentation(
      {
        unlock: { min_plan: 'free', required_entitlement: 'premium_content', requires_auth: true },
      },
      { locked: true, reason: 'sign-in' },
    );
    expect(result.ariaSuffix).toBe(', locked — sign in to unlock');
  });
});

describe('lockChipKind', () => {
  it('splits sign-in from a paid plan so the chip can color them apart', () => {
    expect(lockChipKind({ requires_auth: true })).toBe('sign-in');
    expect(lockChipKind({ min_plan: 'pro' })).toBe('plan');
    expect(lockChipKind({ required_plan: 'starter' })).toBe('plan');
    expect(lockChipKind(undefined)).toBe('locked');
  });

  it('treats sign-in as the kind even when a free min_plan is also painted', () => {
    expect(lockChipKind({ min_plan: 'free', requires_auth: true })).toBe('sign-in');
  });

  it('keeps Sign in on accent and Pro on warn so the two walls never share a color', () => {
    expect(LOCK_CHIP_TONE['sign-in']).toContain('text-accent');
    expect(LOCK_CHIP_TONE.plan).toContain('text-warn');
    expect(LOCK_CHIP_TONE['sign-in']).not.toEqual(LOCK_CHIP_TONE.plan);
  });
});

describe('lockChipLabel', () => {
  it('names the plan on a locked problem unless the server still prices tokens', () => {
    // Learning tokens are retired (migration 270): no published price, no token chip.
    expect(lockChipLabel({ min_plan: 'pro' }, 'problem')).toBe('Pro');
    expect(lockChipLabel({ min_plan: 'pro' }, 'problem', 4)).toBe('4 tokens');
    expect(lockChipLabel({ min_plan: 'pro' }, 'reading')).toBe('Pro');
    expect(lockChipLabel({ min_plan: 'pro' })).toBe('Pro');
  });

  it('names Pro on the authored Pro problem paywall', () => {
    const pro = {
      min_plan: 'pro',
      required_entitlement: 'premium_content',
      preview: true,
      requires_auth: true,
    };
    expect(lockChipKind(pro)).toBe('plan');
    expect(lockPlanLabel(pro)).toBe('Pro');
    expect(lockChipLabel(pro, 'problem', 4)).toBe('Pro');
    expect(lockChipLabel({ ...pro, preview: false }, 'problem', 4)).toBe('Pro');
    expect(lockHoverLabel(pro, 'problem', null, 4, 1)).toBe('Pro');
    expect(lockAriaSuffix({ locked: true, kind: 'problem', unlock: pro })).toBe(
      ', locked — Pro plan',
    );
  });

  it('does not name a token or a plan while the plan is unread or unconfirmed', () => {
    expect(lockHoverLabel({ min_plan: 'pro' }, 'problem', 'pending')).toBe('Checking your plan');
    expect(lockHoverLabel({ min_plan: 'pro' }, 'problem', 'unconfirmed')).toBe(
      'We could not confirm your plan',
    );
    expect(lockHoverLabel({ min_plan: 'pro' }, 'problem', null)).toBe('Pro');
    expect(lockHoverLabel({ min_plan: 'pro' }, 'problem', null, 4)).toBe('4 tokens');
    expect(lockHoverLabel({ min_plan: 'pro' }, 'problem', null, 4, 0)).toBe('4 tokens');
    expect(lockHoverLabel({ min_plan: 'pro' }, 'problem', null, 4, 1)).toBe(
      '1 token left cannot cover it',
    );
  });
});

describe('lockPlanLabel', () => {
  it('names the plan or the sign-in ask', () => {
    expect(lockPlanLabel({ min_plan: 'pro' })).toBe('Pro');
    expect(lockPlanLabel({ requires_auth: true })).toBe('Sign in');
    expect(lockPlanLabel(undefined)).toBe('Locked');
  });
});

describe('lockAriaSuffix', () => {
  it('keeps the locked copy for real walls', () => {
    expect(lockAriaSuffix({ locked: true, unlock: { min_plan: 'pro' } })).toBe(
      ', locked — Pro plan',
    );
    expect(lockAriaSuffix({ locked: false, unlock: { min_plan: 'pro' } })).toBe('');
  });

  it('names the plan, never a token, on a locked problem', () => {
    expect(lockAriaSuffix({ locked: true, kind: 'problem', unlock: { min_plan: 'pro' } })).toBe(
      ', locked — Pro plan',
    );
    expect(
      catalogLockPresentation(
        { kind: 'problem', unlock: { min_plan: 'pro' } },
        { locked: true, reason: 'plan' },
      ).ariaSuffix,
    ).toBe(', locked — Pro plan');
  });

  it('does not name a plan or a token while the plan has not loaded', () => {
    expect(
      lockAriaSuffix({ locked: true, kind: 'problem', unlock: { min_plan: 'pro' } }, 'pending'),
    ).toBe(', locked — checking your plan');
    expect(lockAriaSuffix({ locked: true, unlock: { min_plan: 'pro' } }, 'unconfirmed')).toBe(
      ', locked — plan could not be confirmed',
    );
  });
});
