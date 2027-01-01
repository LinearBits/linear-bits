/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

type ProfileFixture = {
  id: string;
  display_name: string;
  email: string;
  avatar_seed: string;
  created_at: string;
  level: number;
  xp: number;
  is_admin: boolean;
  admin_role?: string;
};

const auth = vi.hoisted(() => ({
  state: {
    configured: true,
    isAnonymous: false,
    impersonating: false,
    loading: false,
    profile: {
      id: 'profile-1',
      display_name: 'Ada Learner',
      email: 'ada@example.com',
      avatar_seed: 'ada',
      created_at: '2026-01-01T00:00:00Z',
      level: 3,
      xp: 875,
      is_admin: false,
    } as ProfileFixture | null,
    signOut: vi.fn(async () => ({})),
    updateMyProfile: vi.fn(async () => ({})),
  },
}));

const navigation = vi.hoisted(() => ({
  goHome: vi.fn(),
  enterStore: vi.fn(),
  openTool: vi.fn(),
}));
const viewport = vi.hoisted(() => ({ isMobile: false }));
// Everything at its shipped default unless a test says otherwise, so the flag
// gate behaves the way an ordinary signed-in session sees it.
const siteConfig = vi.hoisted(() => ({
  config: { featureFlags: {} as Record<string, boolean> },
  loading: false,
  settled: true,
  error: null as string | null,
  fromRemote: true,
  configTrusted: true,
  refresh: vi.fn(),
}));
const documentTitle = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth.state,
  useAuthOptional: () => auth.state,
}));
vi.mock('@/hooks/useDocumentTitle', () => ({
  useDocumentTitle: (title: string) => documentTitle(title),
}));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));
vi.mock('@/platform/config/siteConfigContext', () => ({ useSiteConfig: () => siteConfig }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    goHome: navigation.goHome,
    enterStore: navigation.enterStore,
  }),
}));
vi.mock('@/surfaces/career/interview/useInterviewToolkitNavigation', () => ({
  useInterviewToolkitNavigation: () => navigation.openTool,
}));
vi.mock('@/lib/utils/useMediaQuery', () => ({ useIsMobile: () => viewport.isMobile }));

vi.mock('@linearbits/design/components', () => ({
  Meter: ({ value, max, label }: { value: number; max: number; label: string }) => (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    />
  ),
}));
vi.mock('@/shell/auth/AuthButton', () => ({
  AuthButton: ({ signInLabel }: { signInLabel?: string }) => (
    <button tabIndex={0} type="button">
      {signInLabel ?? 'Sign in'}
    </button>
  ),
}));
vi.mock('@/shell/auth/LocalSaveNotice', () => ({
  LocalSaveNotice: () => <div>Local save notice</div>,
}));
vi.mock('@/shell/auth/AuthGatePreview', () => ({ AuthGatePreview: () => null }));
vi.mock('@/shell/auth/ProductAuthGate', () => ({
  ProductAuthGate: ({ title }: { title: string }) => <div>{title}</div>,
}));
vi.mock('@/store/guestPersistence', () => ({
  formatPendingSummary: () => '',
  getPendingGuestCounts: () => ({}),
  hasPendingGuestData: () => false,
}));

vi.mock('@/surfaces/career/interview/InterviewToolkitGrid', () => ({
  InterviewToolkitGrid: () => <div>Interview toolkit content</div>,
}));
vi.mock('@/surfaces/career/calendly/ProfileSchedulingSection', () => ({
  ProfileSchedulingSection: () => (
    <div>
      Scheduling content
      <input aria-label="Scheduling draft" defaultValue="" />
    </div>
  ),
}));
vi.mock('@/surfaces/commerce/billing', () => ({
  BillingSection: ({ onOpenUsage }: { onOpenUsage?: () => void }) => (
    <div>
      Billing panel
      <button tabIndex={0} type="button" onClick={onOpenUsage}>
        View usage
      </button>
    </div>
  ),
}));
vi.mock('@/surfaces/commerce/billing/pages/BillingUsagePage', () => ({
  BillingUsagePage: ({ onBack }: { onBack?: () => void }) => (
    <div>
      Billing usage dashboard
      <button tabIndex={0} type="button" onClick={onBack}>
        Back
      </button>
    </div>
  ),
}));
vi.mock('@/surfaces/account/settings/ProfileIntegrationsSection', () => ({
  ProfileIntegrationsSection: ({
    storageReturn,
  }: {
    storageReturn?: { provider: string | null; status: string } | null;
  }) => (
    <div>
      Integrations content
      {storageReturn ? ` (${storageReturn.provider}: ${storageReturn.status})` : ''}
    </div>
  ),
}));
vi.mock('@/surfaces/account/mcp/McpHubSection', () => ({
  McpHubSection: ({ readOnly }: { readOnly?: boolean }) => (
    <div data-testid="mcp-hub-section" data-read-only={readOnly ? 'true' : 'false'}>
      MCP Hub content
    </div>
  ),
}));
vi.mock('@/surfaces/account/profile/JobsNotificationPreferencesSection', () => ({
  JobsNotificationPreferencesSection: () => <div>Jobs notification preferences</div>,
}));
vi.mock('@/surfaces/account/profile/LearnerAssignmentsSection', () => ({
  LearnerAssignmentsSection: () => <div>Assignments content</div>,
}));
vi.mock('@/surfaces/account/profile/CoachingSharingSection', () => ({
  CoachingSharingSection: () => <div>Learning evidence content</div>,
}));
vi.mock('./LearningDataSection', () => ({
  LearningDataSection: () => <div>Where your learning is saved</div>,
}));
vi.mock('@/surfaces/account/profile/ReferralSection', () => ({
  ReferralSection: () => <div>Referral card</div>,
}));
vi.mock('@/surfaces/account/profile/YourWorkspacesSection', () => ({
  YourWorkspacesSection: () => <div>Your workspaces card</div>,
}));
vi.mock('@/surfaces/account/profile/LearningReminderPreferencesSection', () => ({
  LearningReminderPreferencesSection: () => <div>Learning reminder preferences</div>,
}));
vi.mock('@/surfaces/account/profile/EngagementEmailPreferencesSection', () => ({
  EngagementEmailPreferencesSection: () => <div>Email preferences</div>,
}));

import { ProfilePage } from './ProfilePage';

describe('ProfilePage section navigation', () => {
  beforeEach(() => {
    auth.state.configured = true;
    auth.state.isAnonymous = false;
    auth.state.impersonating = false;
    auth.state.loading = false;
    viewport.isMobile = false;
    auth.state.profile = {
      id: 'profile-1',
      display_name: 'Ada Learner',
      email: 'ada@example.com',
      avatar_seed: 'ada',
      created_at: '2026-01-01T00:00:00Z',
      level: 3,
      xp: 875,
      is_admin: false,
    };
    siteConfig.config = { featureFlags: {} };
    sessionStorage.clear();
    window.history.replaceState(null, '', '/profile');
    vi.clearAllMocks();
  });

  it.each(['owner', 'admin', 'support', 'editor'])('shows the %s staff role', (role) => {
    auth.state.profile = {
      ...auth.state.profile!,
      // Only the platform account can hold the owner role (migration 335).
      ...(role === 'owner' ? { email: 'admin@linearbits.com' } : {}),
      is_admin: false,
      admin_role: role,
    };
    render(<ProfilePage />);
    expect(screen.getByLabelText(`Staff role: ${role}`)).toBeTruthy();
  });

  it('shows a scoped admin role for a legacy administrator or a stray owner role', () => {
    for (const claim of [{ is_admin: true }, { admin_role: 'owner' }]) {
      auth.state.profile = { ...auth.state.profile!, ...claim };
      const view = render(<ProfilePage />);
      expect(screen.getByLabelText('Staff role: admin')).toBeTruthy();
      view.unmount();
    }
  });

  it('returns to the requested page only after a verified sign-in', () => {
    const replace = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
    try {
      window.history.replaceState(null, '', '/profile?return_to=%2Flibrary');
      auth.state.isAnonymous = true;
      const { rerender } = render(<ProfilePage />);
      expect(replace).not.toHaveBeenCalled();

      auth.state.isAnonymous = false;
      rerender(<ProfilePage />);
      expect(replace).toHaveBeenCalledWith(`${window.location.origin}/library`);
    } finally {
      replace.mockRestore();
    }
  });

  it('selects Account by default', () => {
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(screen.getByRole('navigation', { name: 'Profile sections' })).toBeTruthy();
    expect(tabs.getAttribute('aria-describedby')).toBeNull();
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Account\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText('Ada Learner')).toBeTruthy();
    expect(screen.getByText('January 2026')).toBeTruthy();
    expect(screen.queryByText('Learning reminder preferences')).toBeNull();
    expect(screen.queryByText('Scheduling content')).toBeNull();
    expect(screen.queryByText('Billing panel')).toBeNull();
  });

  it('opens Workspace preferences from the account navigation without dropping the current section', () => {
    window.history.replaceState(null, '', '/profile#data');
    render(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Workspace preferences' }));

    expect(window.location.search).toBe('?settings=workspace');
    expect(window.location.hash).toBe('#data');
  });

  it('hides Integrations from customers while the coach rollout is closed', () => {
    // Jobs members manage AI keys too, so close Jobs to test the coach rollout alone.
    // Customer access is on by default; an operator can still close it.
    siteConfig.config = { featureFlags: { ai_coach_customers: false, jobs_customers: false } };
    window.history.replaceState(null, '', '/profile#integrations');
    const view = render(<ProfilePage />);
    expect(screen.queryByRole('tab', { name: /^Integrations\b/ })).toBeNull();
    expect(screen.getByRole('tab', { name: /^Account\b/ }).getAttribute('aria-selected')).toBe(
      'true',
    );

    siteConfig.config = { featureFlags: { ai_coach_customers: true, jobs_customers: false } };
    view.rerender(<ProfilePage />);
    expect(screen.getByRole('tab', { name: /^Integrations\b/ })).toBeTruthy();
  });

  it('groups Learn email and reminder preferences under Notifications', () => {
    siteConfig.config = { featureFlags: { jobs_customers: false } };
    window.history.replaceState(null, '', '/profile#notifications');
    render(<ProfilePage />);

    expect(
      screen.getByRole('tab', { name: /^Notifications\b/ }).getAttribute('aria-selected'),
    ).toBe('true');
    const learn = screen.getByRole('region', { name: 'Learn notifications' });
    expect(within(learn).getByText('Email preferences')).toBeTruthy();
    expect(within(learn).getByText('Learning reminder preferences')).toBeTruthy();
    // With the Jobs admin preview back on, a customer has no Jobs group.
    expect(screen.queryByRole('region', { name: 'Jobs notifications' })).toBeNull();
  });

  it('scopes Jobs Notifications to mode=jobs while excluding Learn groups', () => {
    siteConfig.config = { featureFlags: { jobs: true, jobs_customers: true } };
    window.history.replaceState(null, '', '/profile?mode=jobs#notifications');
    render(<ProfilePage />);

    const jobs = screen.getByRole('region', { name: 'Jobs notifications' });
    expect(within(jobs).getByText('Jobs notification preferences')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Learn notifications' })).toBeNull();
  });

  it('links to Jobs MCP settings in mode=jobs when assistant connections are available', () => {
    window.history.replaceState(null, '', '/profile?mode=jobs#integrations');
    siteConfig.config = {
      featureFlags: { jobs: true, jobs_customers: true, jobs_connectors: true },
    };
    const view = render(<ProfilePage />);
    const link = () => screen.queryByRole('link', { name: /LinearBits MCP/ });
    expect(link()?.getAttribute('href')).toBe('/jobs/settings#connected-apps');
    auth.state.impersonating = true;
    view.rerender(<ProfilePage />);
    expect(link()).toBeNull();
    auth.state.impersonating = false;
    siteConfig.config = {
      featureFlags: { jobs: true, jobs_customers: true, jobs_connectors: false },
    };
    view.rerender(<ProfilePage />);
    expect(link()).toBeNull();
  });

  it('opens Integrations on a storage OAuth return, hands it the outcome, and cleans the URL', () => {
    auth.state.profile = { ...auth.state.profile!, admin_role: 'admin' };
    window.history.replaceState(
      null,
      '',
      '/profile?storageProvider=dropbox&storageStatus=denied#integrations',
    );
    render(<ProfilePage />);

    expect(screen.getByRole('tab', { name: /^Integrations\b/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('Integrations content (dropbox: denied)')).toBeTruthy();
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#integrations');
  });

  it('keeps Integrations available to admins during the customer preview', () => {
    auth.state.profile = { ...auth.state.profile!, admin_role: 'admin' };
    render(<ProfilePage />);
    expect(screen.getByRole('tab', { name: /^Integrations\b/ })).toBeTruthy();
  });

  it('turns the next milestone into a direct path back to practice', () => {
    render(<ProfilePage />);

    expect(screen.getByText('25 XP to Level 4')).toBeTruthy();
    expect(
      screen
        .getByRole('progressbar', { name: '475 of 500 XP toward Level 4' })
        .getAttribute('aria-valuenow'),
    ).toBe('475');

    fireEvent.click(screen.getByRole('button', { name: 'Continue practicing' }));

    expect(screen.getByText('Interview toolkit content')).toBeTruthy();
    expect(
      screen.getByRole('tab', { name: /^Interview toolkit\b/ }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(window.location.hash).toBe('#toolkit');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /^Interview toolkit\b/ }));
    expect(documentTitle).toHaveBeenLastCalledWith('Interview toolkit · Profile · LinearBits');
  });

  it('returns name-editor focus to its trigger after cancelling or saving', async () => {
    render(<ProfilePage />);

    const editButton = screen.getByRole('button', { name: 'Edit display name' });
    fireEvent.click(editButton);
    const input = screen.getByRole('textbox', { name: 'Display name' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(document.activeElement).toBe(editButton);

    fireEvent.click(editButton);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(editButton);

    fireEvent.click(editButton);
    fireEvent.change(screen.getByRole('textbox', { name: 'Display name' }), {
      target: { value: 'Ada Lovelace' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));

    await waitFor(() => expect(document.activeElement).toBe(editButton));
    expect(auth.state.updateMyProfile).toHaveBeenCalledWith({ display_name: 'Ada Lovelace' });
  });

  it('discards an open name draft when the account changes', () => {
    const view = render(<ProfilePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit display name' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Display name' }), {
      target: { value: 'Ada Lovelace' },
    });

    auth.state.profile = { ...auth.state.profile!, id: 'profile-2', display_name: 'Grace Learner' };
    view.rerender(<ProfilePage />);

    expect(screen.queryByRole('textbox', { name: 'Display name' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit display name' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Display name' }).value).toBe(
      'Grace Learner',
    );
    expect(auth.state.updateMyProfile).not.toHaveBeenCalled();
  });

  it('keeps a name draft open and reports an account update error', async () => {
    auth.state.updateMyProfile.mockResolvedValueOnce({ error: 'profile-update-failed' });
    render(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit display name' }));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Display name' });
    fireEvent.change(input, { target: { value: 'Ada Lovelace' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));

    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toMatch(/Could not update your display name/);
    // A refused name is not a connection problem; the copy must not say it is.
    expect(screen.getByRole('alert').textContent).not.toMatch(/connection/i);
    expect(input.value).toBe('Ada Lovelace');
    expect(screen.getByRole('button', { name: 'Save name' }).hasAttribute('disabled')).toBe(false);
  });

  it('recovers from a rejected avatar update and preserves the retry affordance', async () => {
    auth.state.updateMyProfile.mockRejectedValueOnce(new Error('offline'));
    render(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: /Change profile image/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Bitty/ }));

    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toMatch(/Could not update your avatar/);
    expect(
      screen.getByRole('button', { name: /Change profile image/ }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('keeps profile identity controls read-only while impersonating', () => {
    auth.state.impersonating = true;
    render(<ProfilePage />);

    expect(screen.getByText('Read-only view')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit display name' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.queryByRole('button', { name: /Change profile image/ })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /^Support\b/ }));
    expect(screen.queryByRole('button', { name: /Download my data/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Close my account/ })).toBeNull();
  });

  it('recovers a rejected sign-out request without leaving the action disabled', async () => {
    auth.state.signOut.mockRejectedValueOnce(new Error('offline'));
    render(<ProfilePage />);

    const signOutButton = screen.getByRole('button', { name: 'Sign out' });
    fireEvent.click(signOutButton);

    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toMatch(/Could not sign out/);
    expect(signOutButton.hasAttribute('disabled')).toBe(false);
    expect(navigation.goHome).not.toHaveBeenCalled();
  });

  it('offers to sign out anyway when the pre-logout sync keeps failing', async () => {
    auth.state.signOut
      .mockResolvedValueOnce({ error: 'sign-out-sync-failed' })
      .mockResolvedValueOnce({});
    render(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Unsynced changes will be sent the next time you sign in.');
    expect(navigation.goHome).not.toHaveBeenCalled();

    fireEvent.click(within(alert).getByRole('button', { name: 'Sign out anyway' }));

    await waitFor(() => expect(navigation.goHome).toHaveBeenCalled());
    expect(auth.state.signOut).toHaveBeenLastCalledWith({ force: true });
  });

  it('does not offer to force a sign-out the server refused', async () => {
    auth.state.signOut.mockResolvedValueOnce({ error: 'sign-out-failed' });
    render(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Could not sign out/);
    expect(within(alert).queryByRole('button', { name: 'Sign out anyway' })).toBeNull();
  });

  it('switches to Scheduling in Jobs mode and renders only that panel', () => {
    window.history.replaceState(null, '', '/profile?mode=jobs');
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    fireEvent.click(within(tabs).getByRole('tab', { name: /^Scheduling\b/ }));

    expect(
      within(tabs)
        .getByRole('tab', { name: /^Scheduling\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Account\b/ })
        .getAttribute('aria-selected'),
    ).toBe('false');
    const visiblePanels = screen.getAllByRole('tabpanel');
    expect(visiblePanels).toHaveLength(1);
    expect(within(visiblePanels[0]!).getByText('Scheduling content')).toBeTruthy();
    expect(documentTitle).toHaveBeenLastCalledWith('Scheduling · Profile · LinearBits');
  });

  it('brings the new section heading into view when switching from a scrolled profile panel', () => {
    window.history.replaceState(null, '', '/profile?mode=jobs');
    render(<ProfilePage />);
    const content = screen.getByRole('region', { name: 'Profile content' });
    content.scrollTop = 500;
    fireEvent.click(screen.getByRole('tab', { name: /^Scheduling/ }));
    expect(content.scrollTop).toBe(0);
    expect(screen.getByRole('heading', { name: 'Scheduling', level: 1 })).toBeTruthy();
  });

  it('syncs hash and browser-history navigation without remounting', () => {
    window.history.replaceState(null, '', '/profile?mode=jobs');
    render(<ProfilePage />);
    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });

    window.history.replaceState(null, '', '/profile?mode=jobs#scheduling');
    fireEvent(window, new Event('hashchange'));
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Scheduling\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(documentTitle).toHaveBeenLastCalledWith('Scheduling · Profile · LinearBits');

    window.history.replaceState(null, '', '/profile?mode=jobs');
    fireEvent.popState(window);
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Account\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(documentTitle).toHaveBeenLastCalledWith('Account overview · Profile · LinearBits');
  });

  it('keeps a visited panel mounted so its draft survives tab changes', () => {
    window.history.replaceState(null, '', '/profile?mode=jobs');
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    fireEvent.click(within(tabs).getByRole('tab', { name: /^Scheduling\b/ }));
    const draft = screen.getByRole<HTMLInputElement>('textbox', { name: 'Scheduling draft' });
    fireEvent.change(draft, { target: { value: 'Tuesday afternoon' } });

    fireEvent.click(within(tabs).getByRole('tab', { name: /^Account\b/ }));
    fireEvent.click(within(tabs).getByRole('tab', { name: /^Scheduling\b/ }));

    expect(screen.getByRole('textbox', { name: 'Scheduling draft' })).toBe(draft);
    expect(draft.value).toBe('Tuesday afternoon');
  });

  it('opens billing usage from the URL and returns to the regular billing panel', async () => {
    window.history.replaceState(null, '', '/profile?tab=billing-usage');
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Plans & billing\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(await screen.findByText('Billing usage dashboard')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'View usage' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.queryByText('Billing usage dashboard')).toBeNull();
    expect(screen.getByText('Billing panel')).toBeTruthy();
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Plans & billing\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(document.activeElement).toBe(
      within(tabs).getByRole('tab', { name: /^Plans & billing\b/ }),
    );
  });

  it('opens billing for credit checkout returns and removes stale checkout state on exit', () => {
    window.history.replaceState(null, '', '/profile?credits=success');
    const firstRender = render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Plans & billing\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText('Billing panel')).toBeTruthy();

    fireEvent.click(within(tabs).getByRole('tab', { name: /^Saved learning\b/ }));
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#data');

    firstRender.unmount();
    render(<ProfilePage />);
    expect(
      screen.getByRole('tab', { name: /^Saved learning\b/ }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('keeps billing usage selected after leaving a checkout return and refreshing', async () => {
    window.history.replaceState(null, '', '/profile?billing=success');
    const firstRender = render(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: 'View usage' }));
    expect(window.location.search).toBe('?tab=billing-usage');
    expect(await screen.findByText('Billing usage dashboard')).toBeTruthy();

    firstRender.unmount();
    render(<ProfilePage />);
    expect(await screen.findByText('Billing usage dashboard')).toBeTruthy();
    expect(
      screen.getByRole('tab', { name: /^Plans & billing\b/ }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('moves focus into billing usage and restores it to the billing tab on return', async () => {
    render(<ProfilePage />);

    const billingTab = screen.getByRole('tab', { name: /^Plans & billing\b/ });
    fireEvent.click(billingTab);
    fireEvent.click(screen.getByRole('button', { name: 'View usage' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Billing & usage' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(document.activeElement).toBe(billingTab);
  });

  it('uses the arrow keys that match the visible tab orientation', () => {
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    const accountTab = within(tabs).getByRole('tab', { name: /^Account\b/ });
    fireEvent.keyDown(accountTab, { key: 'ArrowRight' });
    expect(accountTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(accountTab, { key: 'ArrowDown' });
    const dataTab = within(tabs).getByRole('tab', { name: /^Saved learning\b/ });
    expect(dataTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(dataTab);
    expect(tabs.getAttribute('aria-orientation')).toBe('vertical');
  });

  it('uses the available profile width for navigation when a desktop workspace narrows', () => {
    let resize!: (width: number) => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
        }
        observe(target: Element) {
          if (!target.classList.contains('pf-content')) return;
          resize = (width) =>
            this.callback(
              [
                {
                  target,
                  contentRect: new DOMRect(0, 0, width, 650),
                  borderBoxSize: [],
                  contentBoxSize: [],
                  devicePixelContentBoxSize: [],
                },
              ],
              this,
            );
        }
        disconnect() {
          disconnect();
        }
        unobserve = vi.fn();
      },
    );
    try {
      const { unmount } = render(<ProfilePage />);
      const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
      act(() => resize(490));
      expect(tabs.getAttribute('aria-orientation')).toBe('horizontal');
      fireEvent.keyDown(within(tabs).getByRole('tab', { name: /^Account\b/ }), {
        key: 'ArrowRight',
      });
      const saved = within(tabs).getByRole('tab', { name: /^Saved learning\b/ });
      expect(document.activeElement).toBe(saved);
      act(() => resize(850));
      expect(tabs.getAttribute('aria-orientation')).toBe('vertical');
      expect(saved.getAttribute('aria-selected')).toBe('true');
      unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('centers a deep-linked tab in the compact mobile rail', async () => {
    viewport.isMobile = true;
    window.history.replaceState(null, '', '/profile#billing');
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;

    try {
      render(<ProfilePage />);
      const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
      expect(tabs.getAttribute('aria-orientation')).toBe('horizontal');
      expect(tabs.getAttribute('aria-describedby')).toBe('profile-tab-scroll-hint');
      expect(screen.getByText('Swipe to explore all sections')).toBeTruthy();
      await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'center' });
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('strips studio query params and foreign hashes on mount', () => {
    window.history.replaceState(
      null,
      '',
      '/profile?item=two-sum-sorted&mode=learn#p/two-sum-sorted',
    );
    render(<ProfilePage />);

    expect(window.location.pathname).toBe('/profile');
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('');
    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(
      within(tabs)
        .getByRole('tab', { name: /^Account\b/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('keeps the guest preview outside signed-in section navigation and showcases account features', () => {
    auth.state.isAnonymous = true;
    auth.state.profile = null;

    render(<ProfilePage />);

    expect(screen.getByText('Keep your learning with Pro')).toBeTruthy();
    expect(screen.getByText('Everything in your account')).toBeTruthy();
    expect(screen.getByText('Momentum, XP & smart reminders')).toBeTruthy();
    expect(screen.getByText('Interviews & booking links')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(
      screen.getByText(
        /Every problem, lesson, and Python reference solution is free with an account, and your work saves in this browser/,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/20 core problems/)).toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Profile sections' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Browse practice tools' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Interview toolkit' }));
  });

  it('falls back to a visible section when the flags close the one in the URL', () => {
    // A bookmarked /profile#billing after an operator pauses billing. The tab
    // list and the panels used to key off the URL's section while the heading
    // keyed off the resolved one, so the page rendered a heading with nothing
    // selected and every panel hidden.
    siteConfig.config = { featureFlags: { billing: false } };
    window.location.hash = '#billing';
    render(<ProfilePage />);

    expect(screen.queryByRole('tab', { name: /Plans & billing/ })).toBeNull();
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
    expect(screen.getAllByRole('tabpanel', { hidden: false })).toHaveLength(1);

    window.location.hash = '';
    siteConfig.config = { featureFlags: {} };
  });

  it('drops the coaching tabs and the referral card with their flags', () => {
    render(<ProfilePage />);
    expect(screen.getByRole('tab', { name: /Assignments/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Evidence sharing/ })).toBeTruthy();
    expect(screen.getByText('Referral card')).toBeTruthy();
    cleanup();

    // A bookmarked coaching tab lands on a section that is still there.
    siteConfig.config = { featureFlags: { coaching: false, referrals: false } };
    window.location.hash = '#assignments';
    render(<ProfilePage />);

    expect(screen.queryByRole('tab', { name: /Assignments/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Evidence sharing/ })).toBeNull();
    expect(screen.queryByText('Assignments content')).toBeNull();
    expect(screen.queryByText('Referral card')).toBeNull();
    expect(screen.getByRole('tab', { name: /^Account\b/ }).getAttribute('aria-selected')).toBe(
      'true',
    );

    window.location.hash = '';
    siteConfig.config = { featureFlags: {} };
  });

  it('isolates /profile?mode=erp to account, support, and integrations without personal Learn billing or Jobs sections', () => {
    window.history.replaceState(null, '', '/profile?mode=erp');
    siteConfig.config = {
      featureFlags: { jobs: true, jobs_customers: true, jobs_connectors: true },
    };
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(within(tabs).getByRole('tab', { name: /^Account\b/ })).toBeTruthy();
    expect(within(tabs).queryByRole('tab', { name: /^Plans & billing\b/ })).toBeNull();
    expect(within(tabs).getByRole('tab', { name: /^Support\b/ })).toBeTruthy();
    expect(within(tabs).getByRole('tab', { name: /^Integrations\b/ })).toBeTruthy();

    expect(within(tabs).queryByRole('tab', { name: /^Saved learning\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Notifications\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Interview toolkit\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Scheduling\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Assignments\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Evidence sharing\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Jobs\b/ })).toBeNull();
    expect(screen.queryByText('Learning momentum')).toBeNull();
    expect(screen.queryByText('Referral card')).toBeNull();

    fireEvent.click(within(tabs).getByRole('tab', { name: /^Integrations\b/ }));
    expect(window.location.search).toBe('?mode=erp');
    expect(window.location.hash).toBe('#integrations');
    expect(screen.queryByRole('link', { name: /LinearBits MCP/ })).toBeNull();
  });

  it('isolates /profile in default Learn mode from Jobs tabs', () => {
    siteConfig.config = { featureFlags: { jobs: true, jobs_customers: true } };
    window.history.replaceState(null, '', '/profile');
    render(<ProfilePage />);

    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(within(tabs).getByRole('tab', { name: /^Saved learning\b/ })).toBeTruthy();
    expect(within(tabs).getByRole('tab', { name: /^Notifications\b/ })).toBeTruthy();
    expect(within(tabs).queryByRole('tab', { name: /^Scheduling\b/ })).toBeNull();
    expect(within(tabs).queryByRole('tab', { name: /^Jobs\b/ })).toBeNull();
    expect(screen.getByText('Learning momentum')).toBeTruthy();
  });

  it('renders ERP-specific guest gate when opening /profile?mode=erp signed out', () => {
    auth.state.isAnonymous = true;
    auth.state.profile = null;
    window.history.replaceState(null, '', '/profile?mode=erp');
    render(<ProfilePage />);

    expect(screen.getByText('Sign in to manage your ERP account.')).toBeTruthy();
    expect(screen.queryByText('Keep your learning with Pro')).toBeNull();
  });
});
