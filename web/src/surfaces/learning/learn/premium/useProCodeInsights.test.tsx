/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useProCodeInsights } from './useProCodeInsights';

const current = vi.hoisted(() => ({
  access: { open: false, locked: true, sessionExpired: false, minPlan: 'pro' },
  auth: null as null | { profile: { id: string } | null; isAnonymous: boolean },
  meError: false,
  openAuth: vi.fn(),
  openUpgrade: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('./featurePlanAccess', () => ({ useFeaturePlanAccess: () => current.access }));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ catalog: [{ id: 'pro', name: 'Pro Plus' }] }),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => current.auth }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: current.openAuth }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ meError: current.meError, refresh: current.refresh }),
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: current.openUpgrade }),
}));
vi.mock('@/store/workspace', () => ({ useOptionalWorkspaceNavigation: () => null }));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));

function Probe() {
  const { allowed, requestAccess } = useProCodeInsights();
  return (
    <button tabIndex={0} onClick={requestAccess}>
      {allowed ? 'Open insights' : 'Unlock insights'}
    </button>
  );
}

beforeEach(() => {
  current.access = { open: false, locked: true, sessionExpired: false, minPlan: 'pro' };
  current.auth = null;
  current.meError = false;
  current.openAuth.mockClear();
  current.openUpgrade.mockClear();
  current.refresh.mockClear();
});
afterEach(() => cleanup());

it('asks a guest to sign in and a Free member to upgrade to the plan the matrix names', () => {
  const page = render(<Probe />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock insights' }));
  expect(current.openAuth).toHaveBeenCalledWith({ tab: 'signup', source: 'code-insights' });
  expect(current.openUpgrade).not.toHaveBeenCalled();

  current.auth = { profile: { id: 'free-user' }, isAnonymous: false };
  page.rerender(<Probe />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock insights' }));
  expect(current.openUpgrade).toHaveBeenCalledWith(
    expect.objectContaining({ planId: 'pro', title: 'Code insights come with Pro Plus' }),
  );
});

it('opens for the plan holder and never upsells on a failed entitlement read', () => {
  current.auth = { profile: { id: 'pro-user' }, isAnonymous: false };
  current.access = { ...current.access, open: true, locked: false };
  const page = render(<Probe />);
  fireEvent.click(screen.getByRole('button', { name: 'Open insights' }));
  expect(current.openAuth).not.toHaveBeenCalled();
  expect(current.openUpgrade).not.toHaveBeenCalled();

  current.access = { ...current.access, open: false, locked: true };
  current.meError = true;
  page.rerender(<Probe />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock insights' }));
  expect(current.refresh).toHaveBeenCalledOnce();
  expect(current.openUpgrade).not.toHaveBeenCalled();
});

it('asks a lapsed subscriber to sign in again', () => {
  current.auth = { profile: { id: 'pro-user' }, isAnonymous: false };
  current.access = { ...current.access, sessionExpired: true };
  render(<Probe />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock insights' }));
  expect(current.openAuth).toHaveBeenCalledWith({
    tab: 'login',
    source: 'code-insights-session-expired',
  });
  expect(current.openUpgrade).not.toHaveBeenCalled();
});
