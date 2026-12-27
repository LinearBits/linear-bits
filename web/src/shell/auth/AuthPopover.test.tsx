/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listFocusables } from '@linearbits/shared/ui/focusable';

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

const defaultProviders = () => ({
  google: { enabled: true, start_url: '/api/auth/google/start' },
  github: { enabled: true, start_url: '/api/auth/github/start' },
  phone: { enabled: true, channels: ['sms', 'whatsapp'] },
  wallet: { enabled: false },
  signup: { enabled: true },
});

const capabilities = vi.hoisted(() => ({
  providers: {} as Record<string, unknown>,
  providersLoading: false,
  providersError: false,
}));

vi.mock('@/platform/session/authContext', () => {
  const authValue = () => ({
    providers: capabilities.providers,
    providersLoading: capabilities.providersLoading,
    providersError: capabilities.providersError,
    signInWithWallet: vi.fn(async () => ({})),
    authCallbackError: null,
    profile: {
      id: 'profile-1',
      display_name: 'Sam',
      avatar_seed: 'sam',
      email: 'sam@example.com',
      is_anonymous: false,
      xp: 0,
      level: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    isAnonymous: false,
    ...auth,
  });
  return {
    useAuth: authValue,
    useAuthOptional: authValue,
  };
});

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    available: false,
    unlimited: false,
    ready: true,
    balance: 1000,
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterProfile: vi.fn(),
    enterAdmin: vi.fn(),
    enterCanvas: vi.fn(),
    enterPlans: vi.fn(),
    enterInterviews: vi.fn(),
    enterLearn: vi.fn(),
    enterExperiments: vi.fn(),
    enterPricing: vi.fn(),
  }),
  useWorkspaceAppearance: () => ({
    theme: 'light',
    setTheme: vi.fn(),
    palette: 'default',
    setPalette: vi.fn(),
  }),
}));

// The account menu paints the nav registry; this file is about the auth panels,
// so the registry is stubbed to a known two-row map.
vi.mock('@/shell/navRegistryContext', () => ({
  useNavRegistry: () => ({
    primary: [
      {
        id: 'my-learning',
        label: 'My Learning',
        icon: () => null,
        active: false,
        onSelect: vi.fn(),
      },
    ],
    sidebar: [],
    groups: [
      {
        id: 'account',
        label: 'Account',
        items: [
          { id: 'profile', label: 'Profile', icon: () => null, active: false, onSelect: vi.fn() },
        ],
      },
    ],
  }),
}));

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => !flagsOff.has(key),
  // Re-exported by `FeatureGate` and read by the interview toolkit; stubbing
  // only `useFeatureFlag` left the gate undefined.
  useFeatureGate: () => () => true,
}));

vi.mock('@linearbits/shared/api/productApps', () => ({
  otherProductApps: () => [
    {
      id: 'jobs',
      label: 'Linear Jobs',
      blurb: 'Job board',
      homePath: '/',
      url: () => 'https://jobs.test/',
    },
    {
      id: 'games',
      label: 'Games',
      blurb: 'Arcade',
      homePath: '/games',
      url: () => 'https://games.test/games',
    },
  ],
}));

vi.mock('@linearbits/shared/api/appLinks', () => ({
  appendFromParam: (url: string) => url,
}));

vi.mock('@/surfaces/career/interview/useInterviewToolkitNavigation', () => ({
  useInterviewToolkitNavigation: () => vi.fn(),
}));

import { AuthPopover, AuthUserMenu } from './AuthPopover';

/** Google leads; GitHub, email/password, phone and wallet sit behind this disclosure. */
function showMoreOptions() {
  fireEvent.click(screen.getByRole('button', { name: 'More sign-in options' }));
}

describe('AuthPopover sign-in methods', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    flagsOff.clear();
    capabilities.providers = defaultProviders();
    capabilities.providersLoading = false;
    capabilities.providersError = false;
    auth.signInPassword.mockResolvedValue({});
    auth.signUpEmail.mockResolvedValue({});
    auth.forgotPassword.mockResolvedValue({});
    auth.startGoogleSignIn.mockReturnValue({});
    auth.startGitHubSignIn.mockReturnValue({});
    auth.startPhoneOtp.mockResolvedValue({ challengeId: 'challenge-1', expiresIn: 300 });
    auth.verifyPhoneOtp.mockResolvedValue({});
  });

  it('lists destinations outside the header and keeps Jobs, Games, and Dev duplicates out', () => {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const anchorRef = { current: anchor };

    render(<AuthUserMenu open onClose={vi.fn()} anchorRef={anchorRef} />);

    // Learn's app switcher is learning-only.
    expect(screen.queryByRole('link', { name: 'Linear Jobs' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Games' })).toBeNull();
    // Header destinations stay in the header; account destinations remain here.
    expect(screen.queryByRole('button', { name: 'My Learning' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Profile' })).toBeTruthy();
    // Collaboration board / interview toolkit entries live in the Dev header dropdown, not the Profile menu.
    expect(screen.queryByRole('button', { name: 'Collaboration board' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Practice' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'My interviews' })).toBeNull();
    expect(document.querySelector('.account-menu')).toBeTruthy();
  });

  it('links a verified WhatsApp number from the signed-in account menu', async () => {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const anchorRef = { current: anchor };

    render(<AuthUserMenu open onClose={vi.fn()} anchorRef={anchorRef} />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign-in methods' }));
    fireEvent.click(screen.getByRole('button', { name: 'Connect phone number' }));
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+1.555.123.4567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    await waitFor(() =>
      expect(auth.startPhoneOtp).toHaveBeenCalledWith('+15551234567', 'whatsapp'),
    );
    // The code field appears a render after the request resolves, so wait for the
    // field itself rather than assuming the call and the re-render land together.
    await screen.findByLabelText('Verification code');
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    await waitFor(() => expect(auth.startPhoneOtp).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send a new code' }).hasAttribute('disabled')).toBe(
        false,
      ),
    );
    fireEvent.change(screen.getByLabelText('Verification code'), {
      target: { value: '1234567890' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and connect' }));

    await waitFor(() =>
      expect(auth.verifyPhoneOtp).toHaveBeenCalledWith('challenge-1', '1234567890'),
    );
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Phone number connected'),
    );
  });

  it('accepts a username for password login and exposes Google/GitHub sign-in', async () => {
    const onOpenChange = vi.fn();
    render(<AuthPopover open onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(auth.startGoogleSignIn).toHaveBeenCalledTimes(1);
    showMoreOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with GitHub' }));
    expect(auth.startGitHubSignIn).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Email or username'), { target: { value: 'sam' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.submit(screen.getByLabelText('Email or username').closest('form')!);

    await waitFor(() => expect(auth.signInPassword).toHaveBeenCalledWith('sam', 'secret'));
    // The host's session state has not re-rendered yet, so the result says so.
    expect(onOpenChange).toHaveBeenCalledWith(false, { signedIn: true });
  });

  it('keeps the sign-in form open and shows a failed request', async () => {
    auth.signInPassword.mockRejectedValueOnce(new Error('Network error — check your connection'));
    const onOpenChange = vi.fn();
    render(<AuthPopover open onOpenChange={onOpenChange} />);
    showMoreOptions();

    fireEvent.change(screen.getByLabelText('Email or username'), {
      target: { value: 'sam@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.submit(screen.getByLabelText('Email or username').closest('form')!);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Network error — check your connection',
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('moves keyboard focus and the selected account tab together', () => {
    render(<AuthPopover open onOpenChange={vi.fn()} />);
    showMoreOptions();
    const login = screen.getByRole('tab', { name: 'Sign in' });
    const signup = screen.getByRole('tab', { name: 'Sign up' });
    expect(login.tabIndex).toBe(0);
    expect(signup.tabIndex).toBe(-1);
    login.focus();
    fireEvent.keyDown(login, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(signup);
    expect(signup.getAttribute('aria-selected')).toBe('true');
    expect(login.tabIndex).toBe(-1);
    fireEvent.keyDown(signup, { key: 'Home' });
    expect(document.activeElement).toBe(login);
    expect(login.tabIndex).toBe(0);
  });

  it('calls the same action "Sign in" on the tab and the submit button', () => {
    // The button that opens this popover, its busy state, and the footer link all
    // say "Sign in"; the tab and submit used to say "Log in" for the same action.
    render(<AuthPopover open onOpenChange={vi.fn()} />);
    showMoreOptions();

    expect(screen.getByRole('tab', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByText('Log in')).toBeNull();
  });

  it('wraps Tab at the panel edges on the shared tab-stop list', () => {
    render(<AuthPopover open initialTab="signup" onOpenChange={vi.fn()} />);
    showMoreOptions();
    const panel = screen.getByRole('dialog');
    const stops = listFocusables(panel);
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    // The legal links are tab stops too; the old button/input list skipped them.
    expect(stops.some((stop) => stop.tagName === 'A')).toBe(true);

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('leads with one Google button and folds every other method away', () => {
    render(<AuthPopover open initialTab="signup" onOpenChange={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Create your free account' })).toBeTruthy();
    expect(screen.getByText('Free to start. No card needed.')).toBeTruthy();
    const google = screen.getByRole('button', { name: 'Continue with Google' });
    expect(document.activeElement).toBe(google);
    // Terms and Privacy are one line under the button, not a checkbox.
    expect(screen.getByRole('link', { name: 'Terms' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue with GitHub' })).toBeNull();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Sign up' })).toBeNull();

    const toggle = screen.getByRole('button', { name: 'More sign-in options' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    // No dangling reference while the region does not exist.
    expect(toggle.hasAttribute('aria-controls')).toBe(false);
    toggle.focus();
    fireEvent.click(toggle);
    const hide = screen.getByRole('button', { name: 'Hide other options' });
    expect(hide.getAttribute('aria-expanded')).toBe('true');
    const region = document.getElementById(hide.getAttribute('aria-controls') ?? '');
    expect(region).toBeTruthy();
    const github = screen.getByRole('button', { name: 'Continue with GitHub' });
    expect(region?.contains(github)).toBe(true);
    expect(screen.getByRole('tab', { name: 'Sign up' }).getAttribute('aria-selected')).toBe('true');
    // Disclosure pattern: focus stays on the toggle; the options follow it in
    // tab order, GitHub first, instead of focus jumping past them.
    expect(document.activeElement).toBe(hide);
    const stops = listFocusables(screen.getByRole('dialog'));
    expect(stops[stops.indexOf(hide) + 1]).toBe(github);

    fireEvent.click(hide);
    expect(screen.queryByLabelText('Display name')).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'More sign-in options' }),
    );
  });

  it('reopens folded with focus on Google after the options were expanded', () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(<AuthPopover open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'More sign-in options' }));
    expect(screen.getByLabelText('Email or username')).toBeTruthy();

    rerender(<AuthPopover open={false} onOpenChange={onOpenChange} />);
    rerender(<AuthPopover open onOpenChange={onOpenChange} />);

    expect(screen.queryByLabelText('Email or username')).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Continue with Google' }),
    );
  });

  it('opens straight on the form when Google sign-in is off', () => {
    capabilities.providers = { ...defaultProviders(), google: { enabled: false, start_url: '' } };
    render(<AuthPopover open onOpenChange={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'More sign-in options' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue with GitHub' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Email or username'));
  });

  it('holds the Google button while sign-in options load instead of flashing the form', () => {
    capabilities.providersLoading = true;
    render(<AuthPopover open onOpenChange={vi.fn()} />);

    const google = screen.getByRole('button', { name: 'Continue with Google' });
    // aria-disabled rather than disabled, so it can hold the dialog's focus.
    expect(google.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(google);
    fireEvent.click(google);
    expect(auth.startGoogleSignIn).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Email or username')).toBeNull();
  });

  it('moves focus to the form when options load and Google turns out to be off', () => {
    capabilities.providersLoading = true;
    const { rerender } = render(<AuthPopover open onOpenChange={vi.fn()} />);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Continue with Google' }),
    );

    capabilities.providersLoading = false;
    capabilities.providers = { ...defaultProviders(), google: { enabled: false, start_url: '' } };
    rerender(<AuthPopover open onOpenChange={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Email or username'));
  });

  it('opens on sign in when signup is known to be disabled', () => {
    capabilities.providers = {
      ...defaultProviders(),
      signup: { enabled: false },
    };

    render(<AuthPopover open initialTab="signup" onOpenChange={vi.fn()} />);
    showMoreOptions();

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    expect(screen.getByLabelText('Email or username')).toBeTruthy();
    expect(screen.queryByLabelText('Display name')).toBeNull();
  });

  it('says sign-ups are paused and keeps sign-in while the signups switch is off', () => {
    flagsOff.add('signups');
    render(<AuthPopover open initialTab="signup" onOpenChange={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    expect(screen.getByTestId('auth-signups-paused-notice').textContent).toContain(
      'New accounts are paused',
    );
    showMoreOptions();
    expect(screen.getByLabelText('Email or username')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Sign up' })).toBeNull();
    expect(screen.queryByLabelText('Display name')).toBeNull();
  });

  it('offers sign-up with no paused notice while the signups switch is on', () => {
    render(<AuthPopover open initialTab="signup" onOpenChange={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Create your free account' })).toBeTruthy();
    expect(screen.queryByTestId('auth-signups-paused-notice')).toBeNull();
  });

  it('moves a requested signup tab to sign in when capabilities finish loading', async () => {
    capabilities.providers = {
      ...defaultProviders(),
      signup: { enabled: false },
    };
    capabilities.providersLoading = true;
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <AuthPopover open initialTab="signup" onOpenChange={onOpenChange} />,
    );

    expect(screen.getByRole('heading', { name: 'Create your free account' })).toBeTruthy();

    capabilities.providersLoading = false;
    rerender(<AuthPopover open initialTab="signup" onOpenChange={onOpenChange} />);

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy());
    expect(screen.queryByLabelText('Display name')).toBeNull();
  });

  it('keeps an open login form on sign in when signup is requested but disabled', () => {
    capabilities.providers = {
      ...defaultProviders(),
      signup: { enabled: false },
    };
    const onOpenChange = vi.fn();
    const { rerender } = render(<AuthPopover open onOpenChange={onOpenChange} />);

    rerender(<AuthPopover open initialTab="signup" onOpenChange={onOpenChange} />);

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    expect(screen.queryByLabelText('Display name')).toBeNull();
  });

  it('describes a capabilities outage as an outage, not policy', () => {
    capabilities.providers = {
      google: { enabled: false, start_url: '' },
      github: { enabled: false, start_url: '' },
      phone: { enabled: false, channels: [] },
      wallet: { enabled: false },
      signup: { enabled: false },
    };
    capabilities.providersError = true;

    render(<AuthPopover open onOpenChange={vi.fn()} />);

    expect(screen.getByTestId('auth-providers-error-notice')).toBeTruthy();
  });

  it('requests and verifies a WhatsApp code', async () => {
    render(<AuthPopover open onOpenChange={vi.fn()} />);

    showMoreOptions();
    fireEvent.click(screen.getByRole('tab', { name: 'Phone' }));
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+1.555.123.4567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    await waitFor(() =>
      expect(auth.startPhoneOtp).toHaveBeenCalledWith('+15551234567', 'whatsapp'),
    );
    fireEvent.change(await screen.findByLabelText('Verification code'), {
      target: { value: '1234567890' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and sign in' }));

    await waitFor(() =>
      expect(auth.verifyPhoneOtp).toHaveBeenCalledWith('challenge-1', '1234567890'),
    );
  });

  it('auto-submits a six-digit code with the digits just typed', async () => {
    render(<AuthPopover open onOpenChange={vi.fn()} />);

    showMoreOptions();
    fireEvent.click(screen.getByRole('tab', { name: 'Phone' }));
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+15551234567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    const code = await screen.findByLabelText('Verification code');

    fireEvent.change(code, { target: { value: '12345' } });
    fireEvent.change(code, { target: { value: '123456' } });

    await waitFor(() => expect(auth.verifyPhoneOtp).toHaveBeenCalledWith('challenge-1', '123456'));
    expect(auth.verifyPhoneOtp).toHaveBeenCalledTimes(1);
  });

  it('sends a new code without going back to the number', async () => {
    render(<AuthPopover open onOpenChange={vi.fn()} />);
    showMoreOptions();
    fireEvent.click(screen.getByRole('tab', { name: 'Phone' }));
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+15551234567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    const code = await screen.findByLabelText('Verification code');
    fireEvent.change(code, { target: { value: '1234' } });

    auth.startPhoneOtp.mockResolvedValue({ challengeId: 'challenge-2', expiresIn: 300 });
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    await waitFor(() => expect((code as HTMLInputElement).value).toBe(''));
    fireEvent.change(code, { target: { value: '654321' } });
    await waitFor(() => expect(auth.verifyPhoneOtp).toHaveBeenCalledWith('challenge-2', '654321'));
  });

  it('does not verify the code twice when Enter beats the auto-submit', async () => {
    let finishVerify: (value: object) => void = () => {};
    auth.verifyPhoneOtp.mockReturnValue(
      new Promise((resolve) => {
        finishVerify = resolve;
      }),
    );
    render(<AuthPopover open onOpenChange={vi.fn()} />);

    showMoreOptions();
    fireEvent.click(screen.getByRole('tab', { name: 'Phone' }));
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+15551234567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    const code = await screen.findByLabelText('Verification code');

    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.submit(code.closest('form')!);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80));
    });
    finishVerify({});

    await waitFor(() => expect(auth.verifyPhoneOtp).toHaveBeenCalledTimes(1));
  });
});
