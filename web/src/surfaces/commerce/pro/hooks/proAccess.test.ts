import { describe, expect, it } from 'vitest';
import { canOpenProFeature, resolveProAccess, type ProAccessInput } from './proAccess';

const FLAG = { kind: 'flag', key: 'debug_trace' } as const;
const METER = { kind: 'allowance', meter: 'ai_requests' } as const;
const FREE_MEMBER: ProAccessInput = {
  configSettled: true,
  released: true,
  staff: false,
  signedIn: true,
  planResolved: true,
  sessionExpired: false,
  planConfirmed: true,
  flagAllowed: false,
  currentLimit: 0,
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

  it('never upsells before the plan is known', () => {
    expect(on(FLAG, { configSettled: false })).toBe('checking');
    expect(on(FLAG, { planResolved: false })).toBe('checking');
    expect(on(FLAG, { planConfirmed: false })).toBe('unconfirmed');
    expect(on(FLAG, { sessionExpired: true })).toBe('session-expired');
  });

  it('asks a guest for an account, not a plan', () => {
    expect(on(FLAG, { signedIn: false })).toBe('signed-out');
    expect(on(METER, { signedIn: false, currentLimit: 2 })).toBe('signed-out');
  });

  it('keeps an unreleased feature off for everyone and opens the rest to staff', () => {
    expect(on(FLAG, { released: false, staff: true, flagAllowed: true })).toBe('unavailable');
    expect(on(METER, { staff: true })).toBe('included');
  });

  it('opens only what the viewer holds', () => {
    expect(canOpenProFeature('included')).toBe(true);
    expect(canOpenProFeature('limited')).toBe(true);
    expect(canOpenProFeature('locked')).toBe(false);
    expect(canOpenProFeature('unconfirmed')).toBe(false);
  });
});
