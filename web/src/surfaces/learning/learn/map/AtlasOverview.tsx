import { ArrowRightIcon, ClockIcon, LibraryIcon, PlayIcon } from 'lucide-react';
import { useCatalogItem } from '@/content/catalogStore';
import type { Course } from '@/content/types';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { track } from '@/lib/analytics/track';
import { buildAppUrl, navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { armKeepPlansHash, plansHashBody } from '@/lib/navigation/plansRoute';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { MOCK_DURATION_MINUTES, MOCK_PROBLEM_COUNT } from '@/store/interview/mockAssessment';
import { useEntitlements } from '@/hooks/useEntitlements';
import { usePlanScopeSelector } from '@/store/study/planRunSignal';
import { useLessonEncyclopediaEntries } from '@/hooks/useLessonEncyclopediaEntries';
import {
  formatMinutes,
  type CourseNextStep,
  type CourseSummary,
} from '../courses/coursesDashboardModel';
import { StatePill } from '../courses/courseVisuals';
import { AtlasPreviewSteps } from './AtlasPreviewSteps';

function MockInterviewButton() {
  const gate = useFeatureGate();
  const auth = useAuthOptional();
  const { can } = useEntitlements();
  const hasAccess = can('timed_assessments');
  const planId = usePlanScopeSelector((scope) =>
    hasAccess || scope.isFreePractice ? scope.planId : null,
  );
  const signedIn = Boolean(auth?.userId && !auth.isAnonymous);
  if (!gate(['plans']) || (!hasAccess && !gate(['billing']))) return null;

  function openPractice() {
    if (planId) {
      armKeepPlansHash();
      navigateToAppUrl(buildAppUrl('plans', plansHashBody(planId)));
    } else {
      navigateToAppUrl(buildAppUrl('plans', '', 'practiceView=sets&mock=1'));
    }
  }

  function handleClick() {
    track('learning_map_clicked', { action: 'mock_interview' });
    if (signedIn) {
      openPractice();
      return;
    }
    openAuthDialog({
      source: 'feature:timed_assessments',
      onClose: ({ signedIn }) => {
        if (signedIn) navigateToAppUrl(buildAppUrl('plans', '', 'practiceView=sets&mock=1'));
      },
    });
  }

  return (
    <button tabIndex={0} type="button" className="atlas-btn atlas-mock" onClick={handleClick}>
      <ClockIcon size={15} aria-hidden="true" />
      <span>Mock interview{!hasAccess && ' · Pro'}</span>
      <span>
        Up to {MOCK_PROBLEM_COUNT} problems · {MOCK_DURATION_MINUTES} min
      </span>
    </button>
  );
}

export function AtlasOverview({
  inputs,
  params,
  onOpenProblem,
}: {
  inputs: GraphInputs;
  params: URLSearchParams;
  onOpenProblem: (itemId: string) => void;
}) {
  const recallId = params.get('recall');
  const gate = useFeatureGate();
  const result = params.get('recallResult');
  const item = useCatalogItem(recallId ?? '');
  const recalled =
    item?.kind === 'problem' && (result === 'correct' || result === 'wrong') ? item : undefined;
  return (
    <header className="atlas-stage__bar atlas-overview">
      <div className="atlas-stage__identity">
        {recalled ? (
          <div className="atlas-stage__title-row">
            <button
              tabIndex={0}
              type="button"
              className="atlas-btn"
              onClick={() => onOpenProblem(recalled.id)}
            >
              {inputs.isComplete(recalled.id) ? 'Revisit' : 'Solve'} {recalled.title}
              <ArrowRightIcon size={13} aria-hidden="true" />
            </button>
            <span className="atlas-stage__facts">
              {result === 'correct' ? 'Recall correct' : 'Recall needs practice'}
            </span>
          </div>
        ) : null}
      </div>
      <div className="atlas-stage__actions">
        {gate(['tech']) && (
          <button
            tabIndex={0}
            type="button"
            className="atlas-btn"
            onClick={() => {
              track('learning_map_clicked', { action: 'encyclopedia' });
              navigateToAppUrl(pagePath('tech'));
            }}
          >
            <LibraryIcon size={15} aria-hidden="true" />
            Encyclopedia
          </button>
        )}
        <MockInterviewButton />
      </div>
    </header>
  );
}

export function AtlasPreview({
  course,
  catalogCourse,
  inputs,
  step,
  onPreviewTopic,
  onOpenGraph,
  onOpenItem,
  onOpenCourse,
}: {
  course: CourseSummary | undefined;
  catalogCourse: Course | undefined;
  inputs: GraphInputs;
  step: CourseNextStep | null;
  onPreviewTopic: (topicId: string) => void;
  onOpenGraph: () => void;
  onOpenItem: (itemId: string, courseId: string) => void;
  onOpenCourse: (courseId: string) => void;
}) {
  const gate = useFeatureGate();
  if (!course) return null;
  const action = stepActionLabel(course, step === course.review);
  return (
    <section className="atlas-preview" aria-label="Course preview">
      <header className="atlas-stage__bar" aria-live="polite">
        <div className="atlas-stage__identity">
          <div className="atlas-stage__title-row">
            <h2 className="atlas-stage__title">{course.title}</h2>
            <StatePill state={course.state} />
            <span className="atlas-stage__facts">
              {course.requiredDone}/{course.requiredTotal} steps
              {course.reviewDue > 0 && <span>{course.reviewDue} due</span>}
              {course.minutesLeft > 0 && <span>{formatMinutes(course.minutesLeft)} left</span>}
            </span>
          </div>
          {course.summary && <p className="atlas-stage__summary">{course.summary}</p>}
          {course.topics && course.topics.length > 1 && (
            <nav className="flex flex-wrap gap-1" aria-label="Course topics">
              {course.topics.map((topic) => (
                <button
                  tabIndex={0}
                  type="button"
                  className="atlas-btn"
                  key={topic.id}
                  onClick={() => onPreviewTopic(topic.id)}
                >
                  {topic.title}
                </button>
              ))}
            </nav>
          )}
          {step && gate(['tech']) && <RelatedReferences lessonId={step.id} />}
        </div>
        <div className="atlas-stage__actions">
          {step && (
            <button
              tabIndex={0}
              type="button"
              className="atlas-btn atlas-btn--primary"
              onClick={() => onOpenItem(step.id, step.courseId)}
            >
              <PlayIcon size={13} aria-hidden="true" />
              {action}
              <span className="atlas-btn__step">{step.title}</span>
            </button>
          )}
          <button tabIndex={0} type="button" className="atlas-btn" onClick={onOpenGraph}>
            Explore path
          </button>
          <button
            tabIndex={0}
            type="button"
            className="atlas-btn"
            onClick={() => onOpenCourse(course.openId)}
          >
            Full syllabus
            <ArrowRightIcon size={13} aria-hidden="true" />
          </button>
        </div>
      </header>
      {catalogCourse && (
        <AtlasPreviewSteps
          key={catalogCourse.id}
          course={catalogCourse}
          inputs={inputs}
          nextId={step?.id}
          onOpenItem={onOpenItem}
        />
      )}
    </section>
  );
}

export function stepActionLabel(course: CourseSummary, isReview: boolean): string {
  if (isReview) return 'Review';
  if (course.state === 'not-started') return 'Start';
  if (course.state === 'completed') return 'Revisit';
  return 'Resume';
}

function RelatedReferences({ lessonId }: { lessonId: string }) {
  const entries = useLessonEncyclopediaEntries(lessonId);
  if (!entries.length) return null;
  return (
    <nav className="flex flex-wrap gap-1" aria-label="Related encyclopedia entries">
      {entries.map((entry) => (
        <button
          tabIndex={0}
          type="button"
          key={entry.id}
          className="atlas-btn"
          onClick={() => {
            track('learning_map_clicked', { action: 'encyclopedia' });
            navigateToAppUrl(`${pagePath('tech')}/${encodeURIComponent(entry.id)}`);
          }}
        >
          <LibraryIcon size={13} aria-hidden="true" />
          {entry.name}
        </button>
      ))}
    </nav>
  );
}
