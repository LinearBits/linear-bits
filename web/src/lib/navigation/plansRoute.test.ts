/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  armKeepPlansHash,
  isPlansHash,
  parsePlansHash,
  plansHashBody,
  takeKeepPlansHash,
  writePlansHash,
} from './plansRoute';

beforeEach(() => {
  takeKeepPlansHash();
  window.history.replaceState(null, '', '/learn/plans');
});

describe('plansRoute', () => {
  it('parses a plan deep link on the practice route only', () => {
    expect(parsePlansHash('#plan/plan-1', '/learn/plans')).toEqual({ planId: 'plan-1' });
    expect(parsePlansHash('', '/learn/plans')).toEqual({});
    expect(parsePlansHash('#plan/plan-1', '/learn/studio')).toBeNull();
    expect(isPlansHash('#plan/plan-1', '/learn/plans')).toBe(true);
    expect(isPlansHash('#plan/plan-1', '/learn/map')).toBe(false);
  });

  it('ignores hash bodies that are not plan targets', () => {
    expect(parsePlansHash('#p/two-sum', '/learn/plans')).toEqual({});
    expect(parsePlansHash('#plan/', '/learn/plans')).toEqual({});
  });

  it('round-trips ids that need encoding', () => {
    expect(plansHashBody('plan-1')).toBe('plan/plan-1');
    expect(plansHashBody('  ')).toBe('');
    expect(plansHashBody(null)).toBe('');
    expect(plansHashBody('a b/c')).toBe('plan/a%20b%2Fc');
    expect(parsePlansHash(`#${plansHashBody('a b/c')}`, '/learn/plans')).toEqual({
      planId: 'a b/c',
    });
  });

  it('pushes a plan open and replaces a hub return', () => {
    const before = window.history.length;
    writePlansHash('plan-1');
    expect(window.location.pathname).toBe('/learn/plans');
    expect(decodeURIComponent(window.location.hash)).toBe('#plan/plan-1');
    expect(window.history.length).toBeGreaterThan(before);

    writePlansHash(null, { replace: true });
    expect(window.location.hash).toBe('');
  });

  it('hands a kept plan hash to the next enterPlans, once', () => {
    armKeepPlansHash();
    expect(takeKeepPlansHash()).toBe(true);
    expect(takeKeepPlansHash()).toBe(false);
  });
});
