/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Profile } from '@linearbits/shared';
import { ActivationBanner } from './ActivationBanner';

const mocks = vi.hoisted(() => ({
  profile: null as Profile | null,
  isAnonymous: false,
  request: vi.fn(),
  refreshProfile: vi.fn(async () => {}),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    profile: mocks.profile,
    isAnonymous: mocks.isAnonymous,
    refreshProfile: mocks.refreshProfile,
  }),
}));

vi.mock('@linearbits/shared/api/client', async () => {
  const actual = await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  );
  return { ...actual, platformAuthRequest: (...args: unknown[]) => mocks.request(...args) };
});

function profile(overrides: Partial<Profile>): Profile {
  return {
    id: 'u1',
    email: 'learner@example.com',
    display_name: 'Learner',
    avatar_seed: 'l',
    is_anonymous: false,
    xp: 0,
    level: 1,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

describe('ActivationBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAnonymous = false;
    mocks.request.mockResolvedValue({ ok: true, data: { ok: true } });
  });
  afterEach(() => cleanup());

  it('asks an unverified account to confirm its address', () => {
    mocks.profile = profile({});
    render(<ActivationBanner />);
    expect(screen.getByText('learner@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Resend/ })).toBeTruthy();
  });

  it('stays out of the way once the address is confirmed', () => {
    mocks.profile = profile({ email_verified_at: '2026-08-27T00:00:00Z' });
    const { container } = render(<ActivationBanner />);
    expect(container.innerHTML).toBe('');
  });

  it('never nags an account that has no address to confirm', () => {
    // Phone and wallet sign-ins would otherwise be shown a demand they cannot
    // satisfy, on every page, forever.
    const { email: _email, ...withoutEmail } = profile({});
    mocks.profile = withoutEmail;
    const { container } = render(<ActivationBanner />);
    expect(container.innerHTML).toBe('');
  });

  it('says nothing to a guest', () => {
    mocks.profile = profile({});
    mocks.isAnonymous = true;
    const { container } = render(<ActivationBanner />);
    expect(container.innerHTML).toBe('');
  });

  it('confirms the resend instead of leaving the button looking unclicked', async () => {
    mocks.profile = profile({});
    render(<ActivationBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Resend/ }));
    await waitFor(() => expect(screen.getByText(/Sent/)).toBeTruthy());
    expect(mocks.request).toHaveBeenCalledWith(
      '/api/auth/resend-activation',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('re-reads the profile when the address was already confirmed elsewhere', async () => {
    mocks.profile = profile({});
    mocks.request.mockResolvedValue({ ok: true, data: { ok: true, already_verified: true } });
    render(<ActivationBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Resend/ }));
    await waitFor(() => expect(mocks.refreshProfile).toHaveBeenCalled());
    expect(screen.queryByText(/Sent/)).toBeNull();
  });

  it('does not carry a sent state over to another account', async () => {
    mocks.profile = profile({});
    const { rerender } = render(<ActivationBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Resend/ }));
    await waitFor(() => expect(screen.getByText(/Sent/)).toBeTruthy());
    mocks.profile = profile({ id: 'u2', email: 'other@example.com' });
    rerender(<ActivationBanner />);
    expect(screen.queryByText(/Sent/)).toBeNull();
  });

  it('surfaces a failed resend rather than claiming success', async () => {
    mocks.profile = profile({});
    mocks.request.mockResolvedValue({ ok: false, error: 'Too many activation emails requested.' });
    render(<ActivationBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Resend/ }));
    await waitFor(() =>
      expect(screen.getByText('Too many activation emails requested.')).toBeTruthy(),
    );
    expect(screen.queryByText(/Sent/)).toBeNull();
  });

  it('turns a rate-limited resend into wait copy', async () => {
    mocks.profile = profile({});
    mocks.request.mockResolvedValue({ ok: false, error: 'Request failed (429)' });
    render(<ActivationBanner />);
    fireEvent.click(screen.getByRole('button', { name: /Resend/ }));
    await waitFor(() =>
      expect(screen.getByText('Too many attempts. Wait a minute and try again.')).toBeTruthy(),
    );
  });
});
