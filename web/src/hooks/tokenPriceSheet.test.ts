/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

type Snapshot = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  state?: { allowance: number; prices: { action_key: string; cost: number }[] };
};

const mocks = vi.hoisted(() => ({
  available: true,
  unlimited: false,
  snapshot: { status: 'idle' } as Snapshot,
}));

vi.mock('./useTokens', () => ({
  useTokens: () => ({ available: mocks.available, unlimited: mocks.unlimited }),
}));
vi.mock('@/store/billing/tokensStore', () => ({
  subscribeTokens: () => () => {},
  getTokensSnapshot: () => mocks.snapshot,
}));

import {
  featurePerUseLabel,
  featureTokenPricer,
  isTokenBundledFeature,
  useTokenPriceSheet,
} from './tokenPriceSheet';

const SERVER_PRICES = [
  { action_key: 'problem_unlock', cost: 1 },
  { action_key: 'code_run', cost: 1 },
  { action_key: 'dojo_session', cost: 2 },
  { action_key: 'debug_trace', cost: 3 },
  { action_key: 'timed_assessment', cost: 3 },
];

function sheet() {
  return renderHook(() => useTokenPriceSheet()).result.current;
}

describe('useTokenPriceSheet', () => {
  beforeEach(() => {
    mocks.available = true;
    mocks.unlimited = false;
    mocks.snapshot = { status: 'idle' };
  });

  it('hides stale server prices when tokens are not available for the active viewer', () => {
    mocks.available = false;
    mocks.snapshot = { status: 'ready', state: { allowance: 250, prices: SERVER_PRICES } };
    expect(sheet().allowance).toBe(0);
    expect(sheet().live).toBe(false);
    expect(sheet().rows).toEqual([]);
  });

  it('prices nothing and quotes no allowance for a viewer with no wallet loaded', () => {
    expect(sheet().allowance).toBe(0);
    expect(sheet().live).toBe(false);
    expect(sheet().rows).toEqual([]);
  });

  it('prices nothing when the server sends no active prices', () => {
    mocks.snapshot = { status: 'ready', state: { allowance: 1000, prices: [] } };
    expect(sheet().live).toBe(false);
    expect(sheet().rows).toEqual([]);
  });

  it('treats a zero-cost row as unpriced', () => {
    mocks.snapshot = {
      status: 'ready',
      state: { allowance: 1000, prices: [{ action_key: 'code_run', cost: 0 }] },
    };
    expect(sheet().live).toBe(false);
    expect(featureTokenPricer(sheet())('code_run')).toBeNull();
  });

  it('quotes no allowance on an unlimited plan', () => {
    // The wallet reports allowance 0 for an unlimited account, which is not the
    // same as "unknown" — treating it as unknown told Pro subscribers on
    // /pricing that they receive 1,000 free tokens a month.
    mocks.unlimited = true;
    mocks.snapshot = { status: 'ready', state: { allowance: 0, prices: [] } };

    expect(sheet().allowance).toBe(0);
    expect(sheet().unlimited).toBe(true);
  });

  it('keeps the server allowance for a metered account', () => {
    mocks.snapshot = {
      status: 'ready',
      state: { allowance: 250, prices: [{ action_key: 'problem_unlock', cost: 1 }] },
    };

    expect(sheet().allowance).toBe(250);
    expect(sheet().live).toBe(true);
  });

  it('keeps the server price while a refresh is in flight', () => {
    mocks.snapshot = {
      status: 'loading',
      state: { allowance: 250, prices: [{ action_key: 'problem_unlock', cost: 4 }] },
    };

    const current = sheet();
    expect(current.live).toBe(true);
    expect(current.allowance).toBe(250);
    expect(featureTokenPricer(current)('premium_content')).toEqual({
      kind: 'cost',
      label: '4 tokens',
    });
  });

  it('prices nothing on a first load that has no prices yet', () => {
    mocks.snapshot = { status: 'loading' };

    expect(sheet().live).toBe(false);
    expect(sheet().rows).toEqual([]);
  });
});

describe('featureTokenPricer', () => {
  beforeEach(() => {
    mocks.available = true;
    mocks.unlimited = false;
    mocks.snapshot = { status: 'idle' };
  });

  it('hides stale server prices when tokens are not available for the active viewer', () => {
    mocks.available = false;
    mocks.snapshot = { status: 'ready', state: { allowance: 250, prices: SERVER_PRICES } };
    expect(sheet().allowance).toBe(0);
    expect(sheet().live).toBe(false);
    expect(sheet().rows).toEqual([]);
  });

  it('quotes nothing while the server prices nothing', () => {
    const priceFor = featureTokenPricer(sheet());
    for (const key of ['premium_content', 'debug_trace', 'code_run', 'extra_solutions']) {
      expect(priceFor(key)).toBeNull();
    }
    expect(featurePerUseLabel(sheet())('dojo')).toBeNull();
  });

  it('quotes a price only for keys a token buys outright', () => {
    mocks.snapshot = { status: 'ready', state: { allowance: 1000, prices: SERVER_PRICES } };
    const priceFor = featureTokenPricer(sheet());

    expect(priceFor('premium_content')).toEqual({ kind: 'cost', label: '1 token' });
    expect(priceFor('debug_trace')).toEqual({ kind: 'cost', label: '3 tokens' });
    expect(priceFor('timed_assessments')).toEqual({ kind: 'cost', label: '3 tokens' });
    // Running code has no entitlement key at all; the action key passes through.
    expect(priceFor('code_run')).toEqual({ kind: 'cost', label: '1 token' });
    expect(priceFor('memorization')).toBeNull();
  });

  it('names the purchase a bundled row arrives with instead of pricing it', () => {
    mocks.snapshot = { status: 'ready', state: { allowance: 1000, prices: SERVER_PRICES } };
    const priceFor = featureTokenPricer(sheet());

    for (const key of ['extra_solutions', 'problem_scenes']) {
      expect(isTokenBundledFeature(key)).toBe(true);
      expect(priceFor(key)).toEqual({
        kind: 'bundled',
        label: 'With the problem',
        boughtWith: '1 token',
      });
    }
  });

  it('drops a bundled row when the operator takes its parent action off tokens', () => {
    mocks.snapshot = {
      status: 'ready',
      state: { allowance: 1000, prices: [{ action_key: 'code_run', cost: 1 }] },
    };
    const priceFor = featureTokenPricer(sheet());

    expect(priceFor('extra_solutions')).toBeNull();
    expect(priceFor('premium_content')).toBeNull();
  });

  it('reprices from the server sheet rather than the published copy', () => {
    mocks.snapshot = {
      status: 'ready',
      state: { allowance: 1000, prices: [{ action_key: 'problem_unlock', cost: 4 }] },
    };
    const priceFor = featureTokenPricer(sheet());

    expect(priceFor('premium_content')).toEqual({ kind: 'cost', label: '4 tokens' });
    expect(priceFor('extra_solutions')).toEqual({
      kind: 'bundled',
      label: 'With the problem',
      boughtWith: '4 tokens',
    });
  });
});

describe('featurePerUseLabel', () => {
  beforeEach(() => {
    mocks.available = true;
    mocks.unlimited = false;
    mocks.snapshot = { status: 'idle' };
  });

  it('hides stale server prices when tokens are not available for the active viewer', () => {
    mocks.available = false;
    mocks.snapshot = { status: 'ready', state: { allowance: 250, prices: SERVER_PRICES } };
    expect(sheet().allowance).toBe(0);
    expect(sheet().live).toBe(false);
    expect(sheet().rows).toEqual([]);
  });

  it('prices the dojo per game when the server prices it', () => {
    mocks.snapshot = { status: 'ready', state: { allowance: 1000, prices: SERVER_PRICES } };
    const perUse = featurePerUseLabel(sheet());

    expect(perUse('dojo')).toBe('2 tokens a game');
    expect(perUse('premium_content')).toBeNull();
    expect(perUse('plans')).toBeNull();
  });
});
