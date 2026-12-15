/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Credential } from '@linearbits/shared/api/credentialsApi';

const claimCertification = vi.hoisted(() => vi.fn());
const listCredentials = vi.hoisted(() => vi.fn());
const copyText = vi.hoisted(() => vi.fn());
const enterCertifications = vi.fn();
const enterPlans = vi.fn();
const enterCourseMap = vi.fn();
const enterLearn = vi.fn();
const navigateToAppUrl = vi.fn();
const promptSignIn = vi.hoisted(() => vi.fn());
const flags = vi.hoisted(() => ({ certifications: true, run_attestation: true }));
const authState = vi.hoisted(() => ({
  configured: true,
  isAnonymous: false,
  userId: 'user-1',
  profile: { display_name: 'Ada Lovelace' } as { display_name: string } | null,
}));
const signals = vi.hoisted(() => ({
  solvedIds: Array.from({ length: 25 }, (_, i) => `p${i}`),
  reviewReps: {} as Record<string, number>,
  bestDayStreak: 0,
  completedDailyDates: [] as string[],
  completedCourseIds: ['course-1'],
}));

vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  claimCertification: (...args: unknown[]) => claimCertification(...args),
  listCredentials: (...args: unknown[]) => listCredentials(...args),
  fetchCertificationStanding: async () => ({
    ok: true,
    data: {
      problems_solved: signals.solvedIds.length,
      courses_completed: signals.completedCourseIds.length,
      day_streak: signals.bestDayStreak,
      daily_challenges: signals.completedDailyDates.length,
      review_reps: Object.values(signals.reviewReps).reduce((total, reps) => total + reps, 0),
    },
  }),
}));

vi.mock('@linearbits/shared/api/appLinks', () => ({
  absoluteVerifyUrl: (slug: string) => `https://example.test/verify/${slug}`,
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullCertificationRules: () => Promise.resolve({ ok: false }),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => flags[key as keyof typeof flags] ?? false,
}));

const personalization = vi.hoisted(() => ({
  canMark: true,
  pending: false,
  options: [] as unknown[],
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: (options?: unknown) => {
    personalization.options.push(options);
    return {
      canMark: personalization.canMark,
      needsSignIn: false,
      pending: personalization.pending,
      hideForGuest: false,
      requireAccount: () => personalization.canMark,
    };
  },
}));

const claimMeter = vi.hoisted(() => ({
  value: null as { unlimited: boolean; limit: number } | null,
}));
const refreshEntitlements = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ meter: () => claimMeter.value, refresh: refreshEntitlements }),
}));

vi.mock('@/shell/auth', () => ({
  useAuthOptional: () => authState,
}));

vi.mock('@/platform/clipboard', () => ({
  copyText: (...args: unknown[]) => copyText(...args),
}));

vi.mock('@/shell/auth/authEvents', () => ({
  promptSignIn: () => promptSignIn(),
}));

vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: vi.fn(),
}));

vi.mock('@/hooks/useProgression', () => ({
  useProgressionSignals: () => signals,
}));

vi.mock('@/store/persistence/learnProfile', () => ({
  useLearnProfile: () => ({ profile: { learnerName: '' } }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterCertifications,
    enterPlans,
    enterCourseMap,
    enterLearn,
    navigateToAppUrl,
  }),
}));

import { resetClaimedCredentialsForTests } from '@/surfaces/learning/learn/certifications/claimedCredentialsStore';
import { DashboardCertificates } from './DashboardCertificates';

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

describe('DashboardCertificates', () => {
  beforeEach(() => {
    personalization.pending = false;
    personalization.canMark = true;
    flags.certifications = true;
    flags.run_attestation = true;
    authState.configured = true;
    authState.isAnonymous = false;
    authState.userId = 'user-1';
    authState.profile = { display_name: 'Ada Lovelace' };
    signals.solvedIds = Array.from({ length: 25 }, (_, i) => `p${i}`);
    signals.completedCourseIds = ['course-1'];
    resetClaimedCredentialsForTests();
    claimCertification.mockReset();
    listCredentials.mockReset();
    copyText.mockReset();
    copyText.mockResolvedValue(true);
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [] });
    enterCertifications.mockClear();
    enterPlans.mockClear();
    enterCourseMap.mockClear();
    enterLearn.mockClear();
    navigateToAppUrl.mockClear();
    promptSignIn.mockClear();
    refreshEntitlements.mockClear();
  });

  it('hides the vault when the certifications flag is off', () => {
    flags.certifications = false;
    render(<DashboardCertificates />);
    expect(screen.queryByRole('region', { name: 'Certificates' })).toBeNull();
  });

  it('renders a diploma for the next award and the track ladder', async () => {
    render(<DashboardCertificates />);

    expect(await screen.findByRole('heading', { name: 'DSA Foundations' })).toBeTruthy();
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Claim award' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /DSA Foundations/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /DSA Practitioner/ })).toBeTruthy();
  });

  it('restores a claimed diploma and opens the public verify page', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    render(<DashboardCertificates />);

    const view = await screen.findByRole('button', { name: 'View certificate' });
    fireEvent.click(view);
    expect(navigateToAppUrl).toHaveBeenCalledWith(
      expect.stringContaining('/verify/foundations-slug'),
    );
    expect(screen.getByText('This certifies that')).toBeTruthy();
    expect(screen.getByText('has been awarded')).toBeTruthy();
  });

  it('claims the ready award from the diploma', async () => {
    claimCertification.mockResolvedValue({ ok: true, status: 200, data: foundationsCred });
    personalization.options = [];
    render(<DashboardCertificates />);

    const claim = await screen.findByRole('button', { name: 'Claim award' });
    // A claim is a Pro credential, gated as the certifications page gates it.
    expect(personalization.options).toContainEqual(expect.objectContaining({ requiresPro: true }));
    fireEvent.click(claim);
    await waitFor(() => expect(claimCertification).toHaveBeenCalledWith('dsa-foundations'));
    expect(await screen.findByRole('button', { name: 'View certificate' })).toBeTruthy();
  });

  it('continues practice toward the next unmet rule', async () => {
    signals.solvedIds = [];
    signals.completedCourseIds = [];
    render(<DashboardCertificates />);

    fireEvent.click(await screen.findByRole('button', { name: 'Continue practice' }));
    expect(enterPlans).toHaveBeenCalledOnce();
  });

  it('goes to My Learning for a queue rule when the queue is not on this page', async () => {
    signals.solvedIds = Array.from({ length: 100 }, (_, i) => `p${i}`);
    signals.completedCourseIds = ['course-1', 'course-2', 'course-3'];
    render(<DashboardCertificates />);

    fireEvent.click(await screen.findByRole('button', { name: /DSA Practitioner/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to today’s queue' }));
    expect(enterLearn).toHaveBeenCalledOnce();
  });

  it('keeps the zero state to a compact row — no diploma before something is claimable', async () => {
    signals.solvedIds = [];
    signals.completedCourseIds = [];
    render(<DashboardCertificates />);

    expect(await screen.findByText(/toward your first award/)).toBeTruthy();
    expect(screen.queryByText('This certifies that')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Claim award' })).toBeNull();
    // The ladder chips and the full-tracks link stay reachable.
    expect(screen.getByRole('button', { name: /DSA Practitioner/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All tracks' })).toBeTruthy();
  });

  it('serves a fresh claimed list to the next mount without asking again', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    const first = render(<DashboardCertificates />);
    expect(await screen.findByRole('button', { name: 'View certificate' })).toBeTruthy();
    first.unmount();

    render(<DashboardCertificates />);
    expect(await screen.findByRole('button', { name: 'View certificate' })).toBeTruthy();
    expect(listCredentials).toHaveBeenCalledOnce();
  });

  it('does not treat a stale remembered list as known when its re-read fails', async () => {
    const first = render(<DashboardCertificates />);
    expect(await screen.findByRole('button', { name: 'Claim award' })).toBeTruthy();
    first.unmount();

    // Another device may have claimed the award since; the re-read fails.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    listCredentials.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    render(<DashboardCertificates />);

    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Claim award' })).toBeNull();
    expect(listCredentials).toHaveBeenCalledTimes(2);
  });

  it('opens the full ladder from All tracks', async () => {
    render(<DashboardCertificates />);
    fireEvent.click(await screen.findByRole('button', { name: 'All tracks' }));
    expect(enterCertifications).toHaveBeenCalledOnce();
  });

  it('withholds Claim and offers a retry when the credential list fails', async () => {
    listCredentials.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    render(<DashboardCertificates />);

    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.queryByRole('button', { name: 'Claim award' })).toBeNull();
    expect(screen.getByText(/could not load your claimed awards/i)).toBeTruthy();

    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [] });
    fireEvent.click(retry);
    expect(await screen.findByRole('button', { name: 'Claim award' })).toBeTruthy();
  });

  it('loads a Free account’s previously claimed award', async () => {
    personalization.canMark = false;
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    try {
      render(<DashboardCertificates />);
      expect(await screen.findByRole('button', { name: 'View certificate' })).toBeTruthy();
      expect(listCredentials).toHaveBeenCalledOnce();
      expect(screen.queryByText(/could not load your claimed awards/i)).toBeNull();
    } finally {
      personalization.canMark = true;
    }
  });

  it.each([false, true])('loads awards independently of plan access (Pro: %s)', async (canMark) => {
    personalization.canMark = canMark;
    personalization.pending = true;
    const { rerender } = render(<DashboardCertificates />);
    await waitFor(() => expect(listCredentials).toHaveBeenCalledOnce());

    personalization.pending = false;
    rerender(<DashboardCertificates />);
    expect(listCredentials).toHaveBeenCalledOnce();
  });

  it('lets a Free account with a claim allowance claim instead of pitching Pro', async () => {
    personalization.canMark = false;
    claimMeter.value = { unlimited: false, limit: 1 };
    claimCertification.mockResolvedValue({ ok: true, status: 200, data: foundationsCred });
    try {
      render(<DashboardCertificates />);
      expect(screen.queryByRole('button', { name: 'Get Pro to claim this award' })).toBeNull();
      fireEvent.click(await screen.findByRole('button', { name: 'Claim award' }));
      await waitFor(() => expect(claimCertification).toHaveBeenCalledWith('dsa-foundations'));
      // The allowance was spent server-side: the meter is re-read so the next
      // card does not offer a claim the server will refuse.
      await waitFor(() => expect(refreshEntitlements).toHaveBeenCalledTimes(1));
    } finally {
      personalization.canMark = true;
      claimMeter.value = null;
    }
  });

  it('does not re-read entitlements after a Pro claim', async () => {
    claimCertification.mockResolvedValue({ ok: true, status: 200, data: foundationsCred });
    render(<DashboardCertificates />);
    fireEvent.click(await screen.findByRole('button', { name: 'Claim award' }));
    await waitFor(() => expect(claimCertification).toHaveBeenCalledWith('dsa-foundations'));
    await screen.findAllByRole('button', { name: 'View certificate' });
    expect(refreshEntitlements).not.toHaveBeenCalled();
  });

  it('restores a claim-allowance account’s claimed award after a reload', async () => {
    personalization.canMark = false;
    claimMeter.value = { unlimited: false, limit: 1 };
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    try {
      render(<DashboardCertificates />);
      await waitFor(() => expect(listCredentials).toHaveBeenCalled());
      await screen.findAllByText(/DSA/);
      expect(screen.queryByRole('button', { name: 'Claim award' })).toBeNull();
    } finally {
      personalization.canMark = true;
      claimMeter.value = null;
    }
  });

  it('names a spent Free claim allowance instead of the Pro requirement', async () => {
    personalization.canMark = false;
    claimMeter.value = { unlimited: false, limit: 1 };
    claimCertification.mockResolvedValue({ ok: false, status: 402, error: 'limit' });
    try {
      render(<DashboardCertificates />);
      fireEvent.click(await screen.findByRole('button', { name: 'Claim award' }));
      expect(await screen.findByText(/used your free award claims/i)).toBeTruthy();
    } finally {
      personalization.canMark = true;
      claimMeter.value = null;
    }
  });

  it('resets claim actions when the learner picks another track', async () => {
    claimCertification.mockResolvedValue({ ok: false, status: 503, error: 'signing down' });
    render(<DashboardCertificates />);

    fireEvent.click(await screen.findByRole('button', { name: 'Claim award' }));
    expect(await screen.findByText(/Credential signing is not configured/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /DSA Practitioner/ }));
    expect(screen.queryByText(/Credential signing is not configured/i)).toBeNull();
    expect(await screen.findByRole('button', { name: 'Continue practice' })).toBeTruthy();
  });

  it('copies the public verify link from a claimed diploma', async () => {
    listCredentials.mockResolvedValue({ ok: true, status: 200, data: [foundationsCred] });
    render(<DashboardCertificates />);

    fireEvent.click(await screen.findByRole('button', { name: 'Copy share link' }));
    expect(copyText).toHaveBeenCalledWith('https://example.test/verify/foundations-slug');
    expect(await screen.findByRole('button', { name: 'Link copied' })).toBeTruthy();
  });
});
