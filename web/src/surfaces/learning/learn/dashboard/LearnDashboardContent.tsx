import { computeDayStreak, useActivity } from '@/store/persistence/activity';
import { useAssessments } from '@/store/persistence/assessments';
import { useProgress } from '@/store/persistence/progress';
import { useReadings } from '@/store/persistence/reading';
import { useSrsData } from '@/store/persistence/srs';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { memoryLanguageAttached } from '@/lib/memory/memoryLanguageAttached';
import { useDueCount } from '@/store/study';
import { saveWeeklyGoal, useLearnProfile } from '@/store/persistence/learnProfile';
import { LearningCommandCenter } from './LearningCommandCenter';
import { DashboardDioramaBanner } from './DashboardDioramaBanner';
import { weekActivityCount } from './progressSignals';
import { useAccountStreak } from './useAccountStreak';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';

export function LearnDashboardContent() {
  const { requireAccount } = usePersonalizationAccess();
  const nav = useWorkspaceNavigation();
  const { openProblem, enterPlans, enterCourseMap, enterMobile, enterOnboarding } = nav;
  const memoryEnabled = useFeatureFlag('memory_language') && memoryLanguageAttached();
  const dueCount = useDueCount();
  const progress = useProgress();
  const srs = useSrsData();
  const activity = useActivity();
  const readings = useReadings();
  const assessments = useAssessments();
  const { weeklyGoal } = useLearnProfile();
  const { days, streak } = useAccountStreak(activity.days, computeDayStreak(activity.days));

  return (
    <>
      <div className="mx-auto w-full max-w-[82rem] pt-2">
        <DashboardDioramaBanner
          memoryEnabled={memoryEnabled}
          dueCount={dueCount}
          streak={streak}
          onOpenMemoryHub={() => nav.navigateToAppUrl('/learn/memory')}
          onOpenMemoryHouse={() => nav.navigateToAppUrl('/learn/memory/rooms')}
          onOpenRecall={() => nav.navigateToAppUrl('/learn/memory/recall')}
        />
      </div>
      <LearningCommandCenter
        progress={progress}
        readings={readings}
        assessments={assessments}
        srs={srs}
        weekDone={weekActivityCount(days)}
        weeklyGoal={weeklyGoal}
        activityDays={days}
        streak={streak}
        onOpenProblem={openProblem}
        onEnterPlans={enterPlans}
        onEnterMap={(courseId) => enterCourseMap(courseId)}
        onEnterMobile={enterMobile}
        onEnterOnboarding={enterOnboarding}
        onWeeklyGoalChange={(next) => {
          if (requireAccount()) saveWeeklyGoal(next);
        }}
      />
    </>
  );
}
