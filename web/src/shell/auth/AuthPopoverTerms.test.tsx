/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  signInPassword: vi.fn(),
  signUpEmail: vi.fn(),
  forgotPassword: vi.fn(),
  startGoogleSignIn: vi.fn(),
  startGitHubSignIn: vi.fn(),
  startPhoneOtp: vi.fn(),
  verifyPhoneOtp: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => {
  const authValue = () => ({
    providers: {
      google: { enabled: false },
      github: { enabled: false },
      phone: { enabled: false, channels: [] },
      wallet: { enabled: false },
      signup: { enabled: true },
    },
    providersLoading: false,
    providersError: false,
    signInWithWallet: vi.fn(async () => ({})),
    authCallbackError: null,
    profile: null,
    isAnonymous: true,
    ...auth,
  });
  return { useAuth: authValue, useAuthOptional: authValue };
});
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ route: 'home', goHome: vi.fn() }),
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
}));
vi.mock('@/shell/navRegistryContext', () => ({
  useNavRegistryOptional: () => null,
}));

import { AuthPopover } from './AuthPopover';

function fillSignup() {
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Sam' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sam@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'long-enough-password' },
  });
}

describe('sign-up terms acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.signUpEmail.mockResolvedValue({});
  });

  it('keeps Create account disabled until the terms box is ticked, then sends the acceptance', async () => {
    render(<AuthPopover open initialTab="signup" onOpenChange={vi.fn()} />);
    fillSignup();
    const submit = screen.getByRole('button', { name: 'Create account' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    const checkbox = screen.getByRole('checkbox', { name: /I agree to the/ });
    expect(checkbox.closest('form')).toBe(submit.closest('form'));
    expect(
      checkbox.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(checkbox.closest('label')?.querySelector('a[href="/terms"]')).toBeTruthy();
    expect(checkbox.closest('label')?.querySelector('a[href="/privacy"]')).toBeTruthy();
    fireEvent.click(checkbox);
    expect((submit as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(submit);
    await waitFor(() => expect(auth.signUpEmail).toHaveBeenCalledTimes(1));
    expect(auth.signUpEmail).toHaveBeenCalledWith(
      'sam@example.com',
      'long-enough-password',
      'Sam',
      undefined,
      { acceptTerms: true },
    );
  });

  it('does not show the box on the sign-in tab', () => {
    render(<AuthPopover open initialTab="login" onOpenChange={vi.fn()} />);
    expect(screen.queryByRole('checkbox', { name: /I agree to the/ })).toBeNull();
  });
});
