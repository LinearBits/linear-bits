// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import type { ProgressData } from '@/store/persistence';
import { setBookmarks } from '@/store/persistence/bookmarks';
import { clearItemNote, setItemNote } from '@/store/persistence/notes';
import { writeStorageText } from '@/store/persistence/storage';
import { LAST_ITEM_KEY } from '@/store/workspace/workspaceConstants';
import type { RunQueueLeg, RunQueueStep } from './DashboardRunQueue';

// Entitled by default (RunStudioBody.test precedent); flipped per test.
const memorizationState = { allowed: true, resolved: true };
const experimentState = {
  calls: [] as Array<{ eligible: boolean; key: string }>,
  variant: 'control' as 'control' | 'focused',
};
const recommendationState: { value: Record<string, unknown> | null } = { value: null };
const stripProps: {
  readiness?: number;
  onRequestPlanOpen?: () => void;
} = {};
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => ({
    allowed: memorizationState.allowed,
    resolved: memorizationState.resolved,
  }),
}));

const runQueueProps: {
  steps: RunQueueStep[];
  legs: RunQueueLeg[];
  onUpdateProfile?: ((next: Record<string, unknown>) => void) | undefined;
} = { steps: [], legs: [] };
vi.mock('./DashboardRunQueue', () => ({
  DashboardRunQueue: (props: typeof runQueueProps) => {
    runQueueProps.steps = props.steps;
    runQueueProps.legs = props.legs;
    runQueueProps.onUpdateProfile = props.onUpdateProfile;
    return <div data-testid="run-queue" />;
  },
}));

vi.mock('./DashboardStrip', () => ({
  DashboardStrip: (props: { readiness: number; onRequestPlanOpen: () => void }) => {
    Object.assign(stripProps, props);
    return <div data-testid="strip" data-readiness={props.readiness} />;
  },
}));
vi.mock('@/lib/analytics/useExperimentVariant', () => ({
  useExperimentVariant: (key: string, eligible: boolean) => {
    experimentState.calls.push({ eligible, key });
    return experimentState.variant;
  },
}));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));
// Needs an AuthProvider for its picker; the harness has none, and the seed it
// receives is the thing worth asserting anyway.
vi.mock('@/shell/ProfileCharacterAvatar', () => ({
  ProfileCharacterAvatar: ({ seed, hero }: { seed: string; hero?: boolean }) => (
    <img data-testid="learner-portrait" data-seed={seed} data-hero={hero ? 'true' : undefined} />
  ),
}));
vi.mock('./DrawerProgressDeck', () => ({ default: () => <div data-testid="progress-deck" /> }));
vi.mock('./DrawerLibraryDeck', () => ({ default: () => <div data-testid="library-deck" /> }));
vi.mock('./DashboardReviewsWidget', () => ({
  DashboardReviewsWidget: () => <div data-testid="reviews" />,
}));
vi.mock('./DashboardWeakSpotsWidget', () => ({
  DashboardWeakSpotsWidget: () => <div data-testid="weak" />,
}));
const welcomeState = { firstRun: false };
vi.mock('./DashboardWelcomeCard', () => ({
  DashboardWelcomeCard: () => <div data-testid="welcome" />,
}));
vi.mock('@/store/learn/firstRunLearner', () => ({
  isFirstRunLearner: () => welcomeState.firstRun,
}));
vi.mock('./mistakes/DashboardMistakesPanel', () => ({ DashboardMistakesPanel: () => null }));
vi.mock('./DashboardWalletCard', () => ({ DashboardWalletCard: () => null }));
vi.mock('@/hooks/useProgression', () => ({
  useProgression: () => ({
    xp: 0,
    level: 1,
    levelInto: 0,
    levelSpan: 100,
    badges: [],
    earnedCount: 0,
    source: 'local',
  }),
  useDailyChallengeView: () => ({
    itemId: undefined,
    date: '2026-08-05',
    streak: 0,
    completedToday: false,
    declinedByServer: false,
    history: [],
  }),
}));
vi.mock('./learningTools', () => ({
  selectDailyChallenge: () => undefined,
}));
vi.mock('@/hooks/useServerRecommendations', () => ({
  useServerRecommendations: () => ({ recommendations: undefined, status: 'loading' as const }),
}));
vi.mock('@/hooks/useSkillMastery', () => ({ useSkillMasteryMap: () => ({}) }));
vi.mock('@/domain/learn/recommendationSignals', () => ({
  buildRecommendationSignals: () => ({}),
}));
// A fresh object per call, as the real selector builds one on every recompute.
vi.mock('@/domain/learn/recommendations', () => ({
  selectLearningRecommendation: () => recommendationState.value && { ...recommendationState.value },
  isMlRankedPolicy: (policy?: string) =>
    policy === 'learned-rank-v1' || policy === 'signal-rank-v1',
}));
const practiceBlocked = { all: false };
const billingHold = vi.hoisted(() => ({ value: null as 'pending' | 'unconfirmed' | null }));
vi.mock('@/surfaces/commerce/billing/cards/ContentLockChip', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/commerce/billing/cards/ContentLockChip')>();
  return { ...actual, useLockHold: () => billingHold.value };
});
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useIsPracticeBlocked: () => () => practiceBlocked.all,
}));
const planLocks = vi.hoisted(() => new Set<string>());
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>();
  return {
    ...actual,
    useFeaturePlanAccess: (feature: Parameters<typeof actual.useFeaturePlanAccess>[0]) => {
      const access = actual.useFeaturePlanAccess(feature);
      return planLocks.has(feature) ? { ...access, open: false, locked: true } : access;
    },
  };
});
const flagsOff = vi.hoisted(() => new Set<string>());
const jobsAccess = vi.hoisted(() => ({ allowed: true }));
vi.mock('@/hooks/useJobsAccess', () => ({ useJobsAccess: () => jobsAccess.allowed }));
const jobsResume = vi.hoisted(() => ({
  latest: null as null | { title: string; score: { overallScore: number } },
  account: undefined as string | null | undefined,
}));
// No AuthProvider by default (a guest); one test signs a member in.
const signedIn = vi.hoisted(() => ({ auth: null as null | Record<string, unknown> }));
vi.mock('@/platform/session/authContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/session/authContext')>();
  return {
    ...actual,
    useAuthOptional: () => signedIn.auth ?? actual.useAuthOptional(),
  };
});
vi.mock('@/surfaces/career/resume/lib/useLatestJobsResume', () => ({
  useLatestJobsResume: (account: string | null) => {
    jobsResume.account = account;
    return account ? jobsResume.latest : null;
  },
}));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return {
    ...actual,
    useFeatureGate: () => (keys: readonly string[]) => keys.every((key) => !flagsOff.has(key)),
  };
});
const profileState: { profile: unknown } = { profile: null };
const saveLearnProfile = vi.hoisted(() => vi.fn());
vi.mock('@/store/persistence/learnProfile', () => ({
  useLearnProfile: () => ({ profile: profileState.profile }),
  useDeviceLearnProfile: () => ({ profile: profileState.profile }),
  saveLearnProfile,
}));
vi.mock('@/store/persistence/learningEventQueue', () => ({
  recordLearningEvent: vi.fn(),
  // The notes store scopes its delete tombstones by this; the census test writes notes.
  learningEventQueueScope: () => 'test',
}));
// Real insights, counted: the profile memo test asserts how often they rebuild.
vi.mock('./learningInsights', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./learningInsights')>();
  return { ...actual, buildLearningInsights: vi.fn(actual.buildLearningInsights) };
});

import { LearningCommandCenter } from './LearningCommandCenter';
import { buildLearningInsights } from './learningInsights';
import { track } from '@/lib/analytics/track';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';

// One due card so buildLearningInsights produces the "Review 1 due card" mission.
const srs = {
  cards: {
    'two-sum-sorted': {
      problemId: 'two-sum-sorted',
      due: Date.now() - 1000,
      intervalDays: 1,
      reps: 2,
    },
  },
};

function centerElement(
  progress: ProgressData = { stats: {}, mistakes: [] },
  onOpenProblem = vi.fn(),
  onEnterMap = vi.fn(),
) {
  return (
    <LearningCommandCenter
      progress={progress}
      readings={{ readings: {} }}
      assessments={{ results: {} }}
      srs={srs}
      weekDone={2}
      weeklyGoal={5}
      activityDays={{}}
      streak={1}
      onOpenProblem={onOpenProblem}
      onEnterPlans={vi.fn()}
      onEnterMap={onEnterMap}
      onEnterMobile={vi.fn()}
      onWeeklyGoalChange={vi.fn()}
    />
  );
}

function renderCenter(
  progress: ProgressData = { stats: {}, mistakes: [] },
  onOpenProblem = vi.fn(),
  onEnterMap = vi.fn(),
) {
  return {
    onEnterMap,
    ...render(centerElement(progress, onOpenProblem, onEnterMap)),
  };
}

describe('LearningCommandCenter', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', undefined);
    localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    runQueueProps.steps = [];
    runQueueProps.legs = [];
    experimentState.calls = [];
    experimentState.variant = 'control';
    practiceBlocked.all = false;
    billingHold.value = null;
    recommendationState.value = null;
    profileState.profile = null;
    welcomeState.firstRun = false;
    flagsOff.clear();
    jobsAccess.allowed = true;
    planLocks.clear();
    Object.keys(stripProps).forEach((key) => delete stripProps[key as keyof typeof stripProps]);
    vi.mocked(track).mockClear();
    vi.mocked(recordLearningEvent).mockClear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('rebuilds the insights for the fields they read, not for the target role', () => {
    const progress: ProgressData = { stats: {}, mistakes: [] };
    const readings = { readings: {} };
    const assessments = { results: {} };
    const activityDays = {};
    const noop = vi.fn();
    const element = () => (
      <LearningCommandCenter
        progress={progress}
        readings={readings}
        assessments={assessments}
        srs={srs}
        weekDone={2}
        weeklyGoal={5}
        activityDays={activityDays}
        streak={1}
        onOpenProblem={noop}
        onEnterPlans={noop}
        onEnterMap={noop}
        onEnterMobile={noop}
        onWeeklyGoalChange={noop}
      />
    );
    const view = render(element());
    const builds = vi.mocked(buildLearningInsights).mock.calls.length;
    expect(builds).toBeGreaterThan(0);

    // A role edit re-normalizes the profile into a new object; the build reads
    // none of it, so it must not walk the catalog again.
    profileState.profile = { targetRole: 'Staff engineer' };
    view.rerender(element());
    expect(vi.mocked(buildLearningInsights).mock.calls.length).toBe(builds);

    profileState.profile = { targetRole: 'Staff engineer', dailyMinutes: 45 };
    view.rerender(element());
    expect(vi.mocked(buildLearningInsights).mock.calls.length).toBe(builds + 1);
  });

  it('leads with the learner portrait, and keeps the guide as a byline', async () => {
    renderCenter();
    const card = screen.getByRole('region', { name: 'Your learning' });

    // The masthead is the learner's OWN account image, served at hero size.
    const portrait = await screen.findByTestId('learner-portrait');
    expect(card.contains(portrait)).toBe(true);
    expect(portrait.getAttribute('data-hero')).toBe('true');

    // The guide is demoted from a portrait to a line of text under the name.
    const byline = screen.getByRole('button', { name: /Guided by Buffer/ });
    expect(card.contains(byline)).toBe(true);
    expect(byline.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('greets a first-run learner inside the learner card, not as a second card', () => {
    welcomeState.firstRun = true;
    renderCenter();
    const card = screen.getByRole('region', { name: 'Your learning' });
    expect(card.contains(screen.getByTestId('welcome'))).toBe(true);
    // The hero stands down while the welcome is the focal point — one
    // introduction, one primary action.
    expect(screen.queryByText('Next up')).toBeNull();
  });

  it('records no recommendation impression while first-run hides the hero', () => {
    welcomeState.firstRun = true;
    recommendationState.value = {
      contractVersion: 1,
      dismissible: true,
      feedbackOptions: ['helpful', 'not_helpful', 'too_easy', 'too_hard'],
      id: 'recommendation-1',
      itemId: 'three-sum-core',
      policyVersion: 'test-policy',
      reason: 'Matches your current learning goal.',
      reasonCode: 'next_core_activity',
      title: 'Three Sum',
    };
    renderCenter();

    // Nothing displayed the recommendation, so nothing may log an impression
    // that could never convert.
    expect(recordLearningEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ recommendationAction: 'impression' }),
      expect.anything(),
    );
  });

  it('records one impression per shown recommendation, not one per recompute', () => {
    recommendationState.value = {
      contractVersion: 1,
      dismissible: true,
      feedbackOptions: ['helpful', 'not_helpful', 'too_easy', 'too_hard'],
      id: 'recommendation-1',
      itemId: 'three-sum-core',
      policyVersion: 'test-policy',
      reason: 'Matches your current learning goal.',
      reasonCode: 'next_skill',
      title: 'Three Sum',
    };
    const { rerender } = renderCenter();
    // A store write (here a fresh progress blob) rebuilds the recommendation
    // object under the same id — still the one recommendation on screen.
    rerender(centerElement({ stats: {}, mistakes: [] }));
    rerender(centerElement({ stats: {}, mistakes: [] }));

    const impressions = vi
      .mocked(recordLearningEvent)
      .mock.calls.filter(([event]) => event.recommendationAction === 'impression');
    expect(impressions).toHaveLength(1);
    expect(impressions[0]?.[0]).toMatchObject({
      itemId: 'three-sum-core',
      recommendationId: 'recommendation-1',
      policyVersion: 'test-policy',
    });
  });

  it('counts only written notes in the library census, as the notes panel does', () => {
    setBookmarks(['two-sum-sorted']);
    setItemNote('binary-search', 'remember the mid overflow');
    // Erasing a note in an editor leaves an empty entry behind.
    setItemNote('two-sum-sorted', '');
    try {
      renderCenter();
      expect(document.body.textContent).toContain('1 saved · 1 note');
      expect(document.body.textContent).not.toContain('2 notes');
    } finally {
      clearItemNote('binary-search');
      clearItemNote('two-sum-sorted');
      setBookmarks([]);
    }
  });

  it('merges a profile edit into the stored profile without dropping what it does not know', () => {
    profileState.profile = { targetCompanyId: 'future-co', futureField: 'kept', dailyMinutes: 20 };
    saveLearnProfile.mockClear();
    renderCenter();
    runQueueProps.onUpdateProfile!({ dailyMinutes: 45 });
    expect(saveLearnProfile).toHaveBeenCalledWith({
      targetCompanyId: 'future-co',
      futureField: 'kept',
      dailyMinutes: 45,
    });
  });

  it('honours a chosen guide and drops the queue badges when they are turned off', () => {
    renderCenter();
    expect(runQueueProps.steps.some((step) => step.guide)).toBe(true);

    profileState.profile = { guideId: 'dex', guideChips: false };
    renderCenter();
    expect(
      screen.getAllByRole('button', { name: /Guided by Dex · Graph Observatory/ }).length,
    ).toBeGreaterThan(0);
    expect(runQueueProps.steps.some((step) => step.guide)).toBe(false);
  });

  it('renders the card, run queue and open widgets as one composition — no tabs', () => {
    renderCenter();
    expect(screen.getByRole('region', { name: 'My Learning Studio' })).toBeTruthy();
    const strip = screen.getByTestId('strip');
    expect(screen.getByRole('region', { name: 'Your learning' }).contains(strip)).toBe(false);
    expect(screen.getByTestId('run-queue')).toBeTruthy();
    // Past first-run the hero is up, pointing at today's first mission.
    expect(screen.getByText('Next up')).toBeTruthy();
    expect(screen.getByTestId('reviews')).toBeTruthy();
    expect(screen.getByTestId('weak')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Study activity' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Your space' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Today’s Focus Queue' })).toBeTruthy();
    expect(screen.queryByTestId('certificates')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('keeps what needs attention above every fold, and folds only the rest', () => {
    renderCenter();
    const alerts = screen.getByRole('region', { name: 'Alerts' });
    const today = screen.getByRole('region', { name: 'Today' });
    const reviews = screen.getByTestId('reviews');
    const progress = screen.getByText('Your progress');
    const following = Node.DOCUMENT_POSITION_FOLLOWING;

    expect(alerts.compareDocumentPosition(today) & following).toBeTruthy();
    expect(today.compareDocumentPosition(reviews) & following).toBeTruthy();
    expect(reviews.compareDocumentPosition(progress) & following).toBeTruthy();
  });

  it('closes both drawers by default and mounts their decks only on first open', () => {
    const { container } = renderCenter();
    const drawers = container.querySelectorAll('details.lw-drawer');
    expect(drawers).toHaveLength(2);
    for (const drawer of drawers) expect((drawer as HTMLDetailsElement).open).toBe(false);
    // Nothing inside has been paid for yet.
    expect(screen.queryByTestId('progress-deck')).toBeNull();
    expect(screen.queryByTestId('library-deck')).toBeNull();
  });

  it('queues the review step when entitled', () => {
    renderCenter();
    expect(runQueueProps.steps.some((step) => step.id === 'mission-review')).toBe(true);
  });

  it('vacates the review step when locked but keeps other missions', () => {
    memorizationState.allowed = false;
    renderCenter();
    expect(runQueueProps.steps.some((step) => step.id === 'mission-review')).toBe(false);
    expect(runQueueProps.steps.some((step) => step.id.startsWith('mission-'))).toBe(true);
  });

  it('always includes the daily challenge step', () => {
    renderCenter();
    const daily = runQueueProps.steps.find((step) => step.id === 'daily');
    expect(daily).toBeTruthy();
    // No item resolved in this harness — the step is locked, never hidden.
    expect(daily?.locked).toBe(true);
  });

  it('marks the resume step done once the resumed item is completed', () => {
    writeStorageText(LAST_ITEM_KEY, 'three-sum-core');
    const { unmount } = renderCenter();
    expect(runQueueProps.steps.find((step) => step.id === 'resume')?.done).toBeUndefined();
    unmount();

    // Completion requires a current verified run, not a legacy mastered latch.
    renderCenter({
      stats: {
        'three-sum-core': {
          attempts: 1,
          correct: 1,
          streak: 1,
          bestStreak: 1,
          mastered: true,
          runPassed: true,
          runPassedVersion: '1.0.0',
        },
      },
      mistakes: [],
    });
    expect(runQueueProps.steps.find((step) => step.id === 'resume')?.done).toBe(true);
  });

  it('drops a previous account’s resume item when local learning state is cleared', () => {
    writeStorageText(LAST_ITEM_KEY, 'three-sum-core');
    const view = renderCenter();
    expect(runQueueProps.steps.find((step) => step.id === 'resume')?.itemId).toBe('three-sum-core');

    localStorage.removeItem(LAST_ITEM_KEY);
    view.rerender(centerElement());
    expect(runQueueProps.steps.find((step) => step.id === 'resume')).toBeUndefined();
  });

  it('does not repeat the same journey as both a topic and a course leg', () => {
    renderCenter();
    const ids = runQueueProps.legs.map((leg) => leg.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('enrolls only an enabled recommendation CTA and renders either accessible label', () => {
    renderCenter();
    expect(experimentState.calls.at(-1)).toEqual({
      eligible: false,
      key: 'dashboard-primary-cta-copy',
    });

    recommendationState.value = {
      contractVersion: 1,
      dismissible: true,
      feedbackOptions: ['helpful', 'not_helpful', 'too_easy', 'too_hard'],
      id: 'recommendation-1',
      itemId: 'three-sum-core',
      policyVersion: 'test-policy',
      reason: 'Matches your current learning goal.',
      reasonCode: 'next_skill',
      title: 'Three Sum',
    };
    experimentState.variant = 'focused';
    renderCenter();

    expect(experimentState.calls.at(-1)).toEqual({
      eligible: true,
      key: 'dashboard-primary-cta-copy',
    });
    expect(screen.getByRole('button', { name: 'Start focused practice' })).toBeTruthy();
    expect(screen.getByText('Matches your current learning goal.')).toBeTruthy();
    expect(screen.getByText('Why this?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeTruthy();
  });

  it('attributes the hero CTA once and records the recommendation start', () => {
    const onOpenProblem = vi.fn();
    recommendationState.value = {
      contractVersion: 1,
      dismissible: true,
      feedbackOptions: ['helpful', 'not_helpful', 'too_easy', 'too_hard'],
      id: 'recommendation-1',
      itemId: 'three-sum-core',
      policyVersion: 'test-policy',
      reason: 'Matches your current learning goal.',
      reasonCode: 'next_skill',
      title: 'Three Sum',
    };
    experimentState.variant = 'focused';
    renderCenter({ stats: {}, mistakes: [] }, onOpenProblem);

    fireEvent.click(screen.getByRole('button', { name: 'Start focused practice' }));
    expect(onOpenProblem).toHaveBeenLastCalledWith('three-sum-core');
    expect(track).toHaveBeenCalledWith('dashboard_primary_cta_click', {
      context: 'recommendation',
      variant: 'focused',
    });
    expect(
      vi.mocked(track).mock.calls.filter(([event]) => event === 'dashboard_primary_cta_click'),
    ).toHaveLength(1);
    expect(recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ recommendationAction: 'started', itemId: 'three-sum-core' }),
    );
  });

  it('mirrors recommendation feedback and dismissal without recommendation identifiers', () => {
    recommendationState.value = {
      contractVersion: 1,
      dismissible: true,
      feedbackOptions: ['helpful', 'not_helpful', 'too_easy', 'too_hard'],
      id: 'recommendation-1',
      itemId: 'three-sum-core',
      policyVersion: 'test-policy',
      reason: 'Matches your current learning goal.',
      reasonCode: 'next_skill',
      title: 'Three Sum',
    };
    renderCenter();

    fireEvent.click(screen.getByText('Why this?'));
    fireEvent.click(screen.getByRole('button', { name: 'Helpful' }));
    expect(track).toHaveBeenCalledWith('dashboard_recommendation_action', {
      action: 'feedback',
      context: 'recommendation',
      feedback: 'helpful',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(track).toHaveBeenCalledWith('dashboard_recommendation_action', {
      action: 'dismissed',
      context: 'recommendation',
    });
  });

  it('badges the latest Jobs résumé’s strength for a member who can open Jobs', () => {
    renderCenter();
    // A guest never reads Jobs résumés.
    expect(jobsResume.account).toBeNull();
    cleanup();

    signedIn.auth = { userId: 'member-1', isAnonymous: false, profile: null };
    jobsResume.latest = { title: 'Backend', score: { overallScore: 81 } };
    // A member's dashboard also asks billing for its catalog; answer "none".
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('null', { status: 404 }));
    try {
      renderCenter();
      expect(jobsResume.account).toBe('member-1');
      expect(screen.getByText('Strength 81/100').getAttribute('title')).toContain('Backend');
    } finally {
      fetchSpy.mockRestore();
      signedIn.auth = null;
      jobsResume.latest = null;
    }
  });

  it('offers only the career and studio links whose routes are switched on', () => {
    const view = renderCenter();
    const card = () => screen.queryByTestId('career-collab-ai-card');
    const links = () =>
      Array.from(card()?.querySelectorAll('button') ?? []).map((button) =>
        button.textContent?.trim(),
      );
    expect(links()).toEqual(['Résumé Studio', 'Mock from Resume', 'Collab & Boards', 'ML & Coach']);

    // The résumé studio is a page of Jobs: it follows Jobs access, not the
    // interview-room analysis that feeds the mock.
    jobsAccess.allowed = false;
    view.rerender(centerElement());
    expect(links()).toEqual(['Mock from Resume', 'Collab & Boards', 'ML & Coach']);

    jobsAccess.allowed = true;
    flagsOff.add('jobs');
    flagsOff.add('resume_studio');
    flagsOff.add('learning_analytics');
    view.rerender(centerElement());
    expect(links()).toEqual(['Collab & Boards']);

    flagsOff.add('interview');
    view.rerender(centerElement());
    expect(card()).toBeNull();
  });

  it('pins the Pro lock to the canvas-held studio links, keeping their icons', () => {
    const view = renderCenter();
    const button = (name: RegExp) =>
      within(screen.getByTestId('career-collab-ai-card')).getByRole('button', { name });
    expect(button(/^Mock from Resume$/).querySelector('[data-pro-lock]')).toBeNull();
    expect(button(/^Collab & Boards$/).querySelector('[data-pro-lock]')).toBeNull();

    planLocks.add('canvas');
    view.rerender(centerElement());
    const mock = button(/^Mock from Resume \(locked\)$/);
    expect(mock.querySelector('.lucide-sparkles')).toBeTruthy();
    expect(mock.querySelector('[data-pro-lock]')).toBeTruthy();
    const collab = button(/^Collab & Boards \(locked\)$/);
    expect(collab.querySelector('.lucide-users')).toBeTruthy();
    expect(collab.querySelector('[data-pro-lock]')).toBeTruthy();
    expect(button(/^Résumé Studio$/).querySelector('[data-pro-lock]')).toBeNull();
  });

  it('never offers an enabled hero CTA that promises practice on a paywalled item', () => {
    // The mission picker's last resort can hand the hero a blocked item. The
    // click itself stays correct (it routes through the central wall), so the
    // invariant is about the promise: an ENABLED primary CTA must never read
    // like practice when the item behind it is locked.
    practiceBlocked.all = true;
    renderCenter({ stats: {}, mistakes: [] });

    const cta = document.querySelector<HTMLButtonElement>('.learn-card__cta');
    expect(cta).not.toBeNull();
    if (!cta!.hasAttribute('disabled')) {
      expect(cta!.textContent).toContain('Unlock to start');
    }
  });

  it('does not offer an unlock while the plan has not loaded', () => {
    billingHold.value = 'pending';
    practiceBlocked.all = true;
    const onOpenProblem = vi.fn();
    renderCenter({ stats: {}, mistakes: [] }, onOpenProblem);

    const cta = document.querySelector<HTMLButtonElement>('.learn-card__cta');
    expect(cta).not.toBeNull();
    expect(cta!.textContent).toContain('Checking your plan…');
    expect(cta!.textContent).not.toContain('Unlock');
    fireEvent.click(cta!);
    expect(onOpenProblem).not.toHaveBeenCalled();
  });

  it('does not offer an unlock when the plan could not be read', () => {
    billingHold.value = 'unconfirmed';
    practiceBlocked.all = true;
    const onOpenProblem = vi.fn();
    renderCenter({ stats: {}, mistakes: [] }, onOpenProblem);

    const cta = document.querySelector<HTMLButtonElement>('.learn-card__cta');
    expect(cta!.textContent).toContain('Plan could not be confirmed');
    expect(cta!.textContent).not.toContain('Unlock');
    fireEvent.click(cta!);
    expect(onOpenProblem).not.toHaveBeenCalled();
  });
});
