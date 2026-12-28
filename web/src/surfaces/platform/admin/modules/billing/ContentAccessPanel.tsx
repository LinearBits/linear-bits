/**
 * Content access — which courses and problems need Pro.
 *
 * Every switch here is a plan paywall (a `billing.paywalls` row that requires
 * premium_content and names no offer). A row that is sold separately, or gated
 * by another entitlement, is shown read-only: it belongs to Billing Catalog →
 * Paywalls, and the server refuses to touch it from this lens.
 *
 * The state shown is what a signed-in FREE account gets, recomputed live from
 * the drafts: a Pro course locks every problem placed in it (unless the problem
 * is in the curated free set), and a problem placed in several courses is Pro
 * when any one placement is. Edits stay drafts until "Review & save" sends the
 * changed ids, with a reason, as one audited request.
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  BookOpenIcon,
  CrownIcon,
  DownloadIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  UnlockIcon,
} from 'lucide-react';
import { downloadAuditedCsv } from '@admin/lib/exportAudit';
import {
  fetchAdminContentAccess,
  updateAdminContentAccess,
  type AdminContentAccess,
  type AdminContentAccessCourse,
  type AdminContentAccessProblem,
  type AdminContentAccessUpdate,
} from '@linearbits/shared/billing/adminApi';
import { countLabel } from '@/lib/utils/plural';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  btnCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import {
  filterContentAccessGroups,
  type ContentAccessDrafts as Drafts,
  type ContentAccessTier as Tier,
} from './contentAccessFilter';
import {
  derive,
  pruneDrafts,
  TIER_LABELS,
  withDraft,
  type ChangeLine,
} from './contentAccessHelpers';
import { CourseGroup } from './ContentAccessGroups';
import { ContentAccessReviewDialog } from './ContentAccessReviewDialog';

export function ContentAccessPanel({ onSaved }: { onSaved?: () => void } = {}) {
  const { toast } = useToast();
  const canManageCatalog = useAdminModulePermission('billing-catalog', 'manage');
  const canManageContent = useAdminModulePermission('content', 'manage');
  const canManage = canManageCatalog || canManageContent;

  const [data, setData] = useState<AdminContentAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [courseDrafts, setCourseDrafts] = useState<Drafts>({});
  const [problemDrafts, setProblemDrafts] = useState<Drafts>({});
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState<Tier>('all');
  const [courseFilter, setCourseFilter] = useState('');
  const [openState, setOpenState] = useState<Record<string, boolean>>({});
  const [reviewing, setReviewing] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminContentAccess();
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Content access unavailable.');
      return;
    }
    setError('');
    setData(res.data);
    setCourseDrafts((drafts) => pruneDrafts(drafts, res.data.courses));
    setProblemDrafts((drafts) => pruneDrafts(drafts, res.data.problems));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const derived = useMemo(
    () => (data ? derive(data, courseDrafts, problemDrafts) : null),
    [data, courseDrafts, problemDrafts],
  );
  const courseTitles = useMemo(
    () => new Map((data?.courses ?? []).map((c) => [c.id, c.title])),
    [data],
  );
  const sortedCourses = useMemo(
    () =>
      [...(data?.courses ?? [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.title.localeCompare(b.title),
      ),
    [data],
  );
  const problemsByCourse = useMemo(() => {
    const map = new Map<string, AdminContentAccessProblem[]>();
    for (const problem of data?.problems ?? []) {
      for (const courseId of new Set(problem.placements.map((p) => p.courseId))) {
        const list = map.get(courseId) ?? [];
        list.push(problem);
        map.set(courseId, list);
      }
    }
    return map;
  }, [data]);

  const setCourse = useCallback(
    (course: AdminContentAccessCourse, isPro: boolean) =>
      setCourseDrafts((d) => withDraft(d, course.id, isPro, course.isPro)),
    [],
  );
  const setProblem = useCallback(
    (problem: AdminContentAccessProblem, isPro: boolean) =>
      setProblemDrafts((d) => withDraft(d, problem.id, isPro, problem.isPro)),
    [],
  );
  const toggleOpen = useCallback(
    (courseId: string, currentlyOpen: boolean) =>
      setOpenState((s) => ({ ...s, [courseId]: !currentlyOpen })),
    [],
  );

  const quickAction = useCallback(
    (course: AdminContentAccessCourse, action: 'easy-free' | 'all-pro' | 'all-free') => {
      if (!derived) return;
      const editable = (problemsByCourse.get(course.id) ?? []).filter((p) => !p.requirement);
      const isEasy = (p: AdminContentAccessProblem) => p.difficulty.trim().toLowerCase() === 'easy';
      let nextProblems = problemDrafts;
      let nextCourses = courseDrafts;
      const put = (p: AdminContentAccessProblem, isPro: boolean) => {
        nextProblems = withDraft(nextProblems, p.id, isPro, p.isPro);
      };
      if (action === 'all-pro') {
        for (const p of editable) put(p, true);
      } else if (action === 'all-free') {
        if (!course.requirement)
          nextCourses = withDraft(nextCourses, course.id, false, course.isPro);
        for (const p of editable) put(p, false);
      } else {
        // Easy problems cannot be free inside a Pro course, so the course
        // switch moves to Free and the rest keep Pro on their own switch.
        const coursePro = !course.requirement && (courseDrafts[course.id] ?? course.isPro);
        if (coursePro) nextCourses = withDraft(nextCourses, course.id, false, course.isPro);
        for (const p of editable) {
          if (isEasy(p)) put(p, false);
          // Keep Pro only what this course was locking: a free-set placement
          // stays open in a Pro course, so walling it on its own switch would
          // turn a free problem Pro.
          else if (coursePro && derived.problems.get(p.id)?.viaCourses.includes(course.id)) {
            put(p, true);
          }
        }
      }
      setCourseDrafts(nextCourses);
      setProblemDrafts(nextProblems);
    },
    [courseDrafts, derived, problemDrafts, problemsByCourse],
  );

  const discard = () => {
    setCourseDrafts({});
    setProblemDrafts({});
  };

  const changeLines = useMemo<ChangeLine[]>(() => {
    if (!data) return [];
    const lines: ChangeLine[] = [];
    for (const course of data.courses) {
      if (course.id in courseDrafts) {
        lines.push({
          key: `c:${course.id}`,
          kind: 'Course',
          title: course.title,
          from: course.isPro,
          to: courseDrafts[course.id]!,
        });
      }
    }
    for (const problem of data.problems) {
      if (problem.id in problemDrafts) {
        lines.push({
          key: `p:${problem.id}`,
          kind: 'Problem',
          title: problem.title,
          from: problem.isPro,
          to: problemDrafts[problem.id]!,
        });
      }
    }
    return lines;
  }, [data, courseDrafts, problemDrafts]);
  // The bar, the dialog and the unsaved warning count the same lines.
  const changeCount = changeLines.length;
  const dirty = changeCount > 0;
  useUnsavedChangesWarning(dirty);
  const difficultySummary = useMemo(() => {
    const out: Record<'easy' | 'medium' | 'hard', { free: number; pro: number }> = {
      easy: { free: 0, pro: 0 },
      medium: { free: 0, pro: 0 },
      hard: { free: 0, pro: 0 },
    };
    if (!data || !derived) return out;
    for (const p of data.problems) {
      const d = p.difficulty.trim().toLowerCase();
      const bucket = d === 'hard' ? out.hard : d === 'medium' ? out.medium : out.easy;
      const st = derived.problems.get(p.id);
      if (st?.effectivePro) bucket.pro += 1;
      else bucket.free += 1;
    }
    return out;
  }, [data, derived]);

  const closeReview = () => {
    if (saving) return;
    setReviewing(false);
    setSaveError('');
  };

  const save = async () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      setSaveError('A reason is required: it is recorded in the audit log.');
      return;
    }
    const body: AdminContentAccessUpdate = { reason: trimmed };
    const courses = Object.entries(courseDrafts).map(([courseId, isPro]) => ({ courseId, isPro }));
    const problems = Object.entries(problemDrafts).map(([problemId, isPro]) => ({
      problemId,
      isPro,
    }));
    if (courses.length) body.courses = courses;
    if (problems.length) body.problems = problems;
    setSaving(true);
    setSaveError('');
    const res = await updateAdminContentAccess(body).finally(() => setSaving(false));
    if (!res.ok) {
      const message = res.error || 'Save failed — nothing changed.';
      setSaveError(message);
      toast(message, 'bad');
      // A 400/409 usually means the rows moved under the drafts (archived,
      // or now sold separately); a fresh read prunes those drafts.
      if (res.status === 400 || res.status === 409) await load();
      return;
    }
    toast(`Content access saved: ${countLabel(changeLines.length, 'change')}.`, 'good');
    setReviewing(false);
    setReason('');
    discard();
    onSaved?.();
    await load();
  };

  const deferredQuery = useDeferredValue(query);
  const needle = deferredQuery.trim().toLowerCase();
  const proCourseCount = useMemo(
    () =>
      data && derived ? data.courses.filter((course) => derived.courseIsPro(course)).length : 0,
    [data, derived],
  );
  const groups = useMemo(
    () =>
      filterContentAccessGroups({
        derived,
        sortedCourses,
        problemsByCourse,
        courseFilter,
        needle,
        tier,
        courseDrafts,
        problemDrafts,
      }),
    [
      derived,
      sortedCourses,
      problemsByCourse,
      courseFilter,
      needle,
      tier,
      courseDrafts,
      problemDrafts,
    ],
  );

  if (loading && !data) return <LoadingLine>Loading content access…</LoadingLine>;
  if (!data || !derived) {
    return (
      <ErrorRetry message={error || 'Content access unavailable.'} onRetry={() => void load()} />
    );
  }

  const isOpen = (courseId: string) =>
    openState[courseId] ?? (needle !== '' || tier === 'changed' || courseFilter === courseId);

  return (
    <section className="flex min-h-full flex-col gap-2" aria-label="Content access">
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="relative min-w-[12rem] flex-[2_1_14rem]">
          <SearchIcon
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            className={cn(inputCls, 'pl-7')}
            type="search"
            aria-label="Search problems"
            placeholder="Search title, id, or topic"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className={cn(inputCls, 'w-auto flex-none')}
          aria-label="Access filter"
          value={tier}
          onChange={(e) => setTier(e.target.value as Tier)}
        >
          {(Object.keys(TIER_LABELS) as Tier[]).map((value) => (
            <option key={value} value={value}>
              {TIER_LABELS[value]}
            </option>
          ))}
        </select>
        <select
          className={cn(inputCls, 'w-auto max-w-[14rem] flex-[1_1_9rem]')}
          aria-label="Course"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
        >
          <option value="">All courses</option>
          {sortedCourses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
        <p
          className="text-[11px] tabular-nums text-ink3"
          aria-live="polite"
          data-testid="content-access-totals"
        >
          {derived.totals.free} free · {derived.totals.pro} Pro of {derived.totals.problems}
          {dirty ? ' (after changes)' : ''}
        </p>
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 text-[10px] font-medium',
            derived.totals.free === 20
              ? 'border-good/40 bg-good/10 text-ink2'
              : 'border-warn/40 bg-warn/10 text-warn',
          )}
          title="Monetization Playbook target: 20 curated Free problems"
        >
          E {difficultySummary.easy.free}/{difficultySummary.easy.free + difficultySummary.easy.pro}{' '}
          · M {difficultySummary.medium.free}/
          {difficultySummary.medium.free + difficultySummary.medium.pro} · H{' '}
          {difficultySummary.hard.free}/{difficultySummary.hard.free + difficultySummary.hard.pro}{' '}
          free
          {derived.totals.free === 20
            ? ' · Free-20 aligned'
            : ` · ${derived.totals.free} free vs 20 target`}
        </span>
        <span className="flex-1" />
        <InfoButton
          label="About Content access"
          align="end"
          icon={ShieldCheckIcon}
          info={{
            title: 'Content access',
            summary:
              'What a signed-in Free account can practise: every course with its problems, and the switches that make them Pro.',
            points: [
              'A course switch is a premium_content paywall: it makes every problem placed in that course Pro, except the curated free practice set.',
              'A problem switch walls that one problem wherever it is placed.',
              'Drafts stay local until Review & save, which sends them with a required reason as one audited change.',
            ],
            note: 'Sold-separately (offer) rows are shown read-only here and edited in Paywalls. Writes need the platform owner.',
          }}
        />
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          aria-label="Export content access CSV"
          disabled={exporting || data.problems.length === 0}
          onClick={() => {
            setExporting(true);
            const exportProblems = groups.flatMap((g) =>
              g.problems.map((p) => {
                const st = derived.problems.get(p.id);
                return [
                  g.course.id,
                  g.course.title,
                  p.id,
                  p.title,
                  p.difficulty,
                  st?.effectivePro ? 'pro' : 'free',
                  st?.ownPro ? 'yes' : 'no',
                ];
              }),
            );
            void downloadAuditedCsv(
              'billing_content_access',
              'content-access-rules.csv',
              [
                'Course ID',
                'Course',
                'Problem ID',
                'Title',
                'Difficulty',
                'Effective Tier',
                'Own Switch',
              ],
              exportProblems,
              { tier, course: courseFilter, q: query },
            )
              .then(() => toast('Content access rules exported.', 'good'))
              .catch((err) => toast(err instanceof Error ? err.message : 'Export failed.', 'bad'))
              .finally(() => setExporting(false));
          }}
        >
          <DownloadIcon className="h-3.5 w-3.5" /> Export CSV
        </button>
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          aria-label="Refresh content access"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
        </button>
      </div>
      <StatGrid>
        <StatCard
          label="Free problems"
          value={derived.totals.free.toLocaleString()}
          sub={`of ${countLabel(derived.totals.problems, 'problem')}${dirty ? ' after changes' : ''}`}
          icon={UnlockIcon}
          tone="good"
          ring={{
            value: derived.totals.free,
            max: derived.totals.problems || 1,
            label: 'Share of problems a Free member can practise',
          }}
          info={{
            summary:
              'Problems a signed-in Free member can practise right now, recomputed live from your drafts.',
          }}
        />
        <StatCard
          label="Pro problems"
          value={derived.totals.pro.toLocaleString()}
          sub="own switch, entitlement wall, or a Pro course"
          icon={CrownIcon}
          tone="accent"
          info={{
            summary:
              'Problems behind Pro for a Free member: their own paywall, an entitlement wall on the row, or a placement in a Pro course (except the free practice set).',
          }}
        />
        <StatCard
          label="Pro courses"
          value={proCourseCount.toLocaleString()}
          sub={`of ${countLabel(data.courses.length, 'course')}`}
          icon={BookOpenIcon}
          tone="info"
          ring={{
            value: proCourseCount,
            max: data.courses.length || 1,
            label: 'Share of courses that are Pro',
          }}
          info={{
            summary:
              'Courses whose premium_content paywall locks every problem placed in them, wherever else the problem is placed.',
          }}
        />
        <StatCard
          label="Unsaved changes"
          value={changeCount.toLocaleString()}
          sub={dirty ? 'Review & save sends them together' : 'nothing staged'}
          icon={ShieldCheckIcon}
          tone={dirty ? 'warn' : 'neutral'}
          info={{
            summary:
              'Course and problem switches you have flipped but not saved. They go in one audited request with a required reason.',
          }}
        />
      </StatGrid>
      {canManage ? null : (
        <p className="text-[11px] text-ink3">
          Read-only: changing access needs Billing Catalog or Content Studio manage.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}

      {groups.length ? (
        <ul className="space-y-1.5">
          {groups.map(({ course, problems }) => (
            <CourseGroup
              key={course.id}
              course={course}
              problems={problems}
              derived={derived}
              courseTitles={courseTitles}
              open={isOpen(course.id)}
              canManage={canManage}
              courseDrafts={courseDrafts}
              problemDrafts={problemDrafts}
              onToggleOpen={toggleOpen}
              onCourse={setCourse}
              onProblem={setProblem}
              onQuick={quickAction}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink3">No courses or problems match.</p>
      )}

      {canManage && dirty ? (
        <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel px-2.5 py-1.5 shadow-lg">
          <span className="text-xs font-semibold text-ink">
            {countLabel(changeCount, 'change')}
          </span>
          <span className="flex-1" />
          <button tabIndex={0} type="button" className={btnCls} onClick={discard}>
            Discard
          </button>
          <button
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            onClick={() => {
              setSaveError('');
              setReviewing(true);
            }}
          >
            Review &amp; save
          </button>
        </div>
      ) : null}

      <ContentAccessReviewDialog
        open={reviewing}
        saving={saving}
        reason={reason}
        saveError={saveError}
        changeLines={changeLines}
        totals={derived.totals}
        onClose={closeReview}
        onReasonChange={setReason}
        onSave={() => void save()}
      />
    </section>
  );
}
