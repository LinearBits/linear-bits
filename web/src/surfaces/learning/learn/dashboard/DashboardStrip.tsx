import type { CSSProperties, ReactNode } from 'react';
import { FlameIcon } from 'lucide-react';
import { ProgressRingSvg, SegmentedBarSvg } from '@linearbits/design/ui/feedback';
import { clamp } from '@/lib/utils/clamp';
import { interviewCountdown } from './interviewCountdown';
import type { PreparationPhase } from './learningInsights';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { completionPercent } from '@/lib/utils/completionPercent';

function phaseTone(phaseId: PreparationPhase['id']): 'warn' | 'bad' | undefined {
  if (phaseId === 'sprint') return 'warn';
  if (phaseId === 'reset') return 'bad';
  return undefined;
}

export interface DashboardStripProps {
  readiness: number;
  readinessLabel: string;
  /** Readiness ingredients, so the composite number carries its parts. */
  coverage: number;
  accuracy: number | null;
  attemptedCount: number;
  scopeLabel: string;
  phaseLabel: string;
  phaseId: PreparationPhase['id'];
  daysToInterview: number | null;
  streak: number;
  weekDone: number;
  weeklyGoal: number;
  /** No-date chip action: open the plan editor down in the queue. */
  onRequestPlanOpen: () => void;
  /** Extra readings appended to the chip rail (today, due, to fix). */
  extras?: ReactNode;
}

export function DashboardStrip({
  readiness,
  readinessLabel,
  coverage,
  accuracy,
  attemptedCount,
  scopeLabel,
  phaseLabel,
  phaseId,
  daysToInterview,
  streak,
  weekDone,
  weeklyGoal,
  onRequestPlanOpen,
  extras,
}: DashboardStripProps) {
  const clamped = clamp(readiness, 0, 100);
  const tone = phaseTone(phaseId);
  const accuracyText =
    attemptedCount > 0 && accuracy != null ? `${completionPercent(accuracy, 1)}%` : '—';
  const pacePercent = weeklyGoal > 0 ? clamp((weekDone / weeklyGoal) * 100, 0, 100) : 0;
  const coveragePercent = clamp(Math.round(coverage * 100), 0, 100);
  const accuracyPercent = accuracy == null ? 0 : clamp(Math.round(accuracy * 100), 0, 100);

  return (
    <div
      className="learn-strip"
      aria-label="Preparation status readings"
      {...tourAnchor(TOUR_ANCHORS.learnReadings)}
    >
      <div className="learn-strip__metrics">
        <div className="learn-strip__metric learn-strip__metric--readiness bg-surface-100 border-border-default">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="learn-strip__metric-label heading-meta">Readiness</span>
            <SegmentedBarSvg
              width={56}
              height={4}
              title="Readiness mix: coverage, accuracy, weekly pace"
              segments={[
                { label: 'Coverage', value: coveragePercent, tone: 'accent' },
                { label: 'Accuracy', value: accuracyPercent, tone: 'good' },
                { label: 'Pace', value: pacePercent, tone: 'warn' },
              ]}
            />
          </div>
          <div className="learn-strip__readiness">
            <ProgressRingSvg
              value={clamped}
              max={100}
              size={34}
              strokeWidth={3.2}
              tone={clamped >= 80 ? 'good' : clamped >= 50 ? 'accent' : 'warn'}
            />
            <span
              className="learn-strip__meter"
              role="meter"
              aria-label={`${readinessLabel}: ${clamped} of 100 readiness`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clamped}
            >
              <span className="learn-strip__metric-value">
                <bdi dir="ltr">
                  {clamped}
                  <small>/100</small>
                </bdi>
              </span>
              <span className="learn-strip__metric-note">{readinessLabel}</span>
            </span>
          </div>
          <details className="learn-strip__how">
            <summary>
              <bdi dir="ltr">How is this scored?</bdi>
            </summary>
            <p>
              Readiness combines coverage, accuracy, and weekly practice. 80 counts as
              interview-ready.
            </p>
          </details>
        </div>

        <div className="learn-strip__metric bg-surface-100 border-border-default">
          <span className="learn-strip__metric-label heading-meta">Coverage</span>
          <strong className="learn-strip__metric-value tabular-nums">{coveragePercent}%</strong>
          <span className="learn-strip__metric-note">of your learning scope</span>
          <i
            className="learn-strip__bar"
            aria-hidden="true"
            style={{ '--lw-pct': coveragePercent } as CSSProperties}
          />
        </div>

        <div className="learn-strip__metric bg-surface-100 border-border-default">
          <span className="learn-strip__metric-label heading-meta">Accuracy</span>
          <strong className="learn-strip__metric-value tabular-nums">{accuracyText}</strong>
          <span className="learn-strip__metric-note">
            {attemptedCount > 0 ? `${attemptedCount} attempted` : 'No attempts yet'}
          </span>
          <i
            className="learn-strip__bar"
            aria-hidden="true"
            style={{ '--lw-pct': accuracyPercent } as CSSProperties}
          />
        </div>

        <div className="learn-strip__metric bg-surface-100 border-border-default">
          <span className="learn-strip__metric-label heading-meta">Weekly pace</span>
          <strong className="learn-strip__metric-value tabular-nums">
            <bdi dir="ltr">
              {weekDone}
              <small>/{weeklyGoal}</small>
            </bdi>
          </strong>
          <span className="learn-strip__metric-note">study actions this week</span>
          <i
            className="learn-strip__bar"
            aria-hidden="true"
            style={{ '--lw-pct': pacePercent } as CSSProperties}
          />
        </div>
      </div>

      <div className="learn-strip__rail">
        {daysToInterview == null ? (
          <button
            tabIndex={0}
            type="button"
            className="learn-strip__chip learn-strip__chip--action"
            onClick={onRequestPlanOpen}
          >
            No interview date — set one to pace your plan
          </button>
        ) : (
          <div className="learn-strip__chip" data-tone={tone}>
            <span className="learn-strip__chip-label">{phaseLabel}</span>
            <span className="learn-strip__chip-count">
              {interviewCountdown(daysToInterview, 'headline')}
            </span>
          </div>
        )}

        <div className="learn-strip__chip">
          <span className="sr-only">Preparation context: </span>
          <span className="learn-strip__chip-label">{scopeLabel}</span>
        </div>

        {streak > 0 ? (
          <div className="learn-strip__chip" data-hot="true">
            <FlameIcon aria-hidden="true" />
            <span className="learn-strip__chip-count">{streak}</span>
            <span className="learn-strip__chip-label">day{streak === 1 ? '' : 's'} in a row</span>
          </div>
        ) : null}

        {extras}
      </div>
    </div>
  );
}
