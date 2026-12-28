/**
 * @vitest-environment happy-dom
 *
 * The activation page under the real AuthProvider. The sibling suite hoists one
 * stable `refreshProfile` mock, so the callback's identity never changes there;
 * the real provider hands out a no-op until `/api/auth/me` settles and a
 * different function afterwards. A cold load that mounts the page inside that
 * window used to POST the single-use token a second time and report a
 * successful activation as "That link didn't work".
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  activate: vi.fn(),
  /** Resolves `/api/auth/me`; the provider stays unconfigured until it does. */
  releaseMe: () => {},
  mePending: Promise.resolve(),
}));

vi.mock('@/platform/api/platformClient', () => ({
  platformAuthRequest: vi.fn(),
  platformFetch: vi.fn(),
  platformFetchResult: async (path: string) => {
    if (path === '/api/auth/me') {
      await platform.mePending;
      return {
        ok: true,
        status: 200,
        data: {
          id: 'profile-1',
          is_anonymous: false,
          display_name: 'Sam',
          avatar_seed: 'sam',
          personal_room_code: 'ROOM1',
        },
      };
    }
    return { ok: true, status: 200, data: { google: { enabled: false, start_url: '' } } };
  },
  isPlatformConfigured: () => true,
  setPlatformFetchAudience: vi.fn(),
  withUnsentSyncWriteStash: async <T,>(work: () => Promise<T>) => work(),
}));

vi.mock('@/lib/network/apiServer', () => ({
  apiServerHttpBase: () => 'https://api.linear.test',
}));

vi.mock('@/platform/api/profileApi', () => ({
  updateProfile: vi.fn(),
}));

vi.mock('@/lib/network/useBackendStatus', () => ({
  useBackendStatus: () => ({
    health: 'ok',
    since: 0,
    failedProbes: 0,
    checking: false,
    lastError: null,
  }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  EntitlementsProvider: ({ children }: { children: ReactNode }) => children,
  useOptionalEntitlements: () => null,
}));

vi.mock('@linearbits/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared')>()),
  platformAuthRequest: (...args: unknown[]) => platform.activate(...args),
}));

vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => ({ goHome: vi.fn() }) }));

import { ActivateAccountPage } from './ActivateAccountPage';
import { AuthProvider } from './AuthProvider';

const activations = () =>
  platform.activate.mock.calls.filter(([path]) => path === '/api/auth/activate').length;

describe('ActivateAccountPage under the real AuthProvider on a cold load', () => {
  beforeEach(() => {
    platform.mePending = new Promise<void>((resolve) => {
      platform.releaseMe = resolve;
    });
    platform.activate.mockReset();
    // Single use, exactly like POST /api/auth/activate server-side.
    platform.activate
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ok: true, email: 'sam@example.com' },
      })
      .mockResolvedValue({
        ok: false,
        status: 400,
        error: 'This activation link is no longer valid. Request a new one and we will email it.',
      });
    window.history.replaceState(null, '', '/activate?token=one-time-token');
  });

  it('POSTs the one-time token once and still shows success after the session settles', async () => {
    render(
      <AuthProvider>
        <ActivateAccountPage />
      </AuthProvider>,
    );
    // The page mounts and activates while the provider is still unconfigured.
    await waitFor(() => expect(activations()).toBe(1));
    expect(await screen.findByRole('heading', { name: /all set/i })).toBeTruthy();

    // `/api/auth/me` settles: the provider is configured and refreshProfile is a new function.
    await act(async () => {
      platform.releaseMe();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(activations()).toBe(1);
    expect(screen.getByRole('heading', { name: /all set/i })).toBeTruthy();
    expect(screen.queryByText(/didn.t work/i)).toBeNull();
  });
});
