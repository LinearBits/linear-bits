/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  value: null as null | { impersonating: boolean; profile: { id: string; admin_role?: string } },
}));
const flags = vi.hoisted(() => ({ jobs_customers: false }));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.value }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: keyof typeof flags) => flags[key],
}));

import { useJobsAccess } from './useJobsAccess';

describe('useJobsAccess', () => {
  beforeEach(() => {
    auth.value = null;
    flags.jobs_customers = false;
  });

  it('opens for the admin tier during the preview', () => {
    auth.value = { impersonating: false, profile: { id: 'a', admin_role: 'admin' } };
    expect(renderHook(() => useJobsAccess()).result.current).toBe(true);
  });

  it('stays closed to members and signed-out visitors during the preview', () => {
    expect(renderHook(() => useJobsAccess()).result.current).toBe(false);
    auth.value = { impersonating: false, profile: { id: 'u' } };
    expect(renderHook(() => useJobsAccess()).result.current).toBe(false);
  });

  it('judges an impersonating admin as the member being viewed', () => {
    auth.value = { impersonating: true, profile: { id: 'a', admin_role: 'admin' } };
    expect(renderHook(() => useJobsAccess()).result.current).toBe(false);
    flags.jobs_customers = true;
    expect(renderHook(() => useJobsAccess()).result.current).toBe(true);
  });

  it('opens for everyone once customers are let in', () => {
    flags.jobs_customers = true;
    expect(renderHook(() => useJobsAccess()).result.current).toBe(true);
  });
});
