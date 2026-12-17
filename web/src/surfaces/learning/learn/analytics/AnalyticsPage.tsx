import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { BarChart3, Award, Download, Layers, ArrowRight, Activity } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useProgress } from '@/store/persistence/progress';
import { useSrsData } from '@/store/persistence/srs';
import { useAssessments } from '@/store/persistence/assessments';
import { computeDayStreak, useActivity } from '@/store/persistence/activity';
import { useLearnProfile } from '@/store/persistence/learnProfile';
import { useCatalog } from '@/content/catalogLive';
import { reviewQueue } from '@/domain/learn/reviewQueue';
import { schedulableSrsCards } from '@/store/study/reviewCatalog';
import { useMinuteTick } from '@/store/study';
import { continueReviewSession, startReviewSession } from '@/store/study/reviewSession';
import { useAuthOptional } from '@/platform/session/authContext';
import { getStreakFreezes, type StreakFreezeSummary } from '@/platform/api/learningMistakeApi';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { ProCodeInsightsBar } from '@/surfaces/learning/learn/premium/ProCodeInsightsBar';
import { ProPerksShowcase } from '@/surfaces/commerce/billing/usage/ProPerksShowcase';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';
import { StandingLimitsPanel } from '@/surfaces/commerce/billing/usage/StandingLimitsPanel';
import { StreakFreezeShieldCard } from '../dashboard/mistakes/StreakFreezeShieldCard';
import { DashboardAnalyticsSuite } from '../dashboard/analytics/DashboardAnalyticsSuite';
import { DashboardCertificates } from '../dashboard/DashboardCertificates';
import { EcosystemPulseRow } from '../dashboard/pulse/EcosystemPulseRow';
import { useInterviewSessions } from '@/surfaces/career/interview/sessions';
import { useStudyBoardCreator } from '@/surfaces/career/interview/study/useStudyBoardCreator';
import type { LearnTabId } from '../dashboard/tabs/useLearnTab';
import { DashboardTagCloudWidget } from '../dashboard/cloud/DashboardTagCloudWidget';
import { weekActivityDays } from '../dashboard/progressSignals';
import { useAccountStreak } from '../dashboard/useAccountStreak';
import { refreshLearningStreak } from '@/platform/api/queries/learningStreakQueries';
import { MlAndCoachIntelligenceSection } from './MlAndCoachIntelligenceSection';
import { AnalyticsOverview } from './AnalyticsOverview';
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import './analytics-page.css';

type AnalyticsSection = 'suite' | 'certificates' | 'pulse';

function AnalyticsPulse({ onSelectTab }: { onSelectTab: (tab: LearnTabId) => void }) {
  const sessions = useInterviewSessions();
  const { createStudyBoard, quotaError } = useStudyBoardCreator(sessions.activeBoardCount);
  return (
    <EcosystemPulseRow
      onSelectTab={onSelectTab}
      onCreateStudyBoard={createStudyBoard}
      liveRoomCount={sessions.counts.live}
      roomCount={sessions.roomCount}
      createError={quotaError}
    />
  );
}

const SECTIONS: readonly { id: AnalyticsSection; label: string; icon: typeof Layers }[] = [
  { id: 'suite', label: 'Deep Visualizers', icon: Layers },
  { id: 'certificates', label: 'Credentials & Certificates', icon: Award },
  { id: 'pulse', label: 'Ecosystem Pulse', icon: Activity },
];

export function AnalyticsPage() {
  useDocumentTitle('Learning Analytics & Mastery — LinearBits');
  const { openProblem, enterPlans, enterScratch, enterLearn } = useWorkspaceNavigation();
  const scratchEnabled = useFeatureFlag('scratch');
  const { catalog } = useCatalog();
  const progress = useProgress();
  const srs = useSrsData();
  const activity = useActivity();
  const assessments = useAssessments();
  const { weeklyGoal } = useLearnProfile();
  const auth = useAuthOptional();
  const ownerId = auth?.userId ?? '';
  const streakOwner = ownerId ? `${ownerId}:${auth?.identityEpoch ?? 0}` : '';
  const [streakFreezes, setStreakFreezes] = useState<{
    owner: string;
    dates: string[];
    summary: StreakFreezeSummary | null;
  } | null>(null);
  useEffect(() => {
    if (!streakOwner) return;
    let active = true;
    void getStreakFreezes()
      .then((result) => {
        if (!active) return;
        setStreakFreezes({
          owner: streakOwner,
          dates: result.ok ? (result.data?.freezes ?? []) : [],
          summary: result.ok ? (result.data ?? null) : null,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [streakOwner]);
  const freezeDates = streakFreezes?.owner === streakOwner ? streakFreezes.dates : undefined;
  const freezeSummary = streakFreezes?.owner === streakOwner ? streakFreezes.summary : null;
  const memorization = useMemorizationEntitlement();
  const personalization = usePersonalizationAccess();
  // Same gate as useDashboardAggregates: no review number exists until the
  // entitlement has resolved AND allows it.
  const reviewsVisible = memorization.resolved && memorization.allowed;
  const reviewSrs = reviewsVisible ? srs : undefined;

  const [activeSection, setActiveSection] = useState<AnalyticsSection>('suite');
  const tabsId = useId();
  const tabRefs = useRef<Partial<Record<AnalyticsSection, HTMLButtonElement | null>>>({});
  const tabId = (section: AnalyticsSection) => `${tabsId}-${section}-tab`;
  const panelId = (section: AnalyticsSection) => `${tabsId}-${section}-panel`;
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = SECTIONS.findIndex((section) => section.id === activeSection);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % SECTIONS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + SECTIONS.length) % SECTIONS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = SECTIONS.length - 1;
    const target = next === null ? undefined : SECTIONS[next];
    if (!target) return;
    event.preventDefault();
    setActiveSection(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const minute = useMinuteTick();
  const localStreak = useMemo(
    () =>
      computeDayStreak(activity.days, new Date(Math.max(Date.now(), minute * 60_000)), freezeDates),
    [activity.days, freezeDates, minute],
  );
  // Signed in, the server's streak and days win: they count every learning
  // write on every device, freezes applied.
  const { days: activeDays, streak } = useAccountStreak(activity.days, localStreak);
  const week = useMemo(
    () => weekActivityDays(activeDays, new Date(Math.max(Date.now(), minute * 60_000))),
    [activeDays, minute],
  );

  const weekDone = week.reduce((total, day) => total + day.count, 0);

  // Catalog problems only, the same set the difficulty breakdown below sums:
  // the stats blob also holds lessons and checkpoints (a right quiz answer is
  // `correct`) and items that have left the catalog.
  const solvedCount = useMemo(() => {
    const stats = progress?.stats ?? {};
    return catalog.items.filter((item) => {
      if (!item.pluginId) return false;
      const stat = stats[item.id];
      return (stat?.correct ?? 0) > 0 || stat?.runPassed === true;
    }).length;
  }, [catalog, progress]);

  // The deck a learner can be sent to: the raw store also holds memory-house
  // loci, orphans whose item left the catalog, and legacy-id twins of one card,
  // which counted here as extra due and mastered cards no review could reach.
  const reviewDeck = useMemo(
    () =>
      reviewSrs
        ? { ...reviewSrs, cards: schedulableSrsCards(reviewSrs.cards, catalog) }
        : undefined,
    [catalog, reviewSrs],
  );

  const srsMasteredCount = useMemo(() => {
    if (!reviewDeck) return null;
    return Object.values(reviewDeck.cards).filter((item) => (item?.reps ?? 0) >= 3).length;
  }, [reviewDeck]);

  // Same clock as useDueCount: a card that comes due while the page is open
  // must reach the count without waiting for a store write.
  const dueReviewsCount = useMemo(
    () =>
      reviewDeck
        ? reviewQueue(reviewDeck.cards, Math.max(Date.now(), minute * 60_000)).length
        : undefined,
    [minute, reviewDeck],
  );

  const openReviews = useCallback(() => {
    if (!reviewsVisible) return;
    const cards = schedulableSrsCards(srs.cards, catalog);
    const due = reviewQueue(cards, Date.now());
    const first =
      continueReviewSession(cards, ownerId) ??
      (due.length ? startReviewSession(due, ownerId) : null);
    if (first) openProblem(first, { stage: 'run' });
    else enterPlans();
  }, [catalog, enterPlans, openProblem, ownerId, reviewsVisible, srs]);

  return (
    <div className="analytics-page bg-studio" data-testid="analytics-page">
      <LearnClusterBar cluster="mastery" activeTab="analytics" />
      <div className="analytics-page__inner">
        {/* Hero Header */}
        <header className="analytics-page__hero">
          <div className="flex flex-col gap-1 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-panel border border-edge text-ink2">
                <BarChart3 className="h-4 w-4" />
              </span>
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Learning Analytics & Mastery
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-ink3">
              Track your study activity, review progress and credentials.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {scratchEnabled ? (
              <button
                type="button"
                onClick={enterScratch}
                className="flex items-center gap-1.5 rounded-lg border border-edge bg-panel/70 px-3 py-1.5 text-xs font-medium text-ink2 hover:bg-edge/60 hover:text-ink transition-colors"
              >
                <span>My Scratch Pad</span>
                <ArrowRight className="h-3.5 w-3.5 text-ink3" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={enterPlans}
              className="flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/25 transition-colors"
            >
              <span>Practice Queue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <AnalyticsOverview
          streak={streak}
          days={week}
          weekDone={weekDone}
          weeklyGoal={weeklyGoal}
          solved={solvedCount}
          mastered={srsMasteredCount}
        />

        {/* Section Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Analytics Surface Views"
          className="analytics-page__tabs"
          {...tourAnchor(TOUR_ANCHORS.analyticsViews)}
        >
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            const selected = activeSection === section.id;
            return (
              <button
                key={section.id}
                ref={(node) => {
                  tabRefs.current[section.id] = node;
                }}
                type="button"
                role="tab"
                id={tabId(section.id)}
                aria-selected={selected}
                aria-controls={panelId(section.id)}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveSection(section.id)}
                onKeyDown={onTabKeyDown}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                <span>{section.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Content Body */}
        <div
          className="min-h-[480px]"
          role="tabpanel"
          id={panelId(activeSection)}
          aria-labelledby={tabId(activeSection)}
          tabIndex={0}
        >
          {activeSection === 'suite' && (
            <div className="flex flex-col gap-5">
              <div className="rounded-lg border border-edge bg-panel p-4 sm:p-5">
                <DashboardAnalyticsSuite
                  catalog={catalog}
                  progress={progress}
                  assessments={assessments}
                  {...(reviewDeck ? { srs: reviewDeck } : {})}
                  {...(dueReviewsCount !== undefined ? { dueReviewsCount } : {})}
                  weekDone={weekDone}
                  weeklyGoal={weeklyGoal}
                  onOpenProblem={openProblem}
                  {...(reviewsVisible ? { onOpenReviews: openReviews } : {})}
                />
              </div>

              {catalog && (
                <div
                  className="rounded-lg border border-edge bg-panel p-4 sm:p-5"
                  {...tourAnchor(TOUR_ANCHORS.analyticsTopics)}
                >
                  <DashboardTagCloudWidget
                    catalog={catalog}
                    progress={progress}
                    onOpenProblem={openProblem}
                  />
                </div>
              )}

              <MlAndCoachIntelligenceSection
                ownerId={ownerId}
                catalog={catalog}
                onOpenProblem={openProblem}
                canUsePersonalization={
                  reviewsVisible && personalization.canMark && !personalization.planUnresolved
                }
              />

              <QuotaWarningBanner />
              <StreakFreezeShieldCard
                initialSummary={freezeSummary}
                onFreezeActivated={(summary) => {
                  setStreakFreezes({
                    owner: streakOwner,
                    dates: summary.freezes ?? [],
                    summary,
                  });
                  void refreshLearningStreak().catch(() => undefined);
                }}
              />
              <ProAllowanceHud compact />
              <StandingLimitsPanel />
              <ProCodeInsightsBar />
              <ProPerksShowcase compact />

              <section
                data-testid="interview-readiness-radar-card"
                aria-label="Interview Readiness and Weak-Pattern Radar"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge/70 bg-panel/40 px-4 py-3 text-xs backdrop-blur-md"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-ink">
                    Interview Readiness &amp; Weak-Pattern Radar Report
                  </p>
                  <p className="text-ink3">
                    Readiness score:{' '}
                    <strong className="font-mono text-ink">
                      {Math.min(
                        100,
                        Math.round(solvedCount * 12 + streak * 4 + (srsMasteredCount ?? 0) * 8),
                      )}
                      %
                    </strong>{' '}
                    · Pattern coverage across {catalog.courses.length} track(s) · Zero-cost Markdown
                    brief for self-review or mock interviews
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="export-readiness-report-btn"
                    onClick={() => {
                      const readinessScore = Math.min(
                        100,
                        Math.round(solvedCount * 12 + streak * 4 + (srsMasteredCount ?? 0) * 8),
                      );
                      const stats = progress?.stats ?? {};
                      const unsolvedFirst = catalog.items.find(
                        (it) =>
                          it.pluginId &&
                          !((stats[it.id]?.correct ?? 0) > 0 || stats[it.id]?.runPassed),
                      );
                      const md = [
                        '# LinearBits Interview Readiness & Weak-Pattern Radar',
                        `Generated: ${new Date().toISOString()}`,
                        `- Readiness Score: ${readinessScore}%`,
                        `- Catalog Problems Completed: ${solvedCount}`,
                        `- Consecutive Study Streak: ${streak}d`,
                        `- Next Priority Gap: ${unsolvedFirst ? `${unsolvedFirst.title} (${unsolvedFirst.id})` : 'All catalog problems complete'}`,
                      ].join('\n');
                      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'linearbits-interview-readiness.md';
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel px-2.5 py-1.5 font-medium text-ink2 transition hover:border-accent/50 hover:text-ink"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                    Export Readiness Report (.md)
                  </button>
                  <button
                    type="button"
                    data-testid="open-verified-credentials-tab-btn"
                    onClick={() => setActiveSection('certificates')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1.5 font-semibold text-accent transition hover:bg-accent/25"
                  >
                    <Award className="h-3.5 w-3.5" aria-hidden />
                    Verified Portfolio &amp; Diplomas
                  </button>
                </div>
              </section>

              <section
                data-testid="personal-telemetry-export"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge/70 bg-panel/40 px-4 py-3 text-xs backdrop-blur-md"
              >
                <div>
                  <p className="font-semibold text-ink">Personal study telemetry &amp; export</p>
                  <p className="text-ink3">
                    {Object.keys(activeDays).length} active study day(s) · {solvedCount} solved
                    problems · {weekDone}/{weeklyGoal} this week
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const rows = Object.entries(activeDays)
                        .sort(([a], [b]) => b.localeCompare(a))
                        .map(([day, count]) => `${day},${typeof count === 'number' ? count : 1}`);
                      const csv = ['day,activities', ...rows].join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'linearbits-study-log.csv';
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel px-2.5 py-1.5 font-medium text-ink2 transition hover:border-accent/50 hover:text-ink"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                    Export Study Log CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const payload = {
                        exportedAt: new Date().toISOString(),
                        streakDays: streak,
                        weekDone,
                        weeklyGoal,
                        solvedCount,
                        activeDays,
                      };
                      const blob = new Blob([JSON.stringify(payload, null, 2)], {
                        type: 'application/json;charset=utf-8;',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'linearbits-study-summary.json';
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel px-2.5 py-1.5 font-medium text-ink2 transition hover:border-accent/50 hover:text-ink"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                    Export JSON
                  </button>
                </div>
              </section>
            </div>
          )}

          {activeSection === 'certificates' && (
            <div className="rounded-2xl border border-edge/70 bg-panel/40 p-4 sm:p-6 backdrop-blur-md">
              <DashboardCertificates />
            </div>
          )}

          {activeSection === 'pulse' && (
            <div className="rounded-2xl border border-edge/70 bg-panel/40 p-4 sm:p-6 backdrop-blur-md">
              <AnalyticsPulse
                onSelectTab={(tab) =>
                  tab === 'certifications' ? setActiveSection('certificates') : enterLearn(tab)
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
