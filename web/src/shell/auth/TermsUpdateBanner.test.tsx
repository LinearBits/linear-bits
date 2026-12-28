/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Profile } from '@linearbits/shared/api/types';
import { TermsUpdateBanner } from './TermsUpdateBanner';

const mocks = vi.hoisted(() => ({
  profile: null as Profile | null,
  isAnonymous: false,
  impersonating: false,
  settled: true,
  version: '2026-11-01' as string | undefined,
  fetch: vi.fn(),
  refreshProfile: vi.fn(async () => {}),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    profile: mocks.profile,
    isAnonymous: mocks.isAnonymous,
    impersonating: mocks.impersonating,
    refreshProfile: mocks.refreshProfile,
  }),
}));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({
    config: mocks.version === undefined ? {} : { legalTerms: { version: mocks.version } },
    settled: mocks.settled,
  }),
}));

vi.mock('@/platform/api/platformClient', () => ({
  platformFetchResult: (...args: unknown[]) => mocks.fetch(...args),
}));

function member(overrides: Partial<Profile> = {}): Profile {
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

describe('TermsUpdateBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profile = member();
    mocks.isAnonymous = false;
    mocks.impersonating = false;
    mocks.settled = true;
    mocks.version = '2026-11-01';
    mocks.fetch.mockResolvedValue({ ok: true, status: 200, data: { version: '2026-11-01' } });
  });
  afterEach(() => cleanup());

  it('asks a member who never recorded an acceptance (OAuth sign-up) to accept', () => {
    render(<TermsUpdateBanner />);
    expect(screen.getByText(/have changed/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Read the terms' })).toBeTruthy();
  });

  it('asks again when the published version moved past the accepted one', () => {
    mocks.profile = member({ terms_version: '2026-08-05' });
    render(<TermsUpdateBanner />);
    expect(screen.getByRole('button', { name: 'I agree' })).toBeTruthy();
  });

  it('stays away when current, signed out, impersonating, unstamped, or still loading', () => {
    mocks.profile = member({ terms_version: '2026-11-01' });
    const { container, rerender } = render(<TermsUpdateBanner />);
    expect(container.textContent).toBe('');

    mocks.profile = member();
    mocks.impersonating = true;
    rerender(<TermsUpdateBanner />);
    expect(container.textContent).toBe('');

    mocks.impersonating = false;
    mocks.isAnonymous = true;
    rerender(<TermsUpdateBanner />);
    expect(container.textContent).toBe('');

    mocks.isAnonymous = false;
    mocks.version = undefined;
    rerender(<TermsUpdateBanner />);
    expect(container.textContent).toBe('');

    mocks.version = '2026-11-01';
    mocks.settled = false;
    rerender(<TermsUpdateBanner />);
    expect(container.textContent).toBe('');
  });

  it('records the acceptance, hides, and re-reads the profile', async () => {
    render(<TermsUpdateBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'I agree' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'I agree' })).toBeNull());
    expect(mocks.fetch).toHaveBeenCalledWith(
      '/api/profile/terms-acceptance',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ surface: 'profile', accept: true }),
      }),
    );
    expect(mocks.refreshProfile).toHaveBeenCalledTimes(1);
  });

  it('keeps the prompt and says so when the acceptance is not recorded', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    render(<TermsUpdateBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'I agree' }));
    expect(await screen.findByText(/Could not record your answer/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I agree' })).toBeTruthy();
    expect(mocks.refreshProfile).not.toHaveBeenCalled();
  });
});
