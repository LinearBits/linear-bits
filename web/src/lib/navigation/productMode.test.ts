// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  filterModulesForProductMode,
  isExplicitModePathname,
  isModuleInProductMode,
  normalizeProductMode,
  productModeForModule,
  productModeForPathname,
  productModeHomePath,
  profilePathForMode,
  rememberProfileOriginMode,
  resolveProfileOriginMode,
} from './productMode';

describe('productMode', () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('normalizes raw mode strings', () => {
    expect(normalizeProductMode('erp')).toBe('erp');
    expect(normalizeProductMode(' JOBS ')).toBe('jobs');
    expect(normalizeProductMode('Learn')).toBe('learn');
    expect(normalizeProductMode('admin')).toBeNull();
    expect(normalizeProductMode(null)).toBeNull();
  });

  it('maps pathnames strictly to erp, jobs, or learn', () => {
    expect(productModeForPathname('/erp')).toBe('erp');
    expect(productModeForPathname('/erp/workspace')).toBe('erp');
    expect(productModeForPathname('/erp/sales/orders')).toBe('erp');
    expect(productModeForPathname('/jobs')).toBe('jobs');
    expect(productModeForPathname('/jobs/pipeline/interviews')).toBe('jobs');
    expect(productModeForPathname('/r/abc1234567')).toBe('jobs');
    expect(productModeForPathname('/learn')).toBe('learn');
    expect(productModeForPathname('/problems/two-sum')).toBe('learn');
    expect(productModeForPathname('/games')).toBe('learn');
  });

  it('carries origin mode into /profile via query param then session memory', () => {
    expect(productModeForPathname('/profile')).toBe('learn');
    expect(productModeForPathname('/profile?mode=erp')).toBe('erp');
    expect(productModeForPathname('/profile', '?mode=jobs')).toBe('jobs');

    rememberProfileOriginMode('erp');
    expect(resolveProfileOriginMode('')).toBe('erp');
    expect(productModeForPathname('/profile')).toBe('erp');
    expect(resolveProfileOriginMode('?mode=jobs')).toBe('jobs');

    expect(profilePathForMode('learn')).toBe('/profile');
    expect(profilePathForMode('erp')).toBe('/profile?mode=erp');
    expect(profilePathForMode('jobs')).toBe('/profile?mode=jobs');
  });

  it('marks /profile, /admin, and /auth as non-origin pathnames', () => {
    expect(isExplicitModePathname('/erp/workspace')).toBe(true);
    expect(isExplicitModePathname('/jobs')).toBe(true);
    expect(isExplicitModePathname('/learn')).toBe(true);
    expect(isExplicitModePathname('/profile')).toBe(false);
    expect(isExplicitModePathname('/admin')).toBe(false);
    expect(isExplicitModePathname('/auth/callback')).toBe(false);
  });

  it('partitions platform modules strictly by mode', () => {
    const sample = [
      { id: 'sales', category: 'Sales' as const },
      { id: 'docs', category: 'Workspace' as const },
      { id: 'dev-tools', category: 'Automation' as const },
      { id: 'learn-studio', category: 'Learning' as const },
      { id: 'palaces', category: 'Learning' as const },
      { id: 'games', category: 'Workspace' as const },
      { id: 'career-jobs', category: 'Career' as const },
      { id: 'resume-parser', category: 'Career' as const },
      { id: 'company', category: 'Overview' as const },
      { id: 'starter', category: 'Workspace' as const },
    ];

    expect(productModeForModule(sample[0]!)).toBe('erp');
    expect(productModeForModule(sample[3]!)).toBe('learn');
    expect(productModeForModule(sample[5]!)).toBe('learn');
    expect(productModeForModule(sample[6]!)).toBe('jobs');
    expect(productModeForModule(sample[8]!)).toBeNull();
    expect(productModeForModule(sample[9]!)).toBeNull();

    expect(filterModulesForProductMode(sample, 'erp').map((m) => m.id)).toEqual([
      'sales',
      'docs',
      'dev-tools',
    ]);
    expect(filterModulesForProductMode(sample, 'learn').map((m) => m.id)).toEqual([
      'learn-studio',
      'palaces',
      'games',
    ]);
    expect(filterModulesForProductMode(sample, 'jobs').map((m) => m.id)).toEqual([
      'career-jobs',
      'resume-parser',
    ]);
    expect(isModuleInProductMode({ id: 'games', category: 'Workspace' }, 'erp')).toBe(false);
    expect(isModuleInProductMode({ id: 'docs', category: 'Workspace' }, 'erp')).toBe(true);
    expect(productModeHomePath('erp')).toBe('/erp/workspace');
  });
});
