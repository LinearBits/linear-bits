import { describe, expect, it } from 'vitest';
import {
  CORE_NAVIGATE_FALLBACK_DENYLIST,
  isPathWithinPwaScope,
  normalizePwaBase,
  serviceWorkerScopeForBase,
} from './scope';

describe('pwa scope isolation', () => {
  it('normalizes bases to leading and trailing slashes', () => {
    expect(normalizePwaBase(undefined)).toBe('/');
    expect(normalizePwaBase('/')).toBe('/');
    expect(normalizePwaBase('erp')).toBe('/erp/');
    expect(normalizePwaBase('/jobs')).toBe('/jobs/');
    expect(serviceWorkerScopeForBase('/learn/')).toBe('/learn/');
  });

  it('keeps Core fallback away from Learn, ERP, Jobs, runner, and API paths', () => {
    expect(CORE_NAVIGATE_FALLBACK_DENYLIST.length).toBeGreaterThanOrEqual(10);
    expect(isPathWithinPwaScope('/', '/')).toBe(true);
    expect(isPathWithinPwaScope('/admin', '/')).toBe(true);
    expect(isPathWithinPwaScope('/profile', '/')).toBe(true);
    expect(isPathWithinPwaScope('/erp/workspace', '/')).toBe(false);
    expect(isPathWithinPwaScope('/accept-invite', '/')).toBe(false);
    expect(isPathWithinPwaScope('/jobs/search', '/')).toBe(false);
    expect(isPathWithinPwaScope('/r/abc123', '/')).toBe(false);
    expect(isPathWithinPwaScope('/learn/map', '/')).toBe(false);
    expect(isPathWithinPwaScope('/courses/dsa', '/')).toBe(false);
    expect(isPathWithinPwaScope('/api/auth/me', '/')).toBe(false);
  });

  it('confines product scopes strictly to their own mount prefix', () => {
    expect(isPathWithinPwaScope('/erp', '/erp/')).toBe(true);
    expect(isPathWithinPwaScope('/erp/pos', '/erp/')).toBe(true);
    expect(isPathWithinPwaScope('/jobs', '/erp/')).toBe(false);
    expect(isPathWithinPwaScope('/jobs/resumes', '/jobs/')).toBe(true);
    expect(isPathWithinPwaScope('/learn/map', '/learn/')).toBe(true);
  });
});
