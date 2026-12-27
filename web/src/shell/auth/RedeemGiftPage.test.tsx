/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  authRequest,
  authState,
  fetchStatus,
  refreshEntitlements,
  refreshProfile,
  refreshTokens,
  tokenState,
} = vi.hoisted(() => ({
  authRequest: vi.fn(),
  authState: {
    profile: { id: 'profile-1', email: 'learner@example.com', is_anonymous: false },
    identityEpoch: 1,
  },
  fetchStatus: vi.fn(),
  refreshEntitlements: vi.fn(async () => undefined),
  refreshProfile: vi.fn(async () => undefined),
  refreshTokens: vi.fn(async () => undefined),
  tokenState: { value: 'first-token' },
}));

vi.mock('@linearbits/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared')>()),
  platformAuthRequest: authRequest,
  platformFetchStatus: fetchStatus,
}));
vi.mock('@/hooks/useDocumentTitle', () => ({ useDocumentTitle: vi.fn() }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ refresh: refreshEntitlements }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    ...authState,
    refreshProfile,
  }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: vi.fn() }));
vi.mock('@/store/billing/tokensStore', () => ({
  refreshTokens: () => refreshTokens(),
}));
vi.mock('./oneTimeToken', () => ({
  useOneTimeToken: () => [tokenState.value, vi.fn()],
  forgetHeldToken: vi.fn(),
}));

import { RedeemGiftPage } from './RedeemGiftPage';

const offer = (plan_name: string) => ({
  plan_name,
  duration_label: 'a month',
});

describe('RedeemGiftPage token transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.identityEpoch = 1;
    tokenState.value = 'first-token';
  });

  it('never shows the transport string for an invitation that could not be read', async () => {
    fetchStatus.mockResolvedValueOnce({ ok: false, status: 0, error: 'Failed to fetch' });
    render(<RedeemGiftPage />);
    expect(
      await screen.findByText("We couldn't reach the server. Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.queryByText('Failed to fetch')).toBeNull();
  });

  it('retries an invitation that could not be read, but not one that is gone', async () => {
    fetchStatus
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Request failed (503)' })
      .mockResolvedValueOnce({ ok: false, status: 404, error: 'Invitation expired' });
    render(<RedeemGiftPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Invitation expired')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('sends the invitation token in a POST body, never the URL', async () => {
    fetchStatus.mockResolvedValueOnce({ ok: true, status: 200, data: offer('Pro') });
    render(<RedeemGiftPage />);
    expect(await screen.findByText('You have a month of Pro')).toBeTruthy();
    const [path, init] = fetchStatus.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/comps/preview');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ token: 'first-token' });
  });

  it('replaces an old invitation error when a new token loads successfully', async () => {
    fetchStatus
      .mockResolvedValueOnce({ ok: false, status: 404, error: 'Invitation expired' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: offer('Pro') });

    const view = render(<RedeemGiftPage />);
    expect(await screen.findByText('Invitation expired')).toBeTruthy();

    tokenState.value = 'second-token';
    view.rerender(<RedeemGiftPage />);

    expect(await screen.findByText('You have a month of Pro')).toBeTruthy();
    expect(screen.queryByText('Invitation expired')).toBeNull();
  });

  it('ignores a claim completion from the invitation that was replaced', async () => {
    let finishClaim: (value: unknown) => void = () => {};
    fetchStatus
      .mockResolvedValueOnce({ ok: true, status: 200, data: offer('First plan') })
      .mockResolvedValueOnce({ ok: true, status: 200, data: offer('Second plan') });
    authRequest.mockReturnValueOnce(
      new Promise((resolve) => {
        finishClaim = resolve;
      }),
    );

    const view = render(<RedeemGiftPage />);
    await screen.findByText('You have a month of First plan');
    fireEvent.click(screen.getByRole('button', { name: /Claim as/ }));

    tokenState.value = 'second-token';
    view.rerender(<RedeemGiftPage />);
    expect(await screen.findByText('You have a month of Second plan')).toBeTruthy();

    await act(async () => {
      finishClaim({
        ok: true,
        status: 200,
        data: {
          plan_name: 'First plan',
          duration_label: 'a month',
          granted_until: '2026-10-01T00:00:00Z',
        },
      });
    });

    expect(screen.queryByText(/First plan is yours/)).toBeNull();
    expect(screen.getByText('You have a month of Second plan')).toBeTruthy();
    expect(refreshProfile).not.toHaveBeenCalled();
  });

  it('ignores a claim completion from a replaced session for the same account', async () => {
    let finishClaim: (value: unknown) => void = () => {};
    fetchStatus.mockResolvedValueOnce({ ok: true, status: 200, data: offer('Pro') });
    authRequest.mockReturnValueOnce(
      new Promise((resolve) => {
        finishClaim = resolve;
      }),
    );

    const view = render(<RedeemGiftPage />);
    await screen.findByText('You have a month of Pro');
    fireEvent.click(screen.getByRole('button', { name: /Claim as/ }));

    authState.identityEpoch = 2;
    view.rerender(<RedeemGiftPage />);
    await act(async () => {
      finishClaim({
        ok: true,
        status: 200,
        data: {
          plan_name: 'Pro',
          duration_label: 'a month',
          granted_until: '2026-10-01T00:00:00Z',
        },
      });
    });

    expect(screen.queryByText(/Pro is yours/)).toBeNull();
    expect(screen.getByText('You have a month of Pro')).toBeTruthy();
    expect(refreshProfile).not.toHaveBeenCalled();
    expect(refreshEntitlements).not.toHaveBeenCalled();
  });

  it('re-reads billing after a gift so tokens and locks leave the free plan', async () => {
    fetchStatus.mockResolvedValueOnce({ ok: true, status: 200, data: offer('Pro') });
    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        plan_name: 'Pro',
        duration_label: 'a month',
        granted_until: '2026-10-01T00:00:00Z',
      },
    });

    render(<RedeemGiftPage />);
    await screen.findByText('You have a month of Pro');
    fireEvent.click(screen.getByRole('button', { name: /Claim as/ }));

    expect(await screen.findByText('Pro is yours for month')).toBeTruthy();
    expect(refreshProfile).toHaveBeenCalledOnce();
    expect(refreshEntitlements).toHaveBeenCalledOnce();
    expect(refreshTokens).toHaveBeenCalledOnce();
  });
});
