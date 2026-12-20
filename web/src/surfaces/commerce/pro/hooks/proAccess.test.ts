import { describe, expect, it } from 'vitest';
import { canOpenProFeature, resolveProAccess, type ProAccessInput } from './proAccess';

const FLAG = { kind: 'flag', key: 'debug_trace' } as const;
const METER = { kind: 'allowance', meter: 'ai_requests' } as const;
const FREE_MEMBER: ProAccessInput = {
  configSettled: true,
  released: true,
  viewer: 'free',
  flagAllowed: false,
  currentLimit: 0,
  proIncludes: true,
  proAllowance: { limit: 20, period: 'day' },
};
const on = (entitlement: typeof FLAG | typeof METER, input: Partial<ProAccessInput> = {}): string =>
  resolveProAccess(entitlement, { ...FREE_MEMBER, ...input });

describe('resolveProAccess', () => {
  it('locks what the plan does not hold and opens what it does', () => {
    expect(on(FLAG)).toBe('locked');
    expect(on(FLAG, { flagAllowed: true })).toBe('included');
    expect(on(METER)).toBe('locked');
    expect(on(FLAG, { currentLimit: 3 })).toBe('limited');
  });

  it('tells a smaller allowance from a full one', () => {
    expect(on(METER, { currentLimit: 2 })).toBe('limited');
    expect(on(METER, { currentLimit: 20 })).toBe('included');
    expect(on(METER, { currentLimit: -1 })).toBe('included');
    expect(on(METER, { currentLimit: 50, proAllowance: { limit: -1, period: 'day' } })).toBe(
      'limited',
    );
    expect(on(METER, { currentLimit: 2, proAllowance: null })).toBe('included');
  });

  it('never sells Pro to a member, whatever the catalog took out of it', () => {
    expect(on(FLAG, { viewer: 'member', flagAllowed: true })).toBe('included');
    expect(on(FLAG, { viewer: 'member' })).toBe('unavailable');
    expect(on(METER, { viewer: 'member' })).toBe('unavailable');
    expect(on(METER, { viewer: 'member', currentLimit: 5 })).toBe('included');
  });

  it('never sells a feature Pro does not include', () => {
    for (const viewer of ['free', 'guest'] as const) {
      expect(on(FLAG, { viewer, proIncludes: false })).toBe('unavailable');
      expect(on(METER, { viewer, proIncludes: false, proAllowance: null })).toBe('unavailable');
    }
    expect(on(FLAG, { proIncludes: false, currentLimit: 3 })).toBe('included');
  });

  it('offers nothing before the plan is known', () => {
    expect(on(FLAG, { configSettled: false })).toBe('checking');
    expect(on(FLAG, { viewer: 'checking' })).toBe('checking');
    expect(on(FLAG, { viewer: 'unconfirmed' })).toBe('unconfirmed');
    expect(on(FLAG, { viewer: 'withheld' })).toBe('unconfirmed');
    expect(on(FLAG, { viewer: 'session-expired' })).toBe('session-expired');
  });

  it('asks a guest for an account, not a plan', () => {
    expect(on(FLAG, { viewer: 'guest' })).toBe('signed-out');
    expect(on(METER, { viewer: 'guest', currentLimit: 2 })).toBe('signed-out');
    expect(on(FLAG, { viewer: 'guest', flagAllowed: true })).toBe('included');
  });

  it('keeps an unreleased feature off for everyone and opens the rest to staff', () => {
    expect(on(FLAG, { released: false, viewer: 'staff', flagAllowed: true })).toBe('unavailable');
    expect(on(METER, { viewer: 'staff' })).toBe('included');
  });

  it('opens only what the viewer holds', () => {
    expect(canOpenProFeature('included')).toBe(true);
    expect(canOpenProFeature('limited')).toBe(true);
    expect(canOpenProFeature('locked')).toBe(false);
    expect(canOpenProFeature('unconfirmed')).toBe(false);
  });
});
