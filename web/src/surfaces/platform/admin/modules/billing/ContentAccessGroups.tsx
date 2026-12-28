import { memo, useCallback, useId, type ReactNode } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import {
  type AdminContentAccessCourse,
  type AdminContentAccessProblem,
  type AdminContentAccessRequirement,
} from '@linearbits/shared/billing/adminApi';
import { countLabel } from '@/lib/utils/plural';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import {
  type ContentAccessDerived as Derived,
  type ContentAccessDrafts as Drafts,
  type ContentAccessProblemState as ProblemState,
} from './contentAccessFilter';
import { requirementLabel, requirementTitle } from './contentAccessHelpers';

const chipCls =
  'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none';

function DifficultyChip({ difficulty }: { difficulty: string }) {
  const level = difficulty.trim().toLowerCase();
  return (
    <span
      className={cn(
        chipCls,
        level === 'easy'
          ? 'border-good/40 bg-good/15 text-ink'
          : level === 'hard'
            ? 'border-bad/40 bg-bad/15 text-ink'
            : level === 'medium'
              ? 'border-warn/40 bg-warn/15 text-ink'
              : 'border-edge text-ink2',
      )}
    >
      {difficulty || 'Unrated'}
    </span>
  );
}

function RequirementChip({ requirement }: { requirement: AdminContentAccessRequirement }) {
  return (
    <span
      className={cn(chipCls, 'border-edge bg-panel2 text-ink2')}
      title={requirementTitle(requirement)}
    >
      {requirementLabel(requirement)}
    </span>
  );
}

/**
 * A Free | Pro segmented switch. One button with `role="switch"` keeps it a
 * single tab stop that Space/Enter toggles, and gives it one accessible name.
 */
function AccessSwitch({
  label,
  isPro,
  disabled,
  changed,
  onChange,
}: {
  label: string;
  isPro: boolean;
  disabled: boolean;
  changed?: boolean;
  onChange: (isPro: boolean) => void;
}) {
  const segment = (active: boolean, tone: 'free' | 'pro') =>
    cn(
      'px-2 py-0.5 transition',
      active
        ? tone === 'pro'
          ? 'bg-accent text-accent-contrast'
          : 'bg-panel text-ink shadow-sm'
        : 'text-ink3',
    );
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role="switch"
      aria-checked={isPro}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!isPro)}
      className={cn(
        'inline-flex shrink-0 items-center overflow-hidden rounded-md border border-edge bg-panel2 p-0.5 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60',
        changed && 'ring-1 ring-accent/50',
      )}
    >
      <span className={cn(segment(!isPro, 'free'), 'rounded-l')}>Free</span>
      <span className={cn(segment(isPro, 'pro'), 'rounded-r')}>Pro</span>
    </button>
  );
}

const ProblemRow = memo(function ProblemRow({
  problem,
  courseId,
  state,
  courseTitles,
  canManage,
  draftChanged,
  onProblem,
}: {
  problem: AdminContentAccessProblem;
  courseId: string;
  state: ProblemState;
  courseTitles: Map<string, string>;
  canManage: boolean;
  draftChanged: boolean;
  onProblem: (problem: AdminContentAccessProblem, isPro: boolean) => void;
}) {
  const onToggle = useCallback((next: boolean) => onProblem(problem, next), [onProblem, problem]);
  const here = problem.placements.find((p) => p.courseId === courseId);
  const elsewhere = [
    ...new Set(problem.placements.filter((p) => p.courseId !== courseId).map((p) => p.courseTitle)),
  ];
  const label = `${problem.title} access`;
  let control: ReactNode;
  let note: string | null = null;
  if (problem.requirement) {
    control = <RequirementChip requirement={problem.requirement} />;
  } else if (state.viaCourses.length > 0) {
    control = <AccessSwitch label={label} isPro disabled onChange={() => undefined} />;
    note = state.viaCourses.includes(courseId)
      ? 'Pro via course'
      : `Pro via ${state.viaCourses.map((id) => courseTitles.get(id) ?? id).join(', ')}`;
  } else {
    if (state.viaOther) note = 'Guests also meet a legacy item wall';
    control = (
      <AccessSwitch
        label={label}
        isPro={state.ownPro}
        disabled={!canManage}
        changed={draftChanged}
        onChange={onToggle}
      />
    );
  }
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md px-2 py-1.5',
        state.changed && 'bg-accent/5 ring-1 ring-accent/30',
      )}
      aria-label={problem.title}
    >
      <div className="min-w-0 flex-[1_1_14rem]">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink">
          <span className="font-medium">{problem.title}</span>
          <DifficultyChip difficulty={problem.difficulty} />
          {here?.freeSet ? (
            <span
              className={cn(chipCls, 'border-good/40 bg-good/10 text-ink')}
              title="In the curated free set: a Pro course does not lock it"
            >
              Free practice set
            </span>
          ) : null}
        </p>
        <p className="truncate text-[10px] text-ink3">
          <code>{problem.id}</code>
          {here?.topicTitle ? ` · ${here.topicTitle}` : ''}
          {elsewhere.length ? ` · also in ${elsewhere.join(', ')}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {note ? <span className="text-[10px] text-ink3">{note}</span> : null}
        {control}
      </div>
    </li>
  );
});

export const CourseGroup = memo(function CourseGroup({
  course,
  problems,
  derived,
  courseTitles,
  open,
  canManage,
  courseDrafts,
  problemDrafts,
  onToggleOpen,
  onCourse,
  onProblem,
  onQuick,
}: {
  course: AdminContentAccessCourse;
  problems: AdminContentAccessProblem[];
  derived: Derived;
  courseTitles: Map<string, string>;
  open: boolean;
  canManage: boolean;
  courseDrafts: Drafts;
  problemDrafts: Drafts;
  onToggleOpen: (courseId: string, currentlyOpen: boolean) => void;
  onCourse: (course: AdminContentAccessCourse, isPro: boolean) => void;
  onProblem: (problem: AdminContentAccessProblem, isPro: boolean) => void;
  onQuick: (course: AdminContentAccessCourse, action: 'easy-free' | 'all-pro' | 'all-free') => void;
}) {
  const bodyId = useId();
  const counts = derived.courseCounts.get(course.id) ?? { total: 0, pro: 0 };
  const isPro = derived.courseIsPro(course);
  const changed = course.id in courseDrafts;
  const handleToggleOpen = useCallback(
    () => onToggleOpen(course.id, open),
    [onToggleOpen, course.id, open],
  );
  const handleCourse = useCallback((next: boolean) => onCourse(course, next), [onCourse, course]);
  return (
    <li
      className={cn(
        'rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]',
        changed && 'ring-1 ring-accent/40',
      )}
      aria-label={`${course.title} course`}
    >
      <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
        <button
          tabIndex={0}
          type="button"
          className="flex min-w-0 flex-[1_1_14rem] items-center gap-1.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={handleToggleOpen}
        >
          <ChevronRightIcon
            className={cn('h-3.5 w-3.5 shrink-0 text-ink3 transition', open && 'rotate-90')}
            aria-hidden
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">{course.title}</span>
            <span className="block truncate text-[10px] text-ink3">
              {course.family || course.group || 'Course'} ·{' '}
              {counts.total
                ? `${counts.pro} Pro of ${countLabel(counts.total, 'problem')}`
                : 'No problems'}
            </span>
          </span>
        </button>
        {course.requirement ? (
          <RequirementChip requirement={course.requirement} />
        ) : (
          <AccessSwitch
            label={`${course.title} course access`}
            isPro={isPro}
            disabled={!canManage}
            changed={changed}
            onChange={handleCourse}
          />
        )}
      </div>
      {open ? (
        <div id={bodyId} className="border-t border-edge px-1 pb-1.5 pt-1">
          {canManage && problems.length ? (
            <div
              className="flex flex-wrap items-center gap-1.5 px-1 pb-1"
              role="group"
              aria-label={`${course.title} quick actions`}
            >
              <button
                tabIndex={0}
                type="button"
                className={cn(btnCls, 'min-h-7 py-0.5 text-[11px]')}
                onClick={() => onQuick(course, 'easy-free')}
              >
                Make Easy problems free
              </button>
              <button
                tabIndex={0}
                type="button"
                className={cn(btnCls, 'min-h-7 py-0.5 text-[11px]')}
                onClick={() => onQuick(course, 'all-pro')}
              >
                All problems Pro
              </button>
              <button
                tabIndex={0}
                type="button"
                className={cn(btnCls, 'min-h-7 py-0.5 text-[11px]')}
                onClick={() => onQuick(course, 'all-free')}
              >
                All Free
              </button>
            </div>
          ) : null}
          {problems.length ? (
            <ul className="space-y-0.5">
              {problems.map((problem) => (
                <ProblemRow
                  key={problem.id}
                  problem={problem}
                  courseId={course.id}
                  state={derived.problems.get(problem.id)!}
                  courseTitles={courseTitles}
                  canManage={canManage}
                  draftChanged={problem.id in problemDrafts}
                  onProblem={onProblem}
                />
              ))}
            </ul>
          ) : (
            <p className="px-2 py-1 text-[11px] text-ink3">No problems match.</p>
          )}
        </div>
      ) : null}
    </li>
  );
});
