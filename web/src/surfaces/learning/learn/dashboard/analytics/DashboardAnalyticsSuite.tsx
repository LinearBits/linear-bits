import { useMemo, useState } from 'react';
import { AwardIcon, BrainIcon, GaugeIcon, LayersIcon, SparklesIcon } from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import type { AssessmentData, ProgressData, SrsData } from '@/store/persistence';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import type { FocusArea } from '../learningInsights';
import { RetentionCurveWidget } from './RetentionCurveWidget';
import { LearningVelocityWidget } from './LearningVelocityWidget';
import { SkillRadarWidget } from './SkillRadarWidget';
import { ReadinessScorecardWidget } from './ReadinessScorecardWidget';
import { DifficultyDistributionWidget } from './DifficultyDistributionWidget';
import { PracticeShufflerWidget, type PracticeShufflerPoolItem } from './PracticeShufflerWidget';
import './dashboard-analytics.css';

export type AnalyticsTab = 'all' | 'skills' | 'velocity' | 'retention';

export interface DashboardAnalyticsSuiteProps {
  catalog?: Catalog;
  progress?: ProgressData;
  assessments?: AssessmentData;
  /** Withheld (absent) unless the memorization entitlement allows reviews. */
  srs?: SrsData;
  /** Due review count; absent when the account may not see review numbers. */
  dueReviewsCount?: number;
  weekDone?: number;
  weeklyGoal?: number;
  focusAreas?: readonly FocusArea[];
  onOpenProblem?: (id: string) => void;
  onOpenReviews?: () => void;
}

export function DashboardAnalyticsSuite({
  catalog,
  progress,
  assessments,
  srs,
  dueReviewsCount,
  weekDone = 0,
  weeklyGoal = 10,
  focusAreas,
  onOpenProblem,
  onOpenReviews,
}: DashboardAnalyticsSuiteProps) {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('all');
  // The launchers deal problems to work, so only ones this viewer can open: a
  // Free account holds a small free set, and a roulette over the whole catalog
  // landed it on a paywall almost every roll.
  const isPracticeBlocked = useIsPracticeBlocked();

  const pool = useMemo<PracticeShufflerPoolItem[]>(
    () =>
      (catalog?.items ?? [])
        .filter((item) => item.pluginId && !isPracticeBlocked(item.id))
        .map((item) => ({ id: item.id, title: item.title, diff: item.difficulty ?? 'Medium' })),
    [catalog, isPracticeBlocked],
  );

  const weakest = useMemo(() => {
    const stats = progress?.stats ?? {};
    let pick: { id: string; accuracy: number } | null = null;
    for (const item of catalog?.items ?? []) {
      const stat = stats[item.id];
      if (!item.pluginId || !stat || stat.attempts < 2 || isPracticeBlocked(item.id)) continue;
      const accuracy = stat.correct / stat.attempts;
      if (!pick || accuracy < pick.accuracy) pick = { id: item.id, accuracy };
    }
    if (!pick) return null;
    const item = catalog?.getItem(pick.id);
    return { id: pick.id, topic: focusAreas?.[0]?.title ?? item?.tags?.[0] ?? item?.title };
  }, [catalog, progress, focusAreas, isPracticeBlocked]);

  return (
    <div className="flex flex-col gap-4 w-full" role="region" aria-label="Learning Analytics Suite">
      {/* Tab Switcher */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-3"
        {...tourAnchor(TOUR_ANCHORS.analyticsVisualizers)}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-sm text-ink">
            <SparklesIcon size={14} className="text-accent" aria-hidden="true" />
            Studio Deep Analytics
          </span>
          <span className="text-xs text-ink3">6 visualizers</span>
        </div>

        <div
          className="flex flex-wrap items-center gap-1 bg-panel2 p-0.5 rounded-lg border border-edge"
          role="group"
          aria-label="Visualizer filter"
        >
          {[
            { id: 'all', label: 'All', icon: LayersIcon },
            { id: 'skills', label: 'Skills & Readiness', icon: AwardIcon },
            { id: 'velocity', label: 'Pacing & Goals', icon: GaugeIcon },
            { id: 'retention', label: 'Memory & Retention', icon: BrainIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                tabIndex={0}
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveTab(tab.id as AnalyticsTab)}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                  isActive ? 'bg-panel text-ink shadow-sm' : 'text-ink3 hover:text-ink'
                }`}
              >
                <Icon
                  size={12}
                  className={isActive ? 'text-accent' : 'text-ink3'}
                  aria-hidden="true"
                />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid of Analytics Components */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Retention & Memory */}
        {(activeTab === 'all' || activeTab === 'retention') && (
          <>
            <RetentionCurveWidget
              {...(srs !== undefined ? { srs } : {})}
              {...(onOpenReviews !== undefined ? { onOpenReviews } : {})}
            />
          </>
        )}

        {/* Skills & Domain Readiness */}
        {(activeTab === 'all' || activeTab === 'skills') && (
          <>
            <SkillRadarWidget catalog={catalog} progress={progress} />
            <ReadinessScorecardWidget
              {...(progress !== undefined ? { progress } : {})}
              {...(assessments !== undefined ? { assessments } : {})}
            />
            <DifficultyDistributionWidget catalog={catalog} progress={progress} />
          </>
        )}

        {/* Velocity, Habits & Launcher */}
        {(activeTab === 'all' || activeTab === 'velocity') && (
          <>
            <LearningVelocityWidget weekDone={weekDone} weeklyGoal={weeklyGoal} />
            <PracticeShufflerWidget
              pool={pool}
              weakestProblemId={weakest?.id}
              weakestTopic={weakest?.topic}
              dueReviewsCount={dueReviewsCount}
              onOpenProblem={onOpenProblem}
              onOpenReviews={onOpenReviews}
            />
          </>
        )}
      </div>
    </div>
  );
}
