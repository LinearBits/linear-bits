import { STORAGE_KEYS } from '@/store/storageKeys';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { BrainCircuit, FileText, Sparkles, Users } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { copyText } from '@/platform/clipboard';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import {
  seedInterviewPrepFromResume,
  useResumeStudioState,
} from '@/surfaces/career/resume/lib/resumeStore';
import { useLatestJobsResume } from '@/surfaces/career/resume/lib/useLatestJobsResume';
import { useAccountCoachHighlightItems } from '@/store/user-prefs/coachHighlights';
import {
  type AssessmentData,
  type ProgressData,
  type ReadingData,
  type SrsData,
} from '@/store/persistence';
import { readStorageText } from '@/store/persistence/storage';
import { LAST_ITEM_KEY } from '@/store/workspace/workspaceConstants';
import { schedulableSrsCards, useDueCount, useReviewQueue } from '@/store/study';
import { useTypeAlongProgress } from '@/store/persistence/typeAlongProgress';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { useActiveReview } from '@/store/study/reviewSession';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useLockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAuthOptional } from '@/platform/session/authContext';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';
import {
  saveLearnProfile,
  useDeviceLearnProfile,
  useLearnProfile,
} from '@/store/persistence/learnProfile';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { DailyChallengeStrip } from '@/surfaces/learning/learn/marks/DailyChallengeStrip';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { cityBadgeForItem } from './city/learnCityDistricts';
import type { CompanionSignals } from './city/learnCompanion';
import { CommandCenterDrawers } from './CommandCenterDrawers';

// Its own chunk: learners Jobs is closed to never load the Jobs reads.
const DashboardJobsCard = lazy(() => import('./DashboardJobsCard'));
import { DashboardAlerts } from './DashboardAlerts';
import { DashboardReviewsWidget } from './DashboardReviewsWidget';
import { DashboardWeakSpotsWidget } from './DashboardWeakSpotsWidget';
const DashboardStudyInsightsWidget = lazy(() =>
  import('./DashboardStudyInsightsWidget').then((m) => ({
    default: m.DashboardStudyInsightsWidget,
  })),
);
import { LearnWidget } from './widgets/LearnWidget';
import { useDashboardAggregates } from './useDashboardAggregates';
import { DashboardRunQueue } from './DashboardRunQueue';
import { DashboardStrip } from './DashboardStrip';
import { DashboardActivityTrend } from './DashboardActivityTrend';
import { LearnerCard } from './LearnerCard';
import { DashboardWelcomeCard } from './DashboardWelcomeCard';
import { isFirstRunLearner } from '@/store/learn/firstRunLearner';
import { DashboardRunsCard } from './DashboardRunsCard';
import { HabitStrip } from './HabitStrip';
import { DashboardMistakesPanel } from './mistakes/DashboardMistakesPanel';
const SpacedMistakeJournalSection = lazy(() =>
  import('./mistakes/SpacedMistakeJournalSection').then((m) => ({
    default: m.SpacedMistakeJournalSection,
  })),
);
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useProgression } from '@/hooks/useProgression';
import { armStageCarry } from '@/store/study/studioStageCarry';
import { useCommandCenterDailyChallenge } from './learningCommandCenterDailyChallenge';
import {
  buildRunQueueLegs,
  buildRunQueueSteps,
  coachBriefText,
  featuredCourseJourneys,
  visibleMissions,
} from './learningCommandCenterModel';
import { useCommandCenterPrimaryAction } from './learningCommandCenterPrimaryAction';
import { useCommandCenterRecommendation } from './learningCommandCenterRecommendation';
import {
  buildLearningInsights,
  coachNextActionLine,
  daysUntilInterview,
  learningProfileWithEdit,
  normalizeLearningProfile,
  stateResolverFor,
} from './learningInsights';
import { DashboardWalletCard } from './DashboardWalletCard';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';
import './dashboard-command-center.css';

interface LearningCommandCenterProps {
  progress: ProgressData;
  readings: ReadingData;
  assessments: AssessmentData;
  srs: SrsData;
  weekDone: number;
  weeklyGoal: number;
  activityDays: Record<string, number>;
  streak: number;
  onOpenProblem: (id: string, options?: { stage?: string }) => void;
  onEnterPlans: () => void;
  onEnterMap: (courseId?: string) => void;
  onEnterMobile: () => void;
  onEnterOnboarding?: () => void;
  onWeeklyGoalChange: (value: number) => void;
}

export function LearningCommandCenter({
  progress,
  readings,
  assessments,
  srs,
  weekDone,
  weeklyGoal,
  activityDays,
  streak,
  onOpenProblem,
  onEnterPlans,
  onEnterMap,
  onEnterMobile,
  onEnterOnboarding,
  onWeeklyGoalChange,
}: LearningCommandCenterProps) {
  const auth = useAuthOptional();
  const workspaceNav = useOptionalWorkspaceNavigation();
  const openStudioTool = (href: string) => {
    if (workspaceNav) workspaceNav.navigateToAppUrl(href);
    else window.location.assign(href);
  };
  const { requireAccount } = usePersonalizationAccess();
  const entitlements = useOptionalEntitlements();
  const lockHold = useLockHold();
  const featureGate = useFeatureGate();
  const jobsAccess = useJobsAccess();
  // Each studio link only while its route is on: a dark flag lands on "unavailable".
  // The résumé studio is a page of Jobs; the ATS badge and the mock come from
  // the interview-room résumé analysis (`resume_studio`).
  const resumeLinkOn = jobsAccess && featureGate(ROUTE_FLAG_GATES.jobs.keys);
  const resumeAnalysisOn = featureGate(['resume_studio']);
  const mockLinkOn = resumeAnalysisOn && featureGate(ROUTE_FLAG_GATES.interview.keys);
  const collabLinkOn = featureGate(ROUTE_FLAG_GATES.interviews.keys);
  // Mock interviews and live boards sit behind the canvas plan wall.
  const canvasLocked = useFeaturePlanAccess('canvas').locked;
  const analyticsLinkOn = featureGate(ROUTE_FLAG_GATES.analytics.keys);
  const studioLinksOn = resumeLinkOn || mockLinkOn || collabLinkOn || analyticsLinkOn;
  const ownerId = auth?.userId ?? '';
  const resumeScope = ownerId && !auth?.isAnonymous ? ownerId : 'guest';
  const [resumeStudioState] = useResumeStudioState(resumeScope);
  // One résumé record: with Jobs open, the badge is the Jobs résumé's strength
  // (the score the résumé studio shows); otherwise the interview room's own.
  const jobsResume = useLatestJobsResume(
    resumeLinkOn && ownerId && !auth?.isAnonymous ? ownerId : null,
  );
  const resumeBadge = jobsResume
    ? {
        score: jobsResume.score.overallScore,
        title: `Strength of “${jobsResume.title}”, your latest résumé`,
      }
    : resumeAnalysisOn && resumeStudioState.atsScore
      ? {
          score: resumeStudioState.atsScore.overallScore,
          title: 'Strength of your interview-room résumé',
        }
      : null;
  const savedCoachItems = useAccountCoachHighlightItems(ownerId || null);
  const catalog = useLiveCatalog();
  const storedProfile = useLearnProfile();
  const deviceProfile = useDeviceLearnProfile();
  // Normalized on read, never on write: the raw value round-trips through sync so
  // a field a newer client added is preserved rather than flattened away here.
  // Company, date, and daily load live on the device even before Pro sync, so
  // today's queue can follow them. The rest of the profile stays on the
  // personalization scope.
  const profile = useMemo(() => {
    const scoped = normalizeLearningProfile(storedProfile.profile);
    const device = normalizeLearningProfile(deviceProfile.profile);
    return {
      ...scoped,
      targetCompanyId: device.targetCompanyId,
      interviewDate: device.interviewDate,
      dailyMinutes: device.dailyMinutes,
      prepWindow: device.prepWindow,
    };
  }, [deviceProfile.profile, storedProfile.profile]);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  // Owns the reset timer so navigating away mid-toast doesn't set state on an
  // unmounted dashboard (the tri-state here doesn't fit `useCopyFeedback`).
  const copyResetTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    },
    [],
  );
  const lastItemId = readStorageText(LAST_ITEM_KEY, null)?.trim() ?? '';
  // Bumped by the header's no-date chip; the queue opens its plan editor on change.
  const [planOpenRequest, setPlanOpenRequest] = useState(0);

  // A locked item must never be dealt as a daily challenge, a step or a CTA.
  const isPracticeBlocked = useIsPracticeBlocked();
  const { daily, withheldDailyId } = useCommandCenterDailyChallenge(
    catalog,
    progress,
    isPracticeBlocked,
  );
  const progression = useProgression();
  const typeAlong = useTypeAlongProgress();
  // Queue/count/run hooks are gated internally; this instance drives the
  // mission filter and the board's review readings.
  const memorization = useMemorizationEntitlement();
  const reviewQueue = useReviewQueue();
  const dueCount = useDueCount();
  const activeReview = useActiveReview(ownerId);
  const scheduled = useMemo(() => schedulableSrsCards(srs.cards, catalog), [catalog, srs]);
  // One resolver for every learning-state read on this page — insights, the
  // recommendation walk, the featured courses and the queue steps each resolved
  // the same items again, two of them uncached. Its cache is keyed on the Item
  // object, so a thin -> live catalog swap cannot serve a superseded item's state.
  const stateFor = useMemo(
    () =>
      stateResolverFor({
        progress,
        readings,
        assessments,
        srs,
        ...(typeAlong != null ? { typeAlong } : {}),
      }),
    [progress, readings, assessments, srs, typeAlong],
  );
  // The build reads four profile fields. Keying it on the whole profile made
  // every other field — the target role, guide settings — walk the catalog again.
  const insightProfile = useMemo(
    () => ({
      roleFocus: profile.roleFocus,
      experienceLevel: profile.experienceLevel,
      dailyMinutes: profile.dailyMinutes,
      interviewDate: profile.interviewDate,
      targetCompanyId: profile.targetCompanyId,
    }),
    [
      profile.roleFocus,
      profile.experienceLevel,
      profile.dailyMinutes,
      profile.interviewDate,
      profile.targetCompanyId,
    ],
  );
  const insights = useMemo(
    () =>
      buildLearningInsights({
        catalog,
        progress,
        readings,
        assessments,
        srs,
        typeAlong,
        weekDone,
        weeklyGoal,
        profile: insightProfile,
        scheduled,
        stateFor,
        reviewAllowed: memorization.allowed,
      }),
    [
      catalog,
      progress,
      readings,
      assessments,
      srs,
      typeAlong,
      weekDone,
      weeklyGoal,
      insightProfile,
      scheduled,
      stateFor,
      memorization.allowed,
    ],
  );
  // One place computes every review-derived reading, and the three-state
  // entitlement gate sits at that DATA seam: while the answer is outstanding
  // or withheld the numbers are never produced, so nothing downstream can leak
  // one by forgetting to check.
  const aggregates = useDashboardAggregates({
    catalog,
    srs,
    topicJourneys: insights.topicJourneys,
    scheduled,
  });
  const missions = useMemo(
    () => visibleMissions(insights.missions, catalog, activeReview, memorization.allowed),
    [catalog, insights, activeReview, memorization.allowed],
  );
  // Recomputed from the missions actually shown. `insights.todayMinutes` is the
  // pre-filter total, so a locked account — whose review mission is dropped
  // above — was still quoted the minutes for work it was not being given.
  const todayMinutes = useMemo(
    () => missions.reduce((sum, mission) => sum + mission.minutes, 0),
    [missions],
  );
  // What the plan editor and the copied brief may state. `insights` is built
  // from the RAW mission list, so for a locked account its agenda and minutes
  // still quote the review mission this page has stripped — a due count that
  // account is not allowed to see.
  const displayedInsights = useMemo(
    () => ({
      ...insights,
      todayMinutes,
      coachAgenda: [
        insights.coachAgenda[0] ?? '',
        insights.coachAgenda[1] ?? '',
        coachNextActionLine(missions[0]),
      ],
    }),
    [insights, missions, todayMinutes],
  );

  // First-run stands the hero down, so no recommendation is on screen — an
  // impression recorded then could never convert and pollutes the feedback loop.
  const firstRun = isFirstRunLearner(progress, activityDays, readings);
  // The welcome replaces the hero and the wallet card only while it is on
  // screen. Once dismissed (its X, or finishing /start) a learner with no
  // activity yet still needs a "next up" — otherwise the masthead is empty.
  const [welcomeDismissed, setWelcomeDismissed] = useState(
    () => readStorageText(STORAGE_KEYS.LEARN_WELCOME_DISMISSED, null) === '1',
  );
  const welcomeOpen = firstRun && !welcomeDismissed;
  const recommendation = useCommandCenterRecommendation({
    catalog,
    progressStats: progress.stats,
    stateFor,
    missions,
    reviewQueue,
    scheduled,
    isPracticeBlocked,
    heroShown: !welcomeOpen,
  });
  const days = daysUntilInterview(profile.interviewDate);
  const featuredCourses = useMemo(
    () => featuredCourseJourneys(catalog, (item) => stateFor(item).completed),
    [catalog, stateFor],
  );

  const updateProfile = (next: Partial<typeof profile>) => {
    if (!requireAccount()) return;
    // Into the store it writes to, never the normalized view of it.
    saveLearnProfile(learningProfileWithEdit(deviceProfile.profile, next));
  };

  const refreshPlan = () => void entitlements?.refresh?.();
  // The header's one next action. During first-run the welcome (inside the
  // guide card) is the focal point, so the hero stands down for that visit.
  const { hero, startMission } = useCommandCenterPrimaryAction({
    catalog,
    missions,
    recommendation,
    scheduled,
    ownerId,
    reviewAllowed: memorization.allowed,
    dueCount,
    activeReview,
    lockHold,
    isPracticeBlocked,
    heroShown: !welcomeOpen,
    onRefreshPlan: refreshPlan,
    onOpenProblem,
  });

  const copyCoachBrief = async () => {
    const ok = await copyText(coachBriefText(displayedInsights, missions));
    setCopyState(ok ? 'copied' : 'failed');
    if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    copyResetTimer.current = window.setTimeout(() => setCopyState('idle'), 1800);
  };

  const steps = buildRunQueueSteps({
    catalog,
    lastItem: lastItemId ? catalog.getItem(lastItemId) : undefined,
    daily,
    dailyItem: daily.itemId ? catalog.getItem(daily.itemId) : undefined,
    withheldDailyItem: withheldDailyId ? catalog.getItem(withheldDailyId) : undefined,
    missions,
    dueCount,
    activeReview,
    reviewAllowed: memorization.allowed,
    lockHold,
    isPracticeBlocked,
    isCompleted: (item) => stateFor(item).completed,
    // Guide chips only while the learner has left the badges on.
    guideFor: (itemId) =>
      itemId && profile.guideChips ? cityBadgeForItem(catalog, itemId) : undefined,
    onOpenProblem,
    // Arm the stage carry rather than the persisted position: the studio seeds
    // its opening stage from the URL (or a carry), so a saved position would no
    // longer be read and the card would open on Understand.
    onOpenDaily: (itemId) => {
      armStageCarry('overview');
      onOpenProblem(itemId);
    },
    onStartMission: (mission) => void startMission(mission),
    onRefreshPlan: refreshPlan,
  });
  // Computed once and shared: the widget's stat and the guide's signals.
  const doneCount = steps.filter((step) => step.done).length;
  const legs = buildRunQueueLegs({
    topicJourneys: insights.topicJourneys,
    courses: featuredCourses,
    isPracticeBlocked,
    onOpenProblem,
    onEnterMap,
  });

  const waypoint =
    insights.phase.id === 'rehearsal' || insights.phase.id === 'sprint'
      ? { guidance: insights.phase.guidance, onEnterPlans }
      : null;

  // Everything the guide is allowed to speak about, straight off the same
  // readings the strip and the queue render.
  const companionSignals: CompanionSignals = {
    firstRun,
    dueCount: memorization.allowed ? dueCount : 0,
    stepsDone: doneCount,
    stepsTotal: steps.length,
    todayMinutes,
    streak,
  };

  return (
    <section
      className="learning-command flex flex-col gap-5 w-full max-w-7xl mx-auto pb-10"
      aria-label="My Learning Studio"
      data-first-run={welcomeOpen ? 'true' : undefined}
    >
      {/* Top Banner: Real-time learning alerts & notices */}
      <DashboardAlerts
        dueToday={aggregates.due ? aggregates.due.forecast.today : null}
        memorization={aggregates.memorization}
        signedIn={Boolean(auth?.configured && auth.profile && !auth.isAnonymous)}
        streak={streak}
        activityDays={activityDays}
        progression={progression}
        dailyCompletedToday={daily.completedToday}
        dailyDeclinedByServer={daily.declinedByServer}
      />

      <QuotaWarningBanner />
      <ProAllowanceHud compact />

      {/* Prominent Hero: Learner Card with Next Action, Daily Challenge & Streak */}
      <section
        className="learn-studio-profile w-full"
        aria-label="Your learning profile and progress"
      >
        <LearnerCard
          accountSeed={auth?.profile?.avatar_seed}
          learnerLabel={profile.learnerName || auth?.profile?.display_name || ''}
          level={progression.level}
          readiness={insights.readiness}
          companionSettings={{
            guideId: profile.guideId,
            guideVoice: profile.guideVoice,
            learnerName: profile.learnerName,
            guideChips: profile.guideChips,
          }}
          companionSignals={companionSignals}
          onCompanionSave={(next) => updateProfile(next)}
          strip={<HabitStrip />}
          hero={hero}
          firstRun={welcomeOpen}
        >
          {welcomeOpen ? (
            <DashboardWelcomeCard
              onDismiss={() => setWelcomeDismissed(true)}
              onOpenProblem={onOpenProblem}
              onEnterPlans={onEnterPlans}
              onEnterMobile={onEnterMobile}
              {...(onEnterOnboarding ? { onEnterOnboarding } : {})}
            />
          ) : null}
        </LearnerCard>
      </section>

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (7 cols): Today's Focus Queue & Spaced Repetition Reviews */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <section className="learn-workbench" aria-labelledby="learn-workbench-title">
            <header className="learn-workbench__header mb-3">
              <div className="learn-workbench__title">
                <span>Daily Practice</span>
                <h2 id="learn-workbench-title">Today’s Focus Queue</h2>
              </div>
              <p>Curated missions, algorithm drills, and today’s personalized study queue.</p>
            </header>

            <DailyChallengeStrip
              onOpenProblem={(id) => onOpenProblem(id)}
              isPracticeBlocked={isPracticeBlocked}
              className="mb-3"
            />

            <LearnWidget
              id="today"
              title="Today"
              stat={`${doneCount}/${steps.length} done${todayMinutes > 0 ? ` · ${todayMinutes} min planned` : ''}`}
              dataAttrs={tourAnchor(TOUR_ANCHORS.learnToday)}
            >
              <DashboardRunQueue
                steps={steps}
                legs={legs}
                waypoint={waypoint}
                daysToInterview={days}
                hasInterviewDate={profile.interviewDate !== ''}
                profile={profile}
                insights={displayedInsights}
                weeklyGoal={weeklyGoal}
                copyState={copyState}
                planOpenRequest={planOpenRequest}
                compact
                onUpdateProfile={updateProfile}
                onWeeklyGoalChange={onWeeklyGoalChange}
                onCopyCoachBrief={() => void copyCoachBrief()}
              />
            </LearnWidget>
          </section>

          {/* Spaced Repetition Reviews Deck */}
          <DashboardReviewsWidget
            due={aggregates.due}
            dueCount={dueCount}
            memorization={aggregates.memorization}
          />

          {/* Recent Mistakes Analysis */}
          <DashboardMistakesPanel onOpenProblem={onOpenProblem} />
          <Suspense fallback={null}>
            <SpacedMistakeJournalSection onOpenProblem={onOpenProblem} />
          </Suspense>
        </div>

        {/* Right Column (5 cols): Metrics Strip, Analytics, and Topic Decks */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Key Learning Metrics Strip */}
          <DashboardStrip
            readiness={insights.readiness}
            readinessLabel={insights.readinessLabel}
            coverage={insights.coverage}
            accuracy={insights.accuracy}
            attemptedCount={insights.attemptedCount}
            scopeLabel={insights.scopeLabel}
            phaseLabel={insights.phase.label}
            phaseId={insights.phase.id}
            daysToInterview={days}
            streak={streak}
            weekDone={weekDone}
            weeklyGoal={weeklyGoal}
            onRequestPlanOpen={() => setPlanOpenRequest((count) => count + 1)}
          />

          {/* Weak Spots & Strongest Patterns */}
          <DashboardWeakSpotsWidget
            focusAreas={insights.focusAreas}
            strongest={insights.strongest}
          />

          {/* Pad ML readings of the learner's own history; absent until one answers. */}
          <Suspense fallback={null}>
            <DashboardStudyInsightsWidget />
          </Suspense>

          {/* Consistency & Streak Heatmap */}
          <DashboardActivityTrend activityDays={activityDays} />

          {/* Credit & Runs cards (for signed-in accounts) */}
          {welcomeOpen ? null : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
              <DashboardRunsCard />
              <DashboardWalletCard />
            </div>
          )}

          {/* Career, Collaboration & AI Studio Hub */}
          {welcomeOpen || !studioLinksOn ? null : (
            <section
              aria-labelledby="learn-career-tools-title"
              className="rounded-lg border border-edge bg-panel p-4"
              data-testid="career-collab-ai-card"
            >
              <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
                  <h3
                    id="learn-career-tools-title"
                    className="text-sm font-semibold leading-snug text-ink"
                  >
                    Career, Collaboration & AI Studio
                  </h3>
                </div>
                {resumeBadge ? (
                  <span
                    className="rounded-full bg-accent/15 px-2 py-0.5 text-2xs font-bold tabular-nums text-accent"
                    title={resumeBadge.title}
                  >
                    Strength {resumeBadge.score}/100
                  </span>
                ) : null}
              </header>

              {resumeLinkOn && ownerId && !auth?.isAnonymous ? (
                <Suspense fallback={null}>
                  <DashboardJobsCard accountId={ownerId} />
                </Suspense>
              ) : null}

              <div className="learn-career-tools">
                {resumeLinkOn ? (
                  <button
                    type="button"
                    onClick={() => openStudioTool('/jobs/resumes')}
                    className="learn-career-tools__item"
                  >
                    <FileText className="size-4 shrink-0 text-accent" aria-hidden />
                    <span>Résumé Studio</span>
                  </button>
                ) : null}

                {mockLinkOn ? (
                  <button
                    type="button"
                    onClick={() => {
                      seedInterviewPrepFromResume(resumeScope);
                      openStudioTool('/interview?view=prep');
                    }}
                    className="learn-career-tools__item"
                  >
                    <ProLockGlyph locked={canvasLocked}>
                      <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
                    </ProLockGlyph>
                    <span>
                      Mock from Resume
                      {canvasLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
                    </span>
                  </button>
                ) : null}

                {collabLinkOn ? (
                  <button
                    type="button"
                    onClick={() => openStudioTool('/interviews')}
                    className="learn-career-tools__item"
                  >
                    <ProLockGlyph locked={canvasLocked}>
                      <Users className="size-4 shrink-0 text-accent" aria-hidden />
                    </ProLockGlyph>
                    <span>
                      Collab & Boards
                      {canvasLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
                    </span>
                  </button>
                ) : null}

                {analyticsLinkOn ? (
                  <button
                    type="button"
                    onClick={() => openStudioTool('/learn/analytics')}
                    className="learn-career-tools__item"
                  >
                    <BrainCircuit className="size-4 shrink-0 text-accent" aria-hidden />
                    <span>
                      ML & Coach{savedCoachItems.length > 0 ? ` (${savedCoachItems.length})` : ''}
                    </span>
                  </button>
                ) : null}
              </div>
            </section>
          )}

          {/* Expandable Topic Journeys & Decks */}
          <CommandCenterDrawers
            activityDays={activityDays}
            streak={streak}
            progression={progression}
            journeys={insights.topicJourneys}
            aggregates={aggregates}
            onEnterMap={onEnterMap}
            onOpenProblem={onOpenProblem}
          />
        </div>
      </div>
    </section>
  );
}
