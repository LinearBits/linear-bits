/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { AuthProvider } from './AuthProvider';
import { useAuth } from '@/platform/session/authContext';

vi.mock('@/platform/api/platformClient', () => ({
  platformAuthRequest: vi.fn(),
  platformFetch: vi.fn(async (path: string) => {
    if (path === '/api/auth/providers') {
      return {
        google: { enabled: false, start_url: '' },
        github: { enabled: false, start_url: '' },
        phone: { enabled: false, channels: [] },
        wallet: { enabled: false },
      };
    }
    if (path === '/api/auth/me') return null;
    return null;
  }),
  platformFetchResult: async () => ({ ok: true, status: 200, data: null }),
  isPlatformConfigured: async () => true,
  setPlatformFetchAudience: vi.fn(),
  withUnsentSyncWriteStash: async <T,>(work: () => Promise<T>) => work(),
}));

vi.mock('@/lib/network/apiServer', () => ({
  apiServerHttpBase: () => 'https://api.linear.test',
}));

vi.mock('@/platform/api/profileApi', () => ({
  updateProfile: vi.fn(),
}));

vi.mock('@linearbits/shared/api/walletAuthApi', () => ({
  signInWithEthereum: vi.fn(),
}));

vi.mock('@linearbits/shared/billing/api', () => ({
  fetchBillingCatalog: async () => null,
  fetchBillingMe: async () => null,
}));

function Probe() {
  const auth = useAuth();
  const entitlements = useOptionalEntitlements();
  return (
    <>
      <output data-testid="auth">{auth ? 'yes' : 'no'}</output>
      <output data-testid="entitlements">{entitlements ? 'yes' : 'no'}</output>
    </>
  );
}

describe('AuthProvider context wiring', () => {
  it('exposes AuthContext and mounts EntitlementsProvider for children', () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('auth').textContent).toBe('yes');
    expect(screen.getByTestId('entitlements').textContent).toBe('yes');
  });
});
