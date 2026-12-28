import { useMemo } from 'react';
import {
  CalendarClockIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  FileLock2Icon,
  Repeat2Icon,
  SparklesIcon,
} from 'lucide-react';
import type {
  Assignment,
  EducatorLearnerDetail,
  LearnerSnapshot,
} from '@linearbits/shared/api/learningContracts';
import { cn } from '@linearbits/shared/ui/cn';
import { READABLE_DATE_TIME, formatDateTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import { StatCard } from '@admin/shell/StatCard';
import { Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';

export function readableDate(value?: string): string {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No due date';
  return formatDateTime(value, READABLE_DATE_TIME);
}

export function dueDateValue(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function assignmentItems(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

/**
 * Everything an educator types about one learner. The learner id is part of
 * the draft so a selection change — the picker, or a Refresh that drops the
 * selected learner — can never carry a half-written assignment or private note
 * onto someone else's record.
 */
export type CoachingDraft = {
  learnerId: string;
  title: string;
  itemIds: string;
  dueAt: string;
  note: string;
};

export function emptyDraft(learnerId: string): CoachingDraft {
  return { learnerId, title: '', itemIds: '', dueAt: '', note: '' };
}

export const sectionCls = 'space-y-2 rounded-lg border border-edge bg-panel p-3';

/** Shared evidence per day, oldest first, for the last two weeks it covers. */
function evidencePerDay(timeline: LearnerSnapshot['evidenceTimeline']): number[] {
  const counts = new Map<string, number>();
  for (const evidence of timeline) {
    const day = evidence.occurredAt.slice(0, 10);
    if (day) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([, count]) => count);
}

export function ScopeLocked({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 text-xs text-ink3">
      <FileLock2Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

export function AssignmentsSection({
  detail,
  enabled,
  working,
  draft,
  onDraft,
  onAssign,
  onStatus,
}: {
  detail: EducatorLearnerDetail;
  enabled: boolean;
  working: boolean;
  draft: CoachingDraft;
  onDraft: (patch: Partial<Omit<CoachingDraft, 'learnerId'>>) => void;
  onAssign: () => void;
  onStatus: (assignment: Assignment, status: 'assigned' | 'in_progress') => void;
}) {
  return (
    <section className={sectionCls}>
      <div className="flex items-center gap-2">
        <ClipboardListIcon className="h-4 w-4 text-accent" aria-hidden />
        <h3 className="text-sm font-semibold text-ink">Assignments</h3>
      </div>
      {enabled ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Assignment title" className="sm:col-span-2">
              <input
                className={inputCls}
                value={draft.title}
                onChange={(event) => onDraft({ title: event.target.value })}
              />
            </Field>
            <Field label="Catalog item IDs" hint="Comma separated, e.g. two-sum, valid-anagram">
              <input
                className={inputCls}
                value={draft.itemIds}
                onChange={(event) => onDraft({ itemIds: event.target.value })}
              />
            </Field>
            <Field label="Due date">
              <input
                type="datetime-local"
                className={inputCls}
                value={draft.dueAt}
                onChange={(event) => onDraft({ dueAt: event.target.value })}
              />
            </Field>
          </div>
          <button
            tabIndex={working ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={working}
            onClick={onAssign}
          >
            <CalendarClockIcon className="h-3.5 w-3.5" />
            Assign
          </button>
          <div className="space-y-1">
            {detail.assignments.length === 0 ? (
              <p className="text-xs text-ink3">No assignments yet.</p>
            ) : null}
            {detail.assignments.map((assignment) => (
              <article
                key={assignment.id}
                className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-2 py-1.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink" title={assignment.title}>
                      {assignment.title}
                    </p>
                    <p className="text-[11px] text-ink3">
                      {assignment.itemIds.length}{' '}
                      {assignment.itemIds.length === 1 ? 'activity' : 'activities'} ·{' '}
                      {readableDate(assignment.dueAt)}
                    </p>
                  </div>
                  {assignment.status === 'assigned' || assignment.status === 'in_progress' ? (
                    <select
                      className={cn(inputCls, 'w-auto')}
                      aria-label={`Status for ${assignment.title}`}
                      value={assignment.status}
                      disabled={working}
                      onChange={(event) =>
                        onStatus(assignment, event.target.value as 'assigned' | 'in_progress')
                      }
                    >
                      <option value="assigned">Assigned</option>
                      <option value="in_progress">In progress</option>
                    </select>
                  ) : (
                    <span className="text-xs text-ink3">
                      {assignment.status === 'completed' ? 'Completed' : 'Canceled'}
                    </span>
                  )}
                </div>
                <p className="mt-1 break-words font-mono text-[11px] text-ink3">
                  {assignment.itemIds.join(' · ')}
                </p>
              </article>
            ))}
          </div>
        </>
      ) : (
        <ScopeLocked>This learner has not shared assignment access.</ScopeLocked>
      )}
    </section>
  );
}

export function EvidenceSection({
  detail,
  scopes,
}: {
  detail: EducatorLearnerDetail;
  scopes: readonly string[];
}) {
  const canSeeCompletions = scopes.includes('progress') || scopes.includes('assessments');
  const canSeeReviews = scopes.includes('reviews');
  const snapshot = detail.snapshot;
  const weakSkills = useMemo(
    () => [...(snapshot?.skills ?? [])].sort((a, b) => a.masteryPct - b.masteryPct),
    [snapshot?.skills],
  );
  return (
    <section className={sectionCls}>
      <div className="flex items-center gap-2">
        <SparklesIcon className="h-4 w-4 text-accent" aria-hidden />
        <h3 className="text-sm font-semibold text-ink">Shared evidence</h3>
      </div>
      {!(canSeeCompletions || canSeeReviews) || !snapshot ? (
        <p className="text-xs text-ink3">No shared evidence is available for this educator.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {canSeeCompletions ? (
              <StatCard
                icon={CheckCircle2Icon}
                label="Completed activities"
                value={snapshot.completedItemIds.length}
                tone="good"
                {...(snapshot.evidenceTimeline.length > 1
                  ? { bars: evidencePerDay(snapshot.evidenceTimeline) }
                  : {})}
              />
            ) : null}
            {canSeeReviews ? (
              <StatCard
                icon={Repeat2Icon}
                label="Reviews due"
                value={snapshot.reviewBacklog}
                tone={snapshot.reviewBacklog > 0 ? 'warn' : 'good'}
              />
            ) : null}
          </div>
          {scopes.includes('progress') ? (
            <div>
              <p className={consoleChrome.metaLabel}>Weak skills</p>
              <div className="mt-1 space-y-0.5">
                {weakSkills.length === 0 ? (
                  <p className="text-xs text-ink3">No scored skill evidence shared.</p>
                ) : null}
                {weakSkills.slice(0, 8).map((skill) => (
                  <div
                    key={skill.skillId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-edge px-2 py-1.5 text-xs"
                  >
                    <span className="truncate text-ink">{skill.skillId}</span>
                    <span className="shrink-0 tabular-nums text-ink3">
                      {Math.round(skill.masteryPct)}% · {skill.evidenceCount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div>
            <p className={consoleChrome.metaLabel}>Evidence timeline</p>
            <div className="mt-1 space-y-0.5">
              {snapshot.evidenceTimeline.length === 0 ? (
                <p className="text-xs text-ink3">No evidence in the shared scopes yet.</p>
              ) : null}
              {snapshot.evidenceTimeline.slice(0, 12).map((evidence) => (
                <div
                  key={evidence.id}
                  className="flex items-center gap-2 rounded-lg border border-edge px-2 py-1.5"
                >
                  <CheckCircle2Icon className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate text-xs text-ink">
                      {evidence.kind.replaceAll('_', ' ')} · {evidence.itemId}
                    </p>
                    <p className="text-[11px] text-ink3">
                      {readableDate(evidence.occurredAt)}
                      {typeof evidence.scorePct === 'number'
                        ? ` · ${Math.round(evidence.scorePct)}%`
                        : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
