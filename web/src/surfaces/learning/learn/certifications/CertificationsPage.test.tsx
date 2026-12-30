/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Credential } from '@linearbits/shared/api/credentialsApi';

const claimCertification = vi.hoisted(() => vi.fn());
const listCredentials = vi.hoisted(() => vi.fn());
const fetchCertificationStanding = vi.hoisted(() => vi.fn());
const pullCertificationRules = vi.hoisted(() => vi.fn());
const promptSignIn = vi.hoisted(() => vi.fn());
const enterPlans = vi.fn();
const enterLearn = vi.fn();
const enterCourseMap = vi.fn();
const navigateToAppUrl = vi.fn();
const appHeader = vi.fn();
const flags = vi.hoisted(() => ({ run_attestation: true }));
const claimAccess = vi.hoisted(() => ({ canClaim: true, requireAccount: vi.fn(() => false) }));
const authState = vi.hoisted(() => ({
  configured: true,
  isAnonymous: false,
  userId: 'user-1',
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => flags[key as keyof typeof flags] ?? false,
}));

vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  claimCertification: (...args: unknown[]) => claimCertification(...args),
  listCredentials: (...args: unknown[]) => listCredentials(...args),
  fetchCertificationStanding: () => fetchCertificationStanding(),
}));

vi.mock('@linearbits/shared/api/appLinks', () => ({
  absoluteVerifyUrl: (slug: string) => `https://example.test/verify/${slug}`,
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullCertificationRules: (...args: unknown[]) => pullCertificationRules(...args),
}));

vi.mock('@/hooks/useSeoRoute', () => ({
  useSeoRoute: vi.fn(),
}));

vi.mock('@/shell/auth/authEvents', () => ({
  promptSignIn: () => promptSignIn(),
}));

vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: vi.fn(),
}));

vi.mock('@/shell/auth', () => ({
  useAuthOptional: () => authState,
}));

const claimMeter = vi.hoisted(() => ({ limit: 0, unlimited: false }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ meter: () => claimMeter }),
}));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    canMark: claimAccess.canClaim,
    requireAccount: claimAccess.requireAccount,
  }),
}));

vi.mock('@/hooks/useProgression', () => {
  const signals = {
    solvedIds: Array.from({ length: 25 }, (_, i) => `p${i}`),
    reviewReps: {},
    bestDayStreak: 0,
    completedDailyDates: [],
    completedCourseIds: ['course-1'],
  };
  return { useProgressionSignals: () => signals };
});

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (config: unknown) => appHeader(config),
  AppHeaderActions: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/store/workspace', () => {
  const workspace = () => ({
    enterPlans,
    enterLearn,
    enterCourseMap,
    navigateToAppUrl,
  });
  return {
    useWorkspace: workspace,
    useWorkspaceNavigation: workspace,
    useWorkspaceChrome: workspace,
    useWorkspaceAppearance: workspace,
  };
});

import { resetClaimedCredentialsForTests } from './claimedCredentialsStore';
import { CertificationsPage } from './CertificationsPage';

const foundationsCred: Credential = {
  id: 'cred-1',
  profileId: 'profile-1',
  subjectKind: 'certification',
  subjectId: 'dsa-foundations',
  contentVersion: '2026.08',
  status: 'issued',
  publicSlug: 'foundations-slug',
  verifyPath: '/verify/foundations-slug',
  signingKeyId: 'k1',
  issuedAt: '2026-08-01T00:00:00Z',
};

const foundationsEvidence = {
  problems_solved: 25,
  courses_completed: 1,
  day_streak: 0,
  daily_challenges: 0,
  review_reps: 0,
};

describe('CertificationsPage', () => {
  beforeEach(() => {
    resetClaimedCredentialsForTests();
    claimCertification.mockReset();
    listCredentials.mockReset();
    fetchCertificationStanding
      .mockReset()
      .mockResolvedValue({ ok: true, data: foundationsEvidence });
    pullCertificationRules.mockResolvedValue({ ok: false });
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [] });
    promptSignIn.mockClear();
    enterPlans.mockClear();
    enterLearn.mockClear();
    enterCourseMap.mockClear();
    navigateToAppUrl.mockClear();
    appHeader.mockClear();
    authState.configured = true;
    authState.isAnonymous = false;
    authState.userId = 'user-1';
    flags.run_attestation = true;
    claimAccess.canClaim = true;
    claimAccess.requireAccount.mockClear();
    claimAccess.requireAccount.mockImplementation(() => claimAccess.canClaim);
  });

  it('wires the app header and shows the DSA ladder', async () => {
    render(<CertificationsPage />);
    await screen.findByRole('button', { name: /Claim award/i });
    expect(screen.getByRole('heading', { level: 1, name: 'Certifications' })).toBeTruthy();
    // A signed-in account with a progress plan is not told to sign in or buy Pro.
    expect(screen.getByText(/meet each requirement, and claim a shareable DSA award/)).toBeTruthy();
    expect(screen.queryByText(/Sign in and get Pro/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'DSA Foundations' })).toBeTruthy();
    expect(appHeader).toHaveBeenCalledWith(expect.objectContaining({ title: 'Certifications' }));
  });

  it('restores claimed state from listCredentials', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    render(<CertificationsPage />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /View certificate/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Copy link/i })).toBeTruthy();
    });
  });

  it("does not show one account's claimed award while another account loads", async () => {
    let finishSecondLoad: (() => void) | undefined;
    listCredentials.mockImplementation(() =>
      authState.userId === 'user-1'
        ? Promise.resolve({ ok: true, status: 200, data: [foundationsCred] })
        : new Promise((resolve) => {
            finishSecondLoad = () => resolve({ ok: true, status: 200, data: [] });
          }),
    );
    const view = render(<CertificationsPage />);
    expect(await screen.findByRole('button', { name: /View certificate/i })).toBeTruthy();

    authState.userId = 'user-2';
    view.rerender(<CertificationsPage />);
    expect(await screen.findByText('Checking your awards…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /View certificate/i })).toBeNull();
    finishSecondLoad?.();
    expect(await screen.findByRole('button', { name: /Claim award/i })).toBeTruthy();
    expect(listCredentials.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('withholds Claim and offers a retry when the credential list fails to load', async () => {
    listCredentials.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    render(<CertificationsPage />);

    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.queryByRole('button', { name: /Claim award/i })).toBeNull();
    expect(screen.getByText(/could not load your claimed awards/i)).toBeTruthy();

    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [] });
    fireEvent.click(retry);
    expect(await screen.findByRole('button', { name: /Claim award/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('claims an eligible track and offers the verify link', async () => {
    claimCertification.mockResolvedValue({ ok: true, data: foundationsCred });
    render(<CertificationsPage />);
    const claim = await screen.findByRole('button', { name: /Claim award/i });
    fireEvent.click(claim);
    await waitFor(() => {
      expect(claimCertification).toHaveBeenCalledWith('dsa-foundations');
      expect(screen.getByRole('button', { name: /View certificate/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Copy link/i })).toBeTruthy();
    });
  });

  it('offers Pro instead of minting an award for a Free account', async () => {
    claimAccess.canClaim = false;
    render(<CertificationsPage />);
    const upgrade = await screen.findByRole('button', { name: 'Get Pro to claim this award' });
    expect(screen.getByText(/Pro saves your progress to your account/)).toBeTruthy();
    expect(screen.queryByText(/Sign in to track your progress/)).toBeNull();
    fireEvent.click(upgrade);
    expect(claimAccess.requireAccount).toHaveBeenCalledOnce();
    expect(claimCertification).not.toHaveBeenCalled();
  });

  it('keeps a previously issued award visible to a Free account', async () => {
    claimAccess.canClaim = false;
    listCredentials.mockResolvedValue({ ok: true, data: [foundationsCred] });
    render(<CertificationsPage />);
    expect(await screen.findByRole('button', { name: 'View certificate' })).toBeTruthy();
  });

  it('uses verified standing even when local practice shows the track as complete', async () => {
    fetchCertificationStanding.mockResolvedValue({
      ok: true,
      data: { ...foundationsEvidence, problems_solved: 24 },
    });
    render(<CertificationsPage />);
    expect(await screen.findByRole('heading', { name: /1 more problem/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Claim award' })).toBeNull();
  });

  it('shows a revoked award without offering another claim for its rules version', async () => {
    listCredentials.mockResolvedValue({
      ok: true,
      data: [{ ...foundationsCred, status: 'revoked' }],
    });
    render(<CertificationsPage />);
    expect(await screen.findByText('This award was revoked.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Claim award' })).toBeNull();
  });

  it('claims without Pro when the operator offers Free a claim allowance', async () => {
    claimAccess.canClaim = false;
    claimMeter.limit = 1;
    claimCertification.mockResolvedValue({ ok: true, data: foundationsCred });
    render(<CertificationsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Claim award/i }));
    await waitFor(() => expect(claimCertification).toHaveBeenCalledWith('dsa-foundations'));
    expect(claimAccess.requireAccount).not.toHaveBeenCalled();
    // The award it just issued stands on the card instead of a second Claim.
    expect(await screen.findByRole('button', { name: /View certificate/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Claim award/i })).toBeNull();
    claimMeter.limit = 0;
  });

  it('names the spent claim allowance and offers the upgrade', async () => {
    claimAccess.canClaim = false;
    claimMeter.limit = 1;
    claimCertification.mockResolvedValue({ ok: false, status: 402, error: 'usage limit reached' });
    render(<CertificationsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Claim award/i }));
    expect(await screen.findByText(/used your free award claims/i)).toBeTruthy();
    expect(claimAccess.requireAccount).toHaveBeenCalledOnce();
    claimMeter.limit = 0;
  });

  it('withholds Claim when trusted-run attestation is off', async () => {
    flags.run_attestation = false;
    render(<CertificationsPage />);
    expect(await screen.findAllByText(/trusted-run verification/i)).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Claim award/i })).toBeNull();
  });
});

describe('CertificationsPage redesign', () => {
  beforeEach(() => {
    resetClaimedCredentialsForTests();
    claimCertification.mockReset();
    listCredentials.mockReset();
    fetchCertificationStanding
      .mockReset()
      .mockResolvedValue({ ok: true, data: foundationsEvidence });
    pullCertificationRules.mockResolvedValue({ ok: false });
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [] });
    enterPlans.mockClear();
    enterLearn.mockClear();
    enterCourseMap.mockClear();
    authState.configured = true;
    authState.isAnonymous = false;
    authState.userId = 'user-1';
    flags.run_attestation = true;
    claimAccess.canClaim = true;
    claimAccess.requireAccount.mockClear();
    claimAccess.requireAccount.mockImplementation(() => claimAccess.canClaim);
  });

  it('spotlights the ready track and filters the grid', async () => {
    render(<CertificationsPage />);
    await screen.findByRole('button', { name: /Claim award/i });
    expect(
      screen.getByRole('heading', { name: /DSA Foundations is ready to claim/i }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Compare tracks' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'How verification works' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Ready to claim/i }));
    expect(screen.getByRole('heading', { name: 'DSA Foundations' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'DSA Master' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /^Claimed/i }));
    expect(screen.getByText(/Nothing here yet/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Show all tracks/i }));
    expect(screen.getByRole('heading', { name: 'DSA Master' })).toBeTruthy();
  });

  it('searches tracks, writes the selected status and restores hidden results on reset', async () => {
    render(<CertificationsPage />);
    await screen.findByRole('button', { name: /Claim award/i });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Foundations' } });
    expect(screen.queryByRole('heading', { name: 'DSA Master' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /^Claimed/ }));
    expect(new URLSearchParams(location.search).get('trackStatus')).toBe('claimed');
    fireEvent.click(screen.getByRole('button', { name: /Show all tracks/ }));
    expect(screen.getByRole('heading', { name: 'DSA Master' })).toBeTruthy();
    expect(new URLSearchParams(location.search).has('trackStatus')).toBe(false);
  });

  it('shows every track again when the spotlight jumps to a card the filter hides', async () => {
    const scrolled: string[] = [];
    const scrollIntoView = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(function (this: HTMLElement) {
        scrolled.push(this.id);
      });
    try {
      render(<CertificationsPage />);
      await screen.findByRole('button', { name: /Claim award/i });
      fireEvent.click(screen.getByRole('tab', { name: /^Claimed/i }));
      expect(screen.queryByRole('heading', { name: 'DSA Foundations' })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Go to claim/i }));
      expect(screen.getByRole('heading', { name: 'DSA Foundations' })).toBeTruthy();
      expect(scrolled).toContain('track-dsa-foundations');

      fireEvent.click(screen.getByRole('tab', { name: /^Claimed/i }));
      scrolled.length = 0;
      fireEvent.click(screen.getByRole('button', { name: /Rung 1/i }));
      expect(screen.getByRole('heading', { name: 'DSA Foundations' })).toBeTruthy();
      expect(scrolled).toContain('track-dsa-foundations');
    } finally {
      scrollIntoView.mockRestore();
    }
  });

  it('routes the spotlight chips to the matching surface', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    render(<CertificationsPage />);
    await screen.findByRole('button', { name: /View certificate/i });
    // Foundations is claimed, so Practitioner is up next and its chips are listed.
    expect(screen.getByRole('heading', { name: /Next step for DSA Practitioner:/i })).toBeTruthy();
    const chips = screen.getByRole('list', { name: /Remaining requirements/i });
    fireEvent.click(within(chips).getByRole('button', { name: /Complete 3 courses/i }));
    expect(enterCourseMap).toHaveBeenCalled();
    fireEvent.click(within(chips).getByRole('button', { name: /Solve 100 problems/i }));
    expect(enterPlans).toHaveBeenCalled();
  });

  it('opens a share panel with LinkedIn, X and email targets for a claimed award', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    render(<CertificationsPage />);
    await screen.findByRole('button', { name: /View certificate/i });
    const share = screen.getByRole('button', { name: /^Share$/i });
    fireEvent.click(share);
    expect(share.getAttribute('aria-expanded')).toBe('true');
    // A disclosure of plain links, not a role="menu" without its arrow keys.
    expect(screen.queryByRole('menu')).toBeNull();
    const panel = screen.getByRole('group', { name: /^Share / });
    expect(share.getAttribute('aria-controls')).toBe(panel.id);
    const linkedIn = within(panel).getByRole('link', { name: /Add to LinkedIn profile/i });
    expect(linkedIn.getAttribute('href')).toContain('linkedin.com/profile/add');
    expect(linkedIn.getAttribute('href')).toContain(
      encodeURIComponent('https://example.test/verify/foundations-slug'),
    );
    expect(within(panel).getByRole('link', { name: /Post on X/i })).toBeTruthy();
    expect(within(panel).getByRole('link', { name: /Send by email/i })).toBeTruthy();
    linkedIn.focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: /^Share / })).toBeNull();
    expect(document.activeElement).toBe(share);
  });

  it('opens a certificate preview modal with verification hash and print action', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    render(<CertificationsPage />);
    await screen.findByRole('button', { name: /View certificate/i });

    const previewBtn = screen.getByRole('button', { name: /Preview award/i });
    fireEvent.click(previewBtn);

    const dialog = screen.getByRole('dialog', { name: /certificate preview/i });
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByText('Certificate of Mastery')).toBeTruthy();
    expect(within(dialog).getByText(/Verification Hash/i)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Print \/ PDF/i })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /certificate preview/i })).toBeNull();
  });
});
