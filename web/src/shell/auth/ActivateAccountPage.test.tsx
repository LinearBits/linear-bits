/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authRequest, authState, goHome, refreshProfile } = vi.hoisted(() => {
  const refreshProfile = vi.fn();
  return {
    authRequest: vi.fn(),
    authState: {
      profile: {
        id: 'profile-1',
        email: 'learner@example.com',
        is_anonymous: false,
        email_verified_at: null,
      },
      identityEpoch: 1,
      refreshProfile,
    },
    goHome: vi.fn(),
    refreshProfile,
  };
});

vi.mock('@linearbits/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared')>()),
  platformAuthRequest: authRequest,
}));
vi.mock('@/hooks/useDocumentTitle', () => ({ useDocumentTitle: vi.fn() }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ ...authState }),
}));

import { ActivateAccountPage } from './ActivateAccountPage';

describe('ActivateAccountPage flow lifetime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.identityEpoch = 1;
    authState.refreshProfile = refreshProfile;
    history.replaceState(null, '', '/activate?token=activation-token');
  });

  it('blames the server, not the link, when activation hits an outage', async () => {
    authRequest.mockResolvedValue({ ok: false, error: 'Request failed (503)' });
    render(<ActivateAccountPage />);
    expect(await screen.findByRole('heading', { name: /couldn.t activate/i })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe(
      'Something went wrong on our side. Try again in a moment.',
    );
    expect(screen.queryByText(/Request failed/)).toBeNull();
  });

  it('sends the same link again after an outage', async () => {
    authRequest
      .mockResolvedValueOnce({ ok: false, error: 'Request failed (503)' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { ok: true, email: 'a@b.co' } });
    render(<ActivateAccountPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try this link again' }));
    expect(await screen.findByRole('heading', { name: /all set/i })).toBeTruthy();
    expect(authRequest).toHaveBeenCalledTimes(2);
  });

  it('keeps the link wording for a rejected token', async () => {
    authRequest.mockResolvedValue({ ok: false, error: 'Activation link expired' });
    render(<ActivateAccountPage />);
    expect(await screen.findByRole('heading', { name: /that link didn.t work/i })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Activation link expired');
  });

  it('clears a completed activation when its route is left', async () => {
    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, email: 'learner@example.com' },
    });
    render(<ActivateAccountPage />);
    expect(await screen.findByRole('heading', { name: /all set/i })).toBeTruthy();

    act(() => {
      history.pushState(null, '', '/redeem?token=gift-token');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(location.search).toBe('?token=gift-token');
    expect(screen.queryByRole('heading', { name: /all set/i })).toBeNull();

    act(() => {
      history.pushState(null, '', '/activate');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('Check your inbox')).toBeTruthy();
    expect(authRequest).toHaveBeenCalledTimes(1);
  });

  it('does not restore a failed or in-flight resend after leaving the flow', async () => {
    let finishResend: ((value: unknown) => void) | undefined;
    authRequest
      .mockResolvedValueOnce({ ok: false, status: 400, error: 'Activation link expired' })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishResend = resolve;
        }),
      );
    render(<ActivateAccountPage />);
    expect(await screen.findByText('Activation link expired')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Email me a new link' }));

    await act(async () => {
      history.pushState(null, '', '/learn');
      window.dispatchEvent(new PopStateEvent('popstate'));
      finishResend?.({ ok: true, status: 200, data: { ok: true } });
      await Promise.resolve();
    });
    act(() => {
      history.pushState(null, '', '/activate');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(() => expect(screen.getByText('Check your inbox')).toBeTruthy());
    expect(screen.queryByText('Activation link expired')).toBeNull();
    expect(screen.queryByText(/Sent/)).toBeNull();
  });

  it('ignores a resend response from a replaced session for the same account', async () => {
    let finishResend: ((value: unknown) => void) | undefined;
    authRequest
      .mockResolvedValueOnce({ ok: false, status: 400, error: 'Activation link expired' })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishResend = resolve;
        }),
      );
    const view = render(<ActivateAccountPage />);
    expect(await screen.findByText('Activation link expired')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Email me a new link' }));

    authState.identityEpoch = 2;
    view.rerender(<ActivateAccountPage />);
    await act(async () => {
      finishResend?.({ ok: true, status: 200, data: { ok: true } });
      await Promise.resolve();
    });

    expect(screen.queryByText(/Sent/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Email me a new link' })).toBeTruthy();
  });

  describe('single-use activation token', () => {
    // The server spends the token on the first POST; any second one answers 400.
    const spendOnce = () =>
      authRequest
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ok: true, email: 'learner@example.com' },
        })
        .mockResolvedValue({
          ok: false,
          status: 400,
          error: 'This activation link is no longer valid.',
        });

    it('does not send the token again when the auth context swaps refreshProfile', async () => {
      spendOnce();
      const view = render(<ActivateAccountPage />);
      // AuthProvider hands out a different callback once /api/auth/me settles, and
      // again whenever the account changes while the page is open.
      const settled = vi.fn();
      authState.refreshProfile = settled;
      view.rerender(<ActivateAccountPage />);

      expect(await screen.findByRole('heading', { name: /all set/i })).toBeTruthy();
      expect(authRequest).toHaveBeenCalledTimes(1);
      // The cached profile is refreshed through the callback current at reply time.
      expect(settled).toHaveBeenCalledTimes(1);
      expect(refreshProfile).not.toHaveBeenCalled();
    });

    it('sends the token once under StrictMode double-invoked effects', async () => {
      spendOnce();
      render(
        <StrictMode>
          <ActivateAccountPage />
        </StrictMode>,
      );

      expect(await screen.findByRole('heading', { name: /all set/i })).toBeTruthy();
      expect(authRequest).toHaveBeenCalledTimes(1);
    });

    it('activates a replacement token that arrives while the page is open', async () => {
      authRequest
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ok: true, email: 'first@example.com' },
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ok: true, email: 'second@example.com' },
        });
      render(<ActivateAccountPage />);
      expect(await screen.findByText('first@example.com')).toBeTruthy();

      act(() => {
        history.pushState(null, '', '/activate?token=replacement-token');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(await screen.findByText('second@example.com')).toBeTruthy();
      expect(authRequest).toHaveBeenCalledTimes(2);
      expect(JSON.parse(authRequest.mock.calls[1]![1].body)).toEqual({
        token: 'replacement-token',
      });
    });
  });
});
