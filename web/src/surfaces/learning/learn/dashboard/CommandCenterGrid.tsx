import { lazy, Suspense } from 'react';
import { PlacementDiagnosticPanel } from '@/surfaces/learning/learn/diagnostic/PlacementDiagnosticPanel';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import type { ProgressionView } from '@/hooks/useProgression';
import { CommandCenterDrawers } from './CommandCenterDrawers';
import { DashboardActivityTrend } from './DashboardActivityTrend';
import { DashboardReviewsWidget } from './DashboardReviewsWidget';
import { DashboardRunQueue, type RunQueueLeg, type RunQueueStep } from './DashboardRunQueue';
import { DashboardStrip } from './DashboardStrip';
import { DashboardStudyToolsCard } from './DashboardStudyToolsCard';
import { DashboardUsageDetails } from './DashboardUsageDetails';
import { DashboardWeakSpotsWidget } from './DashboardWeakSpotsWidget';
import type { LearningInsights, LearningProfile } from './learningInsights';
import { DashboardMistakesPanel } from './mistakes/DashboardMistakesPanel';
import type { DashboardAggregates } from './useDashboardAggregates';
import { LearnWidget } from './widgets/LearnWidget';

const DashboardTopicReviewsWidget = lazy(() =>
  import('./DashboardTopicReviewsWidget').then((m) => ({
    default: m.DashboardTopicReviewsWidget,
  })),
);
const DashboardStudyInsightsWidget = lazy(() =>
  import('./DashboardStudyInsightsWidget').then((m) => ({
    default: m.DashboardStudyInsightsWidget,
  })),
);
const SpacedMistakeJournalSection = lazy(() =>
  import('./mistakes/SpacedMistakeJournalSection').then((m) => ({
    default: m.SpacedMistakeJournalSection,
  })),
);

interface CommandCenterStudioLinks {
  visible: boolean;
  plansLinkOn: boolean;
  memoryLinkOn: boolean;
  certificationsLinkOn: boolean;
  collabLinkOn: boolean;
  analyticsLinkOn: boolean;
  canvasLocked: boolean;
  savedCoachCount: number;
}

interface CommandCenterGridProps {
  steps: RunQueueStep[];
  legs: RunQueueLeg[];
  doneCount: number;
  todayMinutes: number;
  waypoint: { guidance: string; onEnterPlans: () => void } | null;
  days: number | null;
  profile: LearningProfile;
  insights: LearningInsights;
  displayedInsights: LearningInsights;
  weeklyGoal: number;
  weekDone: number;
  streak: number;
  activityDays: Record<string, number>;
  copyState: 'idle' | 'copied' | 'failed';
  planOpenRequest: number;
  aggregates: DashboardAggregates;
  dueCount: number;
  progression: ProgressionView;
  welcomeOpen: boolean;
  studioLinks: CommandCenterStudioLinks;
  onOpenStudioTool: (href: string) => void;
  onUpdateProfile: (next: Partial<LearningProfile>) => void;
  onWeeklyGoalChange: (value: number) => void;
  onCopyCoachBrief: () => void;
  onOpenProblem: (id: string, options?: { stage?: string }) => void;
  onEnterMap: (courseId?: string) => void;
  onStartReviews: () => void;
  onRequestPlanOpen: () => void;
}

/** 2-Column Responsive Layout for the Learning Command Center. */
export function CommandCenterGrid({
  steps,
  legs,
  doneCount,
  todayMinutes,
  waypoint,
  days,
  profile,
  insights,
  displayedInsights,
  weeklyGoal,
  weekDone,
  streak,
  activityDays,
  copyState,
  planOpenRequest,
  aggregates,
  dueCount,
  progression,
  welcomeOpen,
  studioLinks,
  onOpenStudioTool,
  onUpdateProfile,
  onWeeklyGoalChange,
  onCopyCoachBrief,
  onOpenProblem,
  onEnterMap,
  onStartReviews,
  onRequestPlanOpen,
}: CommandCenterGridProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Column (7 cols): Today's Focus Queue & Spaced Repetition Reviews */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        <section className="learn-workbench" aria-labelledby="learn-workbench-title">
          <header className="learn-workbench__header mb-3">
            <div className="learn-workbench__title">
              <h2 id="learn-workbench-title">Today’s Focus Queue</h2>
            </div>
            <p>Curated missions, daily challenge, and today’s personalized study queue.</p>
          </header>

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
              onUpdateProfile={onUpdateProfile}
              onWeeklyGoalChange={onWeeklyGoalChange}
              onCopyCoachBrief={onCopyCoachBrief}
            />
          </LearnWidget>
        </section>

        {/* Optional cold-start placement check (auto-hides after skip or 5 attempts) */}
        <PlacementDiagnosticPanel onOpenProblem={(id) => onOpenProblem(id)} />

        {/* Spaced Repetition Reviews Deck */}
        <DashboardReviewsWidget
          due={aggregates.due}
          dueCount={dueCount}
          memorization={aggregates.memorization}
          onStartReview={onStartReviews}
        />
        <Suspense fallback={null}>
          <DashboardTopicReviewsWidget onNavigate={onOpenStudioTool} />
        </Suspense>

        {/* Mistakes & Spaced Journal */}
        <DashboardMistakesPanel onOpenProblem={onOpenProblem} />
        <Suspense
          fallback={
            <p className="text-xs text-ink3" role="status">
              Loading spaced mistake journal…
            </p>
          }
        >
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
          onRequestPlanOpen={onRequestPlanOpen}
        />

        {/* Weak Spots & Strongest Patterns */}
        <DashboardWeakSpotsWidget focusAreas={insights.focusAreas} strongest={insights.strongest} />

        {/* Pad ML readings of the learner's own history; absent until one answers. */}
        <Suspense fallback={null}>
          <DashboardStudyInsightsWidget />
        </Suspense>

        {/* Consistency & Streak Heatmap */}
        <DashboardActivityTrend activityDays={activityDays} />

        {/* Study Tools & Career Bridge */}
        {welcomeOpen || !studioLinks.visible ? null : (
          <DashboardStudyToolsCard
            plansLinkOn={studioLinks.plansLinkOn}
            memoryLinkOn={studioLinks.memoryLinkOn}
            certificationsLinkOn={studioLinks.certificationsLinkOn}
            collabLinkOn={studioLinks.collabLinkOn}
            analyticsLinkOn={studioLinks.analyticsLinkOn}
            canvasLocked={studioLinks.canvasLocked}
            savedCoachCount={studioLinks.savedCoachCount}
            onOpenTool={onOpenStudioTool}
          />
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

        {/* Account usage tucked away from primary study focus */}
        {welcomeOpen ? null : <DashboardUsageDetails />}
      </div>
    </div>
  );
}
