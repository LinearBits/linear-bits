import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  CalendarClockIcon,
  ClipboardCheckIcon,
  CopyIcon,
  Settings2Icon,
  TimerIcon,
} from 'lucide-react';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';
import { INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import { EXPERIENCE_LEVELS, INTERVIEW_BLUEPRINTS } from './interviewBlueprints';
import { interviewCountdown } from './interviewCountdown';
import type { LearningInsights, LearningProfile } from './learningInsights';
import { isImeComposing } from '@/lib/utils/keyboard';

/**
 * Input that edits as free text and commits on blur/Enter/unmount/page hide. Each commit
 * saves the profile and re-derives the whole dashboard from it, so a keystroke
 * must never be a commit: the number fields' store clamp would rewrite them
 * mid-edit (typing "45" must not snap to 10 after the "4"), and the role field
 * would rebuild the plan per letter.
 */
function DraftInput({
  value,
  onCommit,
  ...rest
}: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string;
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef({ draft, onCommit });
  pending.current = { draft, onCommit };
  useEffect(
    () => () => {
      if (pending.current.draft !== null) pending.current.onCommit(pending.current.draft);
    },
    [],
  );
  const commit = () => {
    if (draft === null) return;
    onCommit(draft);
    setDraft(null);
  };
  // A reload or tab close with the caret still in the field fires no blur and
  // runs no unmount cleanup — only pagehide/hidden reach a draft in flight.
  useOnPageHidden(commit);
  return (
    <input
      {...rest}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isImeComposing(event)) commit();
      }}
    />
  );
}

function DraftNumberInput({
  value,
  onCommit,
  ...rest
}: Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> & {
  value: number;
  onCommit: (next: number) => void;
}) {
  return (
    <DraftInput
      type="number"
      {...rest}
      value={String(value)}
      onCommit={(next) => {
        // A cleared field is not a request for 0 (Number('') is 0, which the
        // store clamps to the minimum); the stored value shows again instead.
        const parsed = Number(next);
        if (next.trim() !== '' && Number.isFinite(parsed)) onCommit(parsed);
      }}
    />
  );
}

export function DashboardPlanPanel({
  days,
  profile,
  insights,
  weeklyGoal,
  copyState,
  onUpdateProfile,
  onWeeklyGoalChange,
  onCopyCoachBrief,
}: {
  days: number | null;
  profile: LearningProfile;
  insights: Pick<LearningInsights, 'phase' | 'coachBrief' | 'coachAgenda' | 'todayMinutes'>;
  weeklyGoal: number;
  copyState: 'idle' | 'copied' | 'failed';
  onUpdateProfile: (next: Partial<LearningProfile>) => void;
  onWeeklyGoalChange: (value: number) => void;
  onCopyCoachBrief: () => void;
}) {
  return (
    <div className="lw-plan learn-dash-columns ph-no-capture" data-analytics-sensitive="true">
      <section className="learning-command__panel learning-command__panel--setup">
        <p className="learning-command__plan-window">
          <CalendarClockIcon aria-hidden="true" /> {interviewCountdown(days, 'sentence')} ·{' '}
          {insights.phase.label}
        </p>
        <div className="learning-command__section-title">
          <span role="heading" aria-level={2}>
            <Settings2Icon /> Preparation settings
          </span>
          <p>Shape the daily plan around your actual interview.</p>
        </div>
        <label>
          Target role
          <DraftInput
            value={profile.targetRole}
            onCommit={(next) => onUpdateProfile({ targetRole: next })}
            placeholder="e.g. Senior software engineer"
            maxLength={100}
          />
        </label>
        <div className="learning-command__settings-row">
          <label>
            Interview focus
            <select
              value={profile.roleFocus}
              onChange={(event) =>
                onUpdateProfile({
                  roleFocus: event.target.value as typeof profile.roleFocus,
                })
              }
            >
              {INTERVIEW_BLUEPRINTS.map((blueprint) => (
                <option key={blueprint.id} value={blueprint.id}>
                  {blueprint.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Experience level
            <select
              value={profile.experienceLevel}
              onChange={(event) =>
                onUpdateProfile({
                  experienceLevel: event.target.value as typeof profile.experienceLevel,
                })
              }
            >
              {EXPERIENCE_LEVELS.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="learning-command__settings-row">
          <label>
            Target company
            <select
              value={profile.targetCompanyId}
              onChange={(event) =>
                onUpdateProfile({
                  targetCompanyId: event.target.value,
                })
              }
            >
              <option value="">Not sure yet</option>
              {INTERVIEW_COMPANIES.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Interview date
            <input
              type="date"
              value={profile.interviewDate}
              onChange={(event) => onUpdateProfile({ interviewDate: event.target.value })}
            />
          </label>
          <label>
            Daily minutes
            <DraftNumberInput
              min={10}
              max={240}
              step={5}
              value={profile.dailyMinutes}
              onCommit={(next) => onUpdateProfile({ dailyMinutes: next })}
            />
          </label>
        </div>
        <label>
          Weekly practice actions
          <DraftNumberInput min={1} max={100} value={weeklyGoal} onCommit={onWeeklyGoalChange} />
        </label>
        <p className="learning-command__hint">
          An action is one attempt, one passing run, or one review — so a single problem usually
          logs a few.
        </p>
        <p className="learning-command__pace">
          <TimerIcon aria-hidden="true" /> {insights.phase.guidance} Today’s queue stops at{' '}
          {insights.todayMinutes} of your {profile.dailyMinutes} planned minutes.
        </p>
        {insights.phase.id === 'reset' ? (
          <button
            tabIndex={0}
            type="button"
            className="learning-command__quiet"
            onClick={() => onUpdateProfile({ interviewDate: '' })}
          >
            Clear past interview date
          </button>
        ) : null}
      </section>

      {/* Collapsed by default: settings are the panel's job; the shareable
          brief is one disclosure away with its pipeline untouched. */}
      <details className="learning-command__coach-fold">
        <summary>
          <ClipboardCheckIcon aria-hidden="true" /> Coach brief
        </summary>
        <section className="learning-command__coach" aria-label="Coach brief">
          <div>
            <h2>Coach brief, ready for a 1:1</h2>
            <span>{insights.coachBrief}</span>
            <ol>
              {insights.coachAgenda.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </div>
          <button tabIndex={0} type="button" onClick={onCopyCoachBrief}>
            <CopyIcon aria-hidden="true" />{' '}
            {copyState === 'copied'
              ? 'Copied brief'
              : copyState === 'failed'
                ? 'Copy failed'
                : 'Copy brief'}
          </button>
        </section>
      </details>
    </div>
  );
}
