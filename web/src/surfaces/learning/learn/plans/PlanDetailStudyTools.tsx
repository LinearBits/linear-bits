import { useId } from 'react';
import { AlarmClockIcon } from 'lucide-react';
import { useAuthOptional } from '@/platform/session/authContext';
import { MockAssessmentStartButton } from '@/surfaces/career/interview/practice/MockAssessmentStartButton';
import { MOCK_DURATION_MINUTES, MOCK_PROBLEM_COUNT } from '@/store/interview/mockAssessment';
import { usePlan } from './PlanContext';
import './plan-detail-study-tools.css';

/** Timed mock for the open practice plan. Printing sits on the company-tag row. */
export function PlanDetailStudyTools() {
  const { activePlan, itemIds } = usePlan();
  const auth = useAuthOptional();
  const titleId = useId();
  const signedIn = Boolean(auth?.configured && auth.profile && !auth.isAnonymous);

  if (!activePlan || !signedIn) return null;

  return (
    <section className="plan-detail-study-tools studio-surface-card" aria-labelledby={titleId}>
      <h2 id={titleId} className="sr-only">
        Study tools
      </h2>
      <div className="plan-detail-study-tools__strip">
        <div className="plan-detail-study-tools__tool" role="group" aria-label="Timed assessment">
          <span className="plan-detail-study-tools__mark" aria-hidden>
            <AlarmClockIcon />
          </span>
          <span className="plan-detail-study-tools__copy">
            <span className="plan-detail-study-tools__name">Timed mock</span>
            <span className="plan-detail-study-tools__hint">
              Up to {MOCK_PROBLEM_COUNT} problems · {MOCK_DURATION_MINUTES} minutes
            </span>
          </span>
          <div className="plan-detail-study-tools__action">
            <MockAssessmentStartButton
              compact
              className="plan-detail-study-tools__mock"
              planId={activePlan.id}
              planTitle={activePlan.title}
              itemIds={itemIds}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
