import { Suspense, lazy, useCallback, useId, useMemo, useState } from 'react';
import {
  BarChart3Icon,
  AwardIcon,
  DownloadIcon,
  LayersIcon,
  ArrowRightIcon,
  ActivityIcon,
} from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { computeCanonicalReadiness } from '@/domain/learn/readinessScore';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useProgress } from '@/store/persistence/progress';
import { useSrsData } from '@/store/persistence/srs';
import { useAssessments } from '@/store/persistence/assessments';
import { computeDayStreak, useActivity } from '@/store/persistence/activity';
import { useLearnProfile } from '@/store/persistence/learnProfile';
import { useCatalog } from '@/content/catalogLive';
import { countLabel, plural } from '@/lib/utils/plural';
import { reviewQueue } from '@/domain/learn/reviewQueue';
import { schedulableSrsCards } from '@/store/study/reviewCatalog';
import { useMinuteTick } from '@/store/study';
import { continueReviewSession, startReviewSession } from '@/store/study/reviewSession';
import { useAuthOptional } from '@/platform/session/authContext';
import { type StreakFreezeSummary } from '@/platform/api/learningMistakeApi';
import {
  refreshStreakFreezeSummary,
  useStreakFreezeSummary,
} from '@/platform/api/queries/streakFreezeQueries';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { ProCodeInsightsBar } from '@/surfaces/learning/learn/premium/ProCodeInsightsBar';
import { ProPerksShowcase } from '@/surfaces/commerce/billing/usage/ProPerksShowcase';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';
import { StandingLimitsPanel } from '@/surfaces/commerce/billing/usage/StandingLimitsPanel';
import { StreakFreezeShieldCard } from '../dashboard/mistakes/StreakFreezeShieldCard';
import { DashboardAnalyticsSuite } from '../dashboard/analytics/DashboardAnalyticsSuite';
import { DashboardTagCloudWidget } from '../dashboard/cloud/DashboardTagCloudWidget';
import { weekActivityDays } from '../dashboard/progressSignals';
import { useAccountStreak } from '../dashboard/useAccountStreak';
import { refreshLearningStreak } from '@/platform/api/queries/learningStreakQueries';
import { MlAndCoachIntelligenceSection } from './MlAndCoachIntelligenceSection';
import { AnalyticsOverview } from './AnalyticsOverview';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import './analytics-page.css';

type AnalyticsSection = 'suite' | 'pulse';

const AnalyticsPulse = lazy(() =>
  import('./AnalyticsPulseSection').then((m) => ({ default: m.AnalyticsPulseSection })),
);

const SECTIONS: readonly { id: AnalyticsSection; label: string; icon: typeof LayersIcon }[] = [
  { id: 'suite', label: 'Deep Visualizers', icon: LayersIcon },
  { id: 'pulse', label: 'Ecosystem Pulse', icon: ActivityIcon },
];

// Learn pages run without React Router, so the SDK's `useQueryParam` cannot be used here.
function useSectionParam(): [AnalyticsSection, (next: AnalyticsSection) => void] {
  const raw = new URLSearchParams(useAppSearch()).get('section');
  const active = SECTIONS.find(({ id }) => id === raw)?.id ?? 'suite';
  const select = (next: AnalyticsSection) => {
    const url = new URL(window.location.href);
    if (next === 'suite') url.searchParams.delete('section');
    else url.searchParams.set('section', next);
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
  };
  return [active, select];
}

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
  const [activatedFreeze, setActivatedFreeze] = useState<{
    owner: string;
    summary: StreakFreezeSummary;
  } | null>(null);
  const queriedFreezeSummary = useStreakFreezeSummary(Boolean(streakOwner));
  const freezeSummary =
    activatedFreeze?.owner === streakOwner ? activatedFreeze.summary : queriedFreezeSummary;
  const freezeDates = freezeSummary?.freezes;
  const memorization = useMemorizationEntitlement();
  const personalization = usePersonalizationAccess();
  // Same gate as useDashboardAggregates: no review number exists until the
  // entitlement has resolved AND allows it.
  const reviewsVisible = memorization.resolved && memorization.allowed;
  const reviewSrs = reviewsVisible ? srs : undefined;

  const [activeSection, setActiveSection] = useSectionParam();
  const tabsId = useId();
  const tabId = (section: AnalyticsSection) => `${tabsId}-${section}-tab`;
  const panelId = (section: AnalyticsSection) => `${tabsId}-${section}-panel`;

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
      <WorkspacePageHeader
        containerSize="large"
        icon={<BarChart3Icon className="h-4 w-4" aria-hidden />}
        title="Learning Analytics & Mastery"
        subtitle="Track your study activity, review progress and credentials."
        tabsLabel="Analytics Surface Views"
        tabsDataTour={TOUR_ANCHORS.analyticsViews}
        activeTab={activeSection}
        onTabChange={(id) => setActiveSection(id as AnalyticsSection)}
        tabs={SECTIONS.map((section) => {
          const Icon = section.icon;
          return {
            id: section.id,
            label: section.label,
            icon: <Icon className="h-3.5 w-3.5" aria-hidden />,
            elementId: tabId(section.id),
            controlsId: panelId(section.id),
          };
        })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {scratchEnabled ? (
              <button
                tabIndex={0}
                type="button"
                onClick={enterScratch}
                className="flex items-center gap-1.5 rounded-lg border border-edge bg-panel/70 px-3 py-1.5 text-xs font-medium text-ink2 hover:bg-edge/60 hover:text-ink transition-colors"
              >
                <span>My Scratch Pad</span>
                <ArrowRightIcon className="h-3.5 w-3.5 text-ink3" />
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              onClick={enterPlans}
              className="flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/25 transition-colors"
            >
              <span>Practice Queue</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />
      <div className="analytics-page__inner">
        <AnalyticsOverview
          streak={streak}
          days={week}
          weekDone={weekDone}
          weeklyGoal={weeklyGoal}
          solved={solvedCount}
          mastered={srsMasteredCount}
        />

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
                  setActivatedFreeze({ owner: streakOwner, summary });
                  refreshStreakFreezeSummary();
                  void refreshLearningStreak().catch(() => undefined);
                }}
              />

              {(() => {
                const statsMap = progress?.stats ?? {};
                const trackableItems = catalog.items.filter((it) => it.pluginId);
                let totalAttempts = 0;
                let totalCorrect = 0;
                for (const it of trackableItems) {
                  const st = statsMap[it.id];
                  if (!st) continue;
                  totalAttempts += st.attempts;
                  totalCorrect += st.correct;
                }
                const coverage =
                  trackableItems.length > 0 ? solvedCount / trackableItems.length : 0;
                const accuracy = totalAttempts > 0 ? totalCorrect / totalAttempts : null;
                const cadence = weeklyGoal > 0 ? weekDone / weeklyGoal : 0;
                const { score: readinessScore, label: readinessTier } = computeCanonicalReadiness({
                  coverage,
                  accuracy,
                  cadence,
                });

                return (
                  <section
                    data-testid="interview-readiness-radar-card"
                    aria-label="Interview Readiness and Weak-Pattern Radar"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-edge bg-panel px-4 py-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-ink">
                        Interview Readiness &amp; Weak-Pattern Radar Report
                      </p>
                      <p className="text-ink3">
                        Readiness score:{' '}
                        <strong className="font-mono text-ink">{readinessScore}%</strong> (
                        {readinessTier}) · {solvedCount}/{trackableItems.length}{' '}
                        {plural(trackableItems.length, 'problem')} across{' '}
                        {countLabel(catalog.courses.length, 'track')} · Markdown brief for
                        self-review or mock interviews
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        tabIndex={0}
                        type="button"
                        data-testid="export-readiness-report-btn"
                        onClick={() => {
                          const unsolvedFirst = catalog.items.find(
                            (it) =>
                              it.pluginId &&
                              !((statsMap[it.id]?.correct ?? 0) > 0 || statsMap[it.id]?.runPassed),
                          );
                          const md = [
                            '# LinearBits Interview Readiness & Weak-Pattern Radar',
                            `Generated: ${new Date().toISOString()}`,
                            `- Readiness Score: ${readinessScore}% (${readinessTier})`,
                            `- Catalog Problems Completed: ${solvedCount}/${trackableItems.length}`,
                            `- Attempt Accuracy: ${accuracy === null ? 'Not enough data' : `${Math.round(accuracy * 100)}%`}`,
                            `- Weekly Pace: ${weekDone}/${weeklyGoal}`,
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
                        className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-bg px-2.5 py-1.5 font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
                      >
                        <DownloadIcon className="h-3.5 w-3.5" aria-hidden />
                        Export Readiness Report (.md)
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        data-testid="open-verified-credentials-tab-btn"
                        onClick={() => enterLearn('certifications')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-accent-bg px-2.5 py-1.5 font-semibold text-accent transition-colors hover:border-accent"
                      >
                        <AwardIcon className="h-3.5 w-3.5" aria-hidden />
                        Verified Portfolio &amp; Diplomas
                      </button>
                    </div>
                  </section>
                );
              })()}

              <section
                data-testid="personal-telemetry-export"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-edge bg-panel px-4 py-3 text-xs"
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
                    tabIndex={0}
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-bg px-2.5 py-1.5 font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" aria-hidden />
                    Export Study Log CSV
                  </button>
                  <button
                    tabIndex={0}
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-bg px-2.5 py-1.5 font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" aria-hidden />
                    Export JSON
                  </button>
                </div>
              </section>

              <details className="group rounded-lg border border-edge bg-panel">
                <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-medium text-ink2 hover:text-ink [&::-webkit-details-marker]:hidden">
                  Plan allowance, limits &amp; perks
                </summary>
                <div className="flex flex-col gap-3 border-t border-edge p-4">
                  <ProAllowanceHud compact />
                  <StandingLimitsPanel />
                  <ProCodeInsightsBar />
                  <ProPerksShowcase />
                </div>
              </details>
            </div>
          )}

          {activeSection === 'pulse' && (
            <div className="rounded-lg border border-edge bg-panel p-4 sm:p-5">
              <Suspense
                fallback={
                  <p className="py-6 text-xs text-ink3" role="status">
                    Loading ecosystem pulse…
                  </p>
                }
              >
                <AnalyticsPulse onSelectTab={(tab) => enterLearn(tab)} />
              </Suspense>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
