import { describe, expect, it, vi } from 'vitest';
import { createAuthPopoverHandlers, type AuthPopoverHandlerDeps } from './authPopoverHandlers';
import { authStrings as s } from './strings';

function noopSetter() {
  return vi.fn();
}

function baseDeps(overrides: Partial<AuthPopoverHandlerDeps> = {}): AuthPopoverHandlerDeps {
  return {
    tab: 'login',
    loginMethod: 'password',
    credential: 'you@example.com',
    password: 'password123',
    displayName: '',
    username: '',
    phoneChannel: 'sms',
    otpCode: '',
    otpChallenge: null,
    normalizedPhone: '',
    requiresEmail: true,
    onOpenChange: vi.fn(),
    setTab: noopSetter(),
    setLoginMethod: noopSetter(),
    setError: noopSetter(),
    setCredentialTouched: noopSetter(),
    setUsernameTouched: noopSetter(),
    setForgotSent: noopSetter(),
    setOtpChallenge: noopSetter(),
    setOtpCode: noopSetter(),
    setBusy: noopSetter(),
    setPhone: noopSetter(),
    setCredential: noopSetter(),
    setPassword: noopSetter(),
    setDisplayName: noopSetter(),
    setUsername: noopSetter(),
    startGoogleSignIn: vi.fn(() => ({})),
    startGitHubSignIn: vi.fn(() => ({})),
    signInWithWallet: vi.fn(async () => ({})),
    startPhoneOtp: vi.fn(async () => ({})),
    verifyPhoneOtp: vi.fn(async () => ({})),
    forgotPassword: vi.fn(async () => ({})),
    signInPassword: vi.fn(async () => ({})),
    signUpEmail: vi.fn(async () => ({})),
    ...overrides,
  };
}

describe('createAuthPopoverHandlers', () => {
  it('signs in with password on a valid login submit', async () => {
    const signInPassword = vi.fn(async () => ({}));
    const onOpenChange = vi.fn();
    const setCredential = vi.fn();
    const setPassword = vi.fn();
    const setBusy = vi.fn();
    const deps = baseDeps({
      signInPassword,
      onOpenChange,
      setCredential,
      setPassword,
      setBusy,
    });
    const { submit } = createAuthPopoverHandlers(deps);

    await submit();

    expect(signInPassword).toHaveBeenCalledWith('you@example.com', 'password123');
    expect(onOpenChange).toHaveBeenCalledWith(false, { signedIn: true });
    expect(setCredential).toHaveBeenCalledWith('');
    expect(setPassword).toHaveBeenCalledWith('');
    expect(setBusy).toHaveBeenCalledWith(true);
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it('closes the panel after a successful wallet sign-in', async () => {
    const onOpenChange = vi.fn();
    const signInWithWallet = vi.fn(async () => ({}));
    const { continueWithWallet } = createAuthPopoverHandlers(
      baseDeps({ onOpenChange, signInWithWallet }),
    );

    await continueWithWallet();

    expect(signInWithWallet).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenCalledWith(false, { signedIn: true });
  });

  it('surfaces invalid email before calling auth APIs', async () => {
    const setError = vi.fn();
    const signInPassword = vi.fn(async () => ({}));
    const deps = baseDeps({
      credential: 'not-an-email',
      setError,
      signInPassword,
    });
    const { submit } = createAuthPopoverHandlers(deps);

    await submit();

    expect(setError).toHaveBeenCalledWith(s.invalidEmail);
    expect(signInPassword).not.toHaveBeenCalled();
  });

  it('shows a failed password request and releases the submit state', async () => {
    const setError = vi.fn();
    const setBusy = vi.fn();
    const onOpenChange = vi.fn();
    const { submit } = createAuthPopoverHandlers(
      baseDeps({
        setError,
        setBusy,
        onOpenChange,
        signInPassword: vi.fn(async () => {
          throw new Error('Network error — check your connection');
        }),
      }),
    );

    await submit();

    expect(setError).toHaveBeenLastCalledWith('Network error — check your connection');
    expect(setBusy).toHaveBeenLastCalledWith(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('shows a failed phone request and releases the submit state', async () => {
    const setError = vi.fn();
    const setBusy = vi.fn();
    const { submit } = createAuthPopoverHandlers(
      baseDeps({
        loginMethod: 'phone',
        normalizedPhone: '+15551234567',
        setError,
        setBusy,
        startPhoneOtp: vi.fn(async () => {
          throw new Error('unexpected failure');
        }),
      }),
    );

    await submit();

    expect(setError).toHaveBeenLastCalledWith('Something went wrong. Please try again.');
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it('shows a failed wallet request and keeps the panel open', async () => {
    const setError = vi.fn();
    const setBusy = vi.fn();
    const onOpenChange = vi.fn();
    const { continueWithWallet } = createAuthPopoverHandlers(
      baseDeps({
        setError,
        setBusy,
        onOpenChange,
        signInWithWallet: vi.fn(async () => {
          throw new Error('unexpected failure');
        }),
      }),
    );

    await continueWithWallet();

    expect(setError).toHaveBeenLastCalledWith('Something went wrong. Please try again.');
    expect(setBusy).toHaveBeenLastCalledWith(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('shows a provider launch failure', () => {
    const setError = vi.fn();
    const { continueWithGoogle } = createAuthPopoverHandlers(
      baseDeps({
        setError,
        startGoogleSignIn: vi.fn(() => {
          throw new Error('unexpected failure');
        }),
      }),
    );

    continueWithGoogle();

    expect(setError).toHaveBeenLastCalledWith('Something went wrong. Please try again.');
  });
});
