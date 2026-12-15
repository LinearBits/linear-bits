import { describe, expect, it } from 'vitest';
import { analyticsOriginOf } from './origin';

describe('analyticsOriginOf', () => {
  it.each([
    ['wallet-nudge-empty', 'nudge'],
    ['wallet-nudge-low', 'nudge'],
    ['locked-dojo-tokens', 'dojo'],
    ['locked-recall-dojo', 'dojo'],
    ['locked-timed-assessment', 'assessment'],
    ['locked-mock-pool', 'assessment'],
    ['feature:timed_assessments', 'assessment'],
    ['run-studio-upgrade', 'run'],
    ['run-studio-signin', 'run'],
    ['lesson-runner-upgrade', 'run'],
    ['recall-editor-upgrade', 'run'],
    ['feature:debug_trace', 'run'],
    ['learn-dashboard', 'dashboard'],
    ['dashboard-certificates', 'dashboard'],
    ['prompt', 'pricing'],
    ['auth-button', 'header'],
    ['deep-link', 'link'],
    ['locked-affordance', 'lock'],
    ['locked-section', 'lock'],
    ['locked-practice-pro', 'lock'],
    ['locked-scene-sample', 'lock'],
    ['locked-catalog-item', 'wall'],
    ['product-gate:catalog-item', 'wall'],
    ['feature:premium_content', 'wall'],
    ['content-unlock', 'wall'],
    ['memory-rooms-door', 'wall'],
  ] as const)('folds %s into %s', (source, origin) => {
    expect(analyticsOriginOf(source)).toBe(origin);
  });

  it('reports an unknown or missing label as other rather than leaking it', () => {
    expect(analyticsOriginOf(undefined)).toBe('other');
    expect(analyticsOriginOf('   ')).toBe('other');
    expect(analyticsOriginOf('integrations')).toBe('other');
  });
});
