// @vitest-environment happy-dom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionExpiredNotice } from './SessionExpiredNotice';
import type { SessionIntegrity } from './sessionIntegrity';

const integrity: SessionIntegrity = {
  freshness: 'fresh',
  sessionExpired: false,
  accountChanged: false,
  revalidating: false,
  trusted: true,
  revalidate: vi.fn(),
};

vi.mock('./sessionIntegrity', () => ({ useSessionIntegrity: () => integrity }));

const entitlements = { meError: false, refresh: vi.fn(async () => {}) };

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => entitlements,
}));

function setIntegrity(next: Partial<SessionIntegrity>): void {
  Object.assign(integrity, {
    freshness: 'fresh',
    sessionExpired: false,
    accountChanged: false,
    revalidating: false,
    trusted: true,
    ...next,
  });
}

afterEach(cleanup);

describe('SessionExpiredNotice', () => {
  it('stays out of the way while the snapshot is trusted', () => {
    setIntegrity({});
    const { container } = render(<SessionExpiredNotice />);

    expect(container.innerHTML).toBe('');
  });

  it('tells a lapsed session to sign in again', () => {
    setIntegrity({ sessionExpired: true, trusted: false, freshness: 'expired' });
    render(<SessionExpiredNotice />);

    expect(screen.getByText('Your session expired')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload and sign in' })).toBeTruthy();
  });

  it('does not claim a sign-out when the snapshot merely went unverifiable', () => {
    setIntegrity({ sessionExpired: false, trusted: false, freshness: 'expired' });
    render(<SessionExpiredNotice />);

    expect(screen.getByText('We could not confirm your plan')).toBeTruthy();
    expect(screen.queryByText(/signed out/)).toBeNull();
    expect(screen.getByText(/Your subscription has not changed/)).toBeTruthy();
  });

  it('shows an account-change notice without refreshing the old billing provider', () => {
    setIntegrity({ accountChanged: true, trusted: false, freshness: 'unknown' });
    entitlements.refresh.mockClear();
    render(<SessionExpiredNotice />);

    expect(screen.getByText('Your account changed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload account' })).toBeTruthy();
    screen.getByRole('button', { name: 'Check again' }).click();
    expect(entitlements.refresh).not.toHaveBeenCalled();
  });

  it('speaks up when /api/billing/me failed even though freshness looks fine', () => {
    // A cold boot that never got a snapshot reads as 'unknown', which is still
    // trusted — so without the meError branch a comped or grandfathered account
    // silently falls back to the auth profile and is pitched an upgrade.
    setIntegrity({ sessionExpired: false, trusted: true, freshness: 'unknown' });
    entitlements.meError = true;
    render(<SessionExpiredNotice />);

    expect(screen.getByText('We could not confirm your plan')).toBeTruthy();
    expect(screen.getByText(/stays open/)).toBeTruthy();
    expect(screen.queryByText(/showing as locked/)).toBeNull();
    entitlements.meError = false;
  });

  it('checks identity before retrying entitlements', () => {
    setIntegrity({ sessionExpired: false, trusted: true, freshness: 'unknown' });
    entitlements.meError = true;
    entitlements.refresh.mockClear();
    vi.mocked(integrity.revalidate).mockClear();
    render(<SessionExpiredNotice />);

    screen.getByRole('button', { name: 'Check again' }).click();

    expect(integrity.revalidate).toHaveBeenCalledOnce();
    expect(entitlements.refresh).not.toHaveBeenCalled();
    entitlements.meError = false;
  });
});
