/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import {
  BookOpenIcon,
  HelpCircleIcon,
  InfoIcon,
  LibraryIcon,
  TagsIcon,
  UserIcon,
} from 'lucide-react';

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  updateMyProfile: vi.fn(async () => ({})),
  enterPricing: vi.fn(),
  enterAbout: vi.fn(),
  setTheme: vi.fn(),
  setPalette: vi.fn(),
  setContrast: vi.fn(),
  featureFlags: { learn: false, billing: true },
  compactHeader: false,
  isAdmin: false,
  meError: false,
  meHidden: false,
  planUnread: false,
  planId: 'free' as string,
  subscriptionStatus: 'none' as string,
  periodEnd: null as string | null,
}));

vi.mock('@/platform/session/authContext', () => {
  const auth = () => ({
    profile: {
      id: 'user-1',
      display_name: 'Sam',
      avatar_seed: 'sam-seed',
      email: 'sam@example.com',
      is_anonymous: false,
      is_admin: mocks.isAdmin,
      plan_id: mocks.planId,
      subscription_status: mocks.subscriptionStatus,
      current_period_end: mocks.periodEnd,
    },
    signOut: mocks.signOut,
    updateMyProfile: mocks.updateMyProfile,
    isAnonymous: false,
    impersonating: false,
    providers: {
      google: { enabled: false, start_url: '' },
      github: { enabled: false, start_url: '' },
      phone: { enabled: false, channels: [] },
      wallet: { enabled: false },
    },
    authCallbackError: null,
    startGoogleSignIn: vi.fn(),
    startGitHubSignIn: vi.fn(),
    startPhoneOtp: vi.fn(),
    verifyPhoneOtp: vi.fn(),
  });
  return {
    useAuth: vi.fn(auth),
    useAuthOptional: vi.fn(auth),
  };
});

const tokens = vi.hoisted(() => ({
  available: false,
  unlimited: false,
  ready: true,
  balance: 1000,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceAppearance: () => ({
    theme: 'light',
    setTheme: mocks.setTheme,
    palette: 'default',
    setPalette: mocks.setPalette,
    contrast: 'standard',
    setContrast: mocks.setContrast,
  }),
  useWorkspaceNavigation: () => ({ enterPricing: mocks.enterPricing }),
}));

vi.mock('@/shell/AppHeaderContext', () => ({
  COMPACT_HEADER_PRIMARY_IDS: new Set(['courses', 'plans', 'memory-language', 'memory-rooms']),
  useHeaderSmallScreen: () => mocks.compactHeader,
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => tokens,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    meError: mocks.meError,
    meHidden: mocks.meHidden,
    isAdmin: mocks.isAdmin,
    me: mocks.planUnread ? null : { is_admin: mocks.isAdmin },
  }),
}));

const navItem = (id: string, label: string, icon: typeof LibraryIcon, onSelect = vi.fn()) => ({
  id,
  label,
  icon,
  active: false,
  onSelect,
});

vi.mock('@/shell/navRegistryContext', () => ({
  useNavRegistry: () => ({
    primary: [
      // The header's split pill: Problems lives in its menu, not as a pill.
      {
        ...navItem('courses', 'Courses', LibraryIcon),
        menu: [
          { ...navItem('course-map', 'Courses', LibraryIcon), sameAsParent: true },
          navItem('library', 'Problems', LibraryIcon),
        ],
      },
      navItem('my-learning', 'My Learning', LibraryIcon),
    ],
    sidebar: [],
    groups: [
      { id: 'practice', label: 'Practice', items: [navItem('scenes', 'Scene Book', BookOpenIcon)] },
      {
        id: 'account',
        label: 'Account',
        items: [
          navItem('profile', 'Profile', UserIcon),
          ...(mocks.featureFlags.billing
            ? [navItem('pricing', 'Pricing', TagsIcon, mocks.enterPricing)]
            : []),
        ],
      },
      {
        id: 'support',
        label: 'Help & support',
        items: [
          navItem('about', 'About', InfoIcon, mocks.enterAbout),
          navItem('shortcuts', 'Keyboard shortcuts', HelpCircleIcon),
        ],
      },
    ],
  }),
}));

vi.mock('@/surfaces/career/interview/useInterviewToolkitNavigation', () => ({
  useInterviewToolkitNavigation: () => vi.fn(),
}));

const flagValue = (flag: string) =>
  mocks.featureFlags[flag as keyof typeof mocks.featureFlags] ?? false;

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (flag: string) => flagValue(flag),
  // `FeatureGate` re-exports this from here, and the interview toolkit reads it
  // to decide which tiles this visitor may open. Stubbing only `useFeatureFlag`
  // left it undefined. Same flag map, so the two can never disagree.
  useFeatureGate: () => (flags: readonly string[]) => flags.every(flagValue),
}));

import { AuthUserMenu } from './AuthUserMenu';
import { useAuth } from '@/platform/session/authContext';
import { setHeaderNavHidden, setHeaderThemeHidden } from '@/lib/chrome/unifiedRail';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { resolveProfileOriginMode } from '@/lib/navigation/productMode';

function renderMenu(open: boolean, props: Partial<Parameters<typeof AuthUserMenu>[0]> = {}) {
  const anchorRef = createRef<HTMLElement>();
  return render(<AuthUserMenu open={open} onClose={() => {}} anchorRef={anchorRef} {...props} />);
}

function openSubmenu(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('AuthUserMenu account destinations', () => {
  beforeEach(() => {
    mocks.enterPricing.mockClear();
    mocks.enterAbout.mockClear();
    mocks.featureFlags.billing = true;
    mocks.compactHeader = false;
    tokens.available = false;
    tokens.unlimited = false;
    tokens.ready = true;
    mocks.isAdmin = false;
    mocks.meError = false;
    mocks.meHidden = false;
    mocks.planUnread = false;
    mocks.planId = 'free';
    mocks.subscriptionStatus = 'none';
    mocks.periodEnd = null;
  });

  it('shows Free after a Pro subscription ends', () => {
    mocks.planId = 'pro';
    mocks.subscriptionStatus = 'canceled';
    renderMenu(true);
    expect(screen.getByTestId('account-subscription-pill').textContent).toContain('Free');
  });

  it('labels an active Starter subscription as Starter', () => {
    mocks.planId = 'starter';
    mocks.subscriptionStatus = 'active';
    renderMenu(true);
    expect(screen.getByTestId('account-subscription-pill').textContent).toContain('Starter');
  });

  it('does not infer Pro from an unlimited token balance', () => {
    tokens.unlimited = true;
    renderMenu(true);
    expect(screen.getByTestId('account-subscription-pill').textContent).toContain('Free');
  });

  it('keeps Become Pro during a token refresh that still has a balance', () => {
    tokens.available = true;
    tokens.ready = false;
    renderMenu(true);
    expect(screen.getByRole('button', { name: 'Become Pro' })).toBeTruthy();
  });

  it('hides Become Pro while the plan has not loaded', () => {
    tokens.available = true;
    mocks.planUnread = true;
    renderMenu(true);
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
  });

  it('says plan details are hidden while viewing as another user', () => {
    tokens.available = true;
    mocks.meHidden = true;
    mocks.planUnread = true;
    renderMenu(true);
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
    expect(screen.getByText('Plan details are hidden while viewing as this user.')).toBeTruthy();
  });

  it('hides Become Pro while the plan could not be loaded', () => {
    tokens.available = true;
    mocks.meError = true;
    renderMenu(true);
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
  });

  it('offers Become Pro on the identity row for a metered account and omits the duplicate Pricing row', () => {
    tokens.available = true;
    const onClose = vi.fn();
    renderMenu(true, { onClose });
    expect(screen.queryByRole('button', { name: 'Pricing' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(mocks.enterPricing).toHaveBeenCalledOnce();
  });

  it('does not offer Become Pro to a platform admin', () => {
    mocks.isAdmin = true;
    tokens.available = true;
    tokens.unlimited = false;
    renderMenu(true);
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
  });

  it('opens Pricing from the account menu when billing is enabled and Become Pro is not shown', () => {
    renderMenu(true);
    fireEvent.click(screen.getByRole('button', { name: 'Pricing' }));
    expect(mocks.enterPricing).toHaveBeenCalledOnce();
  });

  it('hides Pricing when billing is disabled', () => {
    mocks.featureFlags.billing = false;
    renderMenu(true);
    expect(screen.queryByRole('button', { name: 'Pricing' })).toBeNull();
  });

  it('keeps header destinations out, renders Account rows directly, and groups remaining destinations', () => {
    renderMenu(true);

    expect(screen.queryByRole('button', { name: 'Library' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'My Learning' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Scene Book' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'About' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Profile' })).toBeTruthy();
    for (const label of ['Study tools', 'Account', 'Help']) {
      expect(screen.getByRole('group', { name: label })).toBeTruthy();
    }

    openSubmenu('Study tools');
    expect(screen.getByRole('button', { name: 'Scene Book' })).toBeTruthy();
    openSubmenu('Help');
    fireEvent.click(screen.getByRole('button', { name: 'About' }));
    expect(mocks.enterAbout).toHaveBeenCalledOnce();
  });

  it('keeps the theme control inside the desktop account menu for signed-in users', () => {
    renderMenu(true);
    openSubmenu('Appearance');

    expect(screen.getByRole('button', { name: 'Dark' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: /color-blind palette/i })).toBeTruthy();
  });

  it('keeps compact-header omissions reachable without repeating its shortcuts', () => {
    mocks.compactHeader = true;
    renderMenu(true);
    openSubmenu('Study tools');

    expect(screen.getByRole('button', { name: 'My Learning' })).toBeTruthy();
    // The visible Courses pill already carries both doors.
    expect(screen.queryByRole('button', { name: 'Courses' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Problems' })).toBeNull();
  });

  it('leaves the pages the Tech Prep rail lists to the rail, and keeps the theme here', () => {
    const runtime = createTestRuntime();
    setHeaderNavHidden(true, runtime);
    try {
      const anchorRef = createRef<HTMLElement>();
      render(
        <RuntimeProvider runtime={runtime}>
          <AuthUserMenu open onClose={() => {}} anchorRef={anchorRef} />
        </RuntimeProvider>,
      );
      openSubmenu('Appearance');
      expect(screen.getByRole('button', { name: 'Dark' })).toBeTruthy();
      for (const name of ['My Learning', 'Courses', 'Problems']) {
        expect(screen.queryByRole('button', { name })).toBeNull();
      }
    } finally {
      setHeaderNavHidden(false, runtime);
    }
  });

  it('keeps theme controls in Appearance on Learn workspace routes where header nav stays visible', () => {
    const runtime = createTestRuntime();
    setHeaderThemeHidden(true, runtime);
    try {
      const anchorRef = createRef<HTMLElement>();
      render(
        <RuntimeProvider runtime={runtime}>
          <AuthUserMenu open onClose={() => {}} anchorRef={anchorRef} />
        </RuntimeProvider>,
      );
      openSubmenu('Appearance');
      expect(screen.getByRole('button', { name: 'Dark' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'My Learning' })).toBeNull();
    } finally {
      setHeaderThemeHidden(false, runtime);
    }
  });

  it('keeps theme controls in Appearance (and out of Help) on ERP workspace routes', () => {
    const runtime = createTestRuntime();
    setHeaderThemeHidden(true, runtime);
    window.history.replaceState({}, '', '/erp/workspaces');
    try {
      const anchorRef = createRef<HTMLElement>();
      render(
        <RuntimeProvider runtime={runtime}>
          <AuthUserMenu open onClose={() => {}} anchorRef={anchorRef} />
        </RuntimeProvider>,
      );
      openSubmenu('Help');
      expect(screen.queryByRole('button', { name: 'Dark theme' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Light theme' })).toBeNull();
      openSubmenu('Appearance');
      expect(screen.getByRole('button', { name: 'Dark' })).toBeTruthy();
    } finally {
      window.history.replaceState({}, '', '/');
      setHeaderThemeHidden(false, runtime);
    }
  });

  it('switches to more contrast from the appearance section', () => {
    renderMenu(true);
    openSubmenu('Appearance');
    fireEvent.click(screen.getByRole('switch', { name: 'More contrast' }));
    expect(mocks.setContrast).toHaveBeenCalledWith('more');
  });

  it('offers theme and color-blind palette when the header is compact', () => {
    mocks.compactHeader = true;
    renderMenu(true);
    openSubmenu('Appearance');

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(mocks.setTheme).toHaveBeenCalledWith('dark');

    const paletteSwitch = screen.getByRole('switch', { name: /color-blind palette/i });
    expect(paletteSwitch.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(paletteSwitch);
    expect(mocks.setPalette).toHaveBeenCalledWith('cb');
  });

  it('scopes the account menu to ERP and carries mode=erp to Profile without Learn items', () => {
    window.history.replaceState({}, '', '/erp/workspace');
    sessionStorage.clear();
    mocks.isAdmin = true;
    tokens.available = true;
    try {
      renderMenu(true);
      expect(screen.queryByRole('button', { name: 'Study tools' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Explore' })).toBeNull();
      expect(screen.queryByRole('button', { name: /Become Pro/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Invite friends/ })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Pricing' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Admin console' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Profile' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
      expect(window.location.pathname + window.location.search).toBe('/profile?mode=erp');
      expect(resolveProfileOriginMode('')).toBe('erp');
    } finally {
      window.history.replaceState({}, '', '/');
      sessionStorage.clear();
    }
  });

  it('scopes the account menu to Jobs and carries mode=jobs to Profile without Learn items', () => {
    window.history.replaceState({}, '', '/jobs/pipeline');
    sessionStorage.clear();
    tokens.available = true;
    try {
      renderMenu(true);
      expect(screen.queryByRole('button', { name: 'Study tools' })).toBeNull();
      expect(screen.queryByRole('button', { name: /Become Pro/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Invite friends/ })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Pricing' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Profile' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
      expect(window.location.pathname + window.location.search).toBe('/profile?mode=jobs');
      expect(resolveProfileOriginMode('')).toBe('jobs');
    } finally {
      window.history.replaceState({}, '', '/');
      sessionStorage.clear();
    }
  });

  it('lets a signed-in member pick a system character for their profile image', async () => {
    mocks.updateMyProfile.mockClear();
    renderMenu(true);

    fireEvent.click(screen.getByRole('button', { name: /Change profile image/ }));
    expect(screen.getByRole('dialog', { name: 'Choose your character' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Bitty/ }));

    await waitFor(() => {
      expect(mocks.updateMyProfile).toHaveBeenCalledWith({ avatar_seed: 'bitty' });
    });
    expect(screen.getByRole('dialog', { name: 'Account menu' })).toBeTruthy();
  });

  it('walks rows once the anchored menu is positioned', async () => {
    const anchorRef = createRef<HTMLButtonElement>();
    render(
      <>
        <button tabIndex={0} type="button" ref={anchorRef}>
          Open account
        </button>
        <AuthUserMenu open onClose={() => {}} anchorRef={anchorRef} />
      </>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Account menu' });
    const rows = dialog.querySelectorAll<HTMLElement>('[data-account-menu-item]');
    expect(rows.length).toBeGreaterThan(1);

    // The focus trap opens on the first row, the way a menu is expected to.
    await waitFor(() => expect(document.activeElement).toBe(rows[0]));
    fireEvent.keyDown(dialog, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[1]);
    fireEvent.keyDown(dialog, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(rows[0]);
    fireEvent.keyDown(dialog, { key: 'End' });
    expect(document.activeElement).toBe(rows[rows.length - 1]);
    // Wraps, so the last row is one keypress from the first.
    fireEvent.keyDown(dialog, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[0]);
  });
});

describe('AuthUserMenu for guests', () => {
  beforeEach(() => {
    mocks.featureFlags.billing = true;
    mocks.compactHeader = false;
    vi.mocked(useAuth as any).mockReturnValue({
      profile: null,
      signOut: mocks.signOut,
      updateMyProfile: mocks.updateMyProfile,
      isAnonymous: true,
      impersonating: false,
      providers: {
        google: { enabled: false, start_url: '' },
        github: { enabled: false, start_url: '' },
        phone: { enabled: false, channels: [] },
        wallet: { enabled: false },
      },
      authCallbackError: null,
      startGoogleSignIn: vi.fn(),
      startGitHubSignIn: vi.fn(),
      startPhoneOtp: vi.fn(),
      verifyPhoneOtp: vi.fn(),
    });
  });

  it('offers sign-in and the support map, but no account-only rows', () => {
    const onRequestSignIn = vi.fn();
    const { unmount } = renderMenu(true, { onRequestSignIn });

    expect(screen.queryByRole('button', { name: 'About' })).toBeNull();
    openSubmenu('Help');
    expect(screen.getByRole('button', { name: 'About' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Profile' })).toBeNull();
    expect(screen.queryByRole('button', { name: /sign out/i })).toBeNull();

    expect(screen.getByText(/Every Easy problem and lesson opens without signing in/)).toBeTruthy();
    expect(screen.queryByText(/20 core problems|full library/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onRequestSignIn).toHaveBeenCalledOnce();
    unmount();
  });

  it('uses product-specific guest copy in ERP and Jobs instead of Learn copy', () => {
    try {
      window.history.replaceState({}, '', '/erp/workspace');
      const erp = renderMenu(true);
      expect(screen.getByText(/Sign in to open your company workspaces/)).toBeTruthy();
      expect(screen.queryByText(/Easy problem and lesson/)).toBeNull();
      erp.unmount();

      window.history.replaceState({}, '', '/jobs/search');
      renderMenu(true);
      expect(screen.getByText(/Sign in to track applications, save résumés/)).toBeTruthy();
      expect(screen.queryByText(/Easy problem and lesson/)).toBeNull();
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });
});

describe('AuthUserMenu sign-out failure', () => {
  beforeEach(() => {
    mocks.compactHeader = false;
    mocks.signOut.mockReset();
    mocks.signOut.mockResolvedValue({ error: 'sign-out-failed' });
    vi.mocked(useAuth as any).mockReturnValue({
      profile: {
        id: 'user-1',
        display_name: 'Sam',
        avatar_seed: 'sam-seed',
        is_anonymous: false,
      },
      signOut: mocks.signOut,
      updateMyProfile: mocks.updateMyProfile,
      isAnonymous: false,
      impersonating: false,
      providers: {
        google: { enabled: false, start_url: '' },
        github: { enabled: false, start_url: '' },
        phone: { enabled: false, channels: [] },
        wallet: { enabled: false },
      },
      authCallbackError: null,
      startGoogleSignIn: vi.fn(),
      startGitHubSignIn: vi.fn(),
      startPhoneOtp: vi.fn(),
      verifyPhoneOtp: vi.fn(),
    });
  });

  it('clears a stale sign-out error when the menu is reopened', async () => {
    const { rerender, unmount } = renderMenu(true);

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());

    rerender(<AuthUserMenu open={false} onClose={() => {}} anchorRef={createRef<HTMLElement>()} />);
    rerender(<AuthUserMenu open onClose={() => {}} anchorRef={createRef<HTMLElement>()} />);

    // The previous attempt's alert must not greet the next open — nothing has
    // failed yet this time.
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();
  });

  it('offers to sign out anyway when the pre-logout sync keeps failing', async () => {
    mocks.signOut.mockResolvedValueOnce({ error: 'sign-out-sync-failed' }).mockResolvedValue({});
    const onClose = vi.fn();
    renderMenu(true, { onClose });

    fireEvent.click(screen.getByRole('button', { name: /^sign out$/i }));
    const anyway = await screen.findByRole('button', { name: /sign out anyway/i });
    expect(screen.getByRole('alert').textContent).toContain('next time you sign in');
    await waitFor(() => expect(anyway.hasAttribute('disabled')).toBe(false));

    fireEvent.click(anyway);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.signOut).toHaveBeenLastCalledWith({ force: true });
  });

  it('starts one sign-out however many times the row is clicked', async () => {
    let finish: (value: { error?: string }) => void = () => {};
    mocks.signOut.mockReturnValueOnce(
      new Promise<{ error?: string }>((resolve) => {
        finish = resolve;
      }),
    );
    const onClose = vi.fn();
    renderMenu(true, { onClose });
    const row = screen.getByRole('button', { name: /^sign out$/i });
    fireEvent.click(row);
    fireEvent.click(row);
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(row.hasAttribute('disabled')).toBe(true);

    finish({});
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('does not offer to force a sign-out the server refused', async () => {
    renderMenu(true);
    fireEvent.click(screen.getByRole('button', { name: /^sign out$/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /sign out anyway/i })).toBeNull();
  });

  it('blocks account identity text from session replay', () => {
    renderMenu(true);
    const menu = screen.getByRole('dialog', { name: 'Account menu' });
    expect(menu.classList.contains('ph-no-capture')).toBe(true);
    expect(menu.getAttribute('data-analytics-sensitive')).toBe('true');
  });
});

describe('AuthUserMenu phone linking', () => {
  beforeEach(() => {
    mocks.compactHeader = false;
    vi.mocked(mocks.signOut).mockReset();
  });

  it('handles the full phone linking flow including errors', async () => {
    // Override providers to enable phone linking
    vi.mocked(useAuth as any).mockReturnValue({
      profile: {
        id: 'user-1',
        display_name: 'Sam',
        avatar_seed: 'sam-seed',
        is_anonymous: false,
      },
      signOut: mocks.signOut,
      updateMyProfile: mocks.updateMyProfile,
      isAnonymous: false,
      impersonating: false,
      providers: {
        google: { enabled: false, start_url: '' },
        github: { enabled: false, start_url: '' },
        phone: { enabled: true, channels: ['sms'] },
        wallet: { enabled: false },
      },
      authCallbackError: null,
      startGoogleSignIn: vi.fn(),
      startGitHubSignIn: vi.fn(),
      startPhoneOtp: vi.fn().mockResolvedValue({ challengeId: 'chal-123' }),
      verifyPhoneOtp: vi.fn().mockResolvedValue({ error: null }),
    });

    const { unmount } = renderMenu(true);

    openSubmenu('Sign-in methods');
    // 1. Open the phone link section
    const connectButton = screen.getByRole('button', { name: /Connect Phone/i });
    fireEvent.click(connectButton);

    // 2. Enter an invalid phone number
    const phoneInput = screen.getAllByLabelText(/Phone number/i)[0]!;
    // ArrowLeft belongs to the caret, not the submenu's "back to header" key.
    phoneInput.focus();
    const arrowLeft = fireEvent.keyDown(phoneInput, { key: 'ArrowLeft' });
    expect(arrowLeft).toBe(true);
    expect(document.activeElement).toBe(phoneInput);
    fireEvent.change(phoneInput, { target: { value: '123' } });

    const sendCodeButton = screen.getByRole('button', { name: /Send code/i });
    expect((sendCodeButton as HTMLButtonElement).disabled).toBe(true);

    // 3. Enter a valid phone number and submit
    fireEvent.change(phoneInput, { target: { value: '+12345678900' } });
    expect((sendCodeButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(sendCodeButton);

    // 4. Wait for the OTP challenge view
    await waitFor(() => {
      expect(screen.getByLabelText(/Verification code/i)).toBeTruthy();
    });

    // 5. Enter the OTP code and submit
    const otpInput = screen.getByLabelText(/Verification code/i);
    fireEvent.change(otpInput, { target: { value: '123456' } });

    const verifyButton = screen.getByRole('button', { name: /Verify and connect/i });
    expect((verifyButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(verifyButton);

    // 6. See connected state
    await waitFor(() => {
      expect(screen.getByText(/Phone number connected/i)).toBeTruthy();
    });

    unmount();
  });

  it('displays connection errors from the callback', () => {
    vi.mocked(useAuth as any).mockReturnValue({
      profile: {
        id: 'user-1',
        display_name: 'Sam',
        avatar_seed: 'sam-seed',
        is_anonymous: false,
      },
      signOut: mocks.signOut,
      updateMyProfile: mocks.updateMyProfile,
      isAnonymous: false,
      impersonating: false,
      providers: {
        google: { enabled: false, start_url: '' },
        github: { enabled: false, start_url: '' },
        phone: { enabled: false, channels: [] },
        wallet: { enabled: false },
      },
      authCallbackError: 'account_link_required',
      startGoogleSignIn: vi.fn(),
      startGitHubSignIn: vi.fn(),
      startPhoneOtp: vi.fn(),
      verifyPhoneOtp: vi.fn(),
    });

    const { unmount } = renderMenu(true);
    expect(screen.getByRole('alert').textContent).toMatch(/email already has an account/i);
    unmount();
  });
});
