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
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  BookOpenIcon,
  ChevronRightIcon,
  CrownIcon,
  DownloadIcon,
  Loader2Icon,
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
  type AdminContentAccessRequirement,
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
import { Dialog } from '@admin/shell/overlays';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import {
  filterContentAccessGroups,
  type ContentAccessDerived as Derived,
  type ContentAccessDrafts as Drafts,
  type ContentAccessProblemState as ProblemState,
  type ContentAccessTier as Tier,
} from './contentAccessFilter';

const MAX_REASON = 500;

const TIER_LABELS: Record<Tier, string> = {
  all: 'All',
  free: 'Free',
  pro: 'Pro',
  changed: 'Changed',
};

/** Only an entitlement wall reaches a signed-in member; offer rows are purchases. */
function requirementWalls(requirement: AdminContentAccessRequirement | undefined): boolean {
  return requirement?.kind === 'entitlement';
}

function courseLocks(course: AdminContentAccessCourse | undefined, drafts: Drafts) {
  if (!course) return false;
  return requirementWalls(course.requirement) || (drafts[course.id] ?? course.isPro);
}

/**
 * The server's rule for a signed-in Free member (content proCourseWall),
 * replayed over the drafts: Pro when the problem's own switch is on, its own
 * row is an entitlement wall, or any placement sits in a Pro course — unless
 * the problem is in the free practice set on any placement, which keeps every
 * placement open. Legacy item rows wall guests only; topic rows are off while
 * the free-learning policy is on.
 */
function derive(data: AdminContentAccess, courseDrafts: Drafts, problemDrafts: Drafts): Derived {
  const courses = new Map(data.courses.map((course) => [course.id, course]));
  const problems = new Map<string, ProblemState>();
  const courseCounts = new Map(data.courses.map((c) => [c.id, { total: 0, pro: 0 }]));
  let pro = 0;
  for (const problem of data.problems) {
    const ownPro = problemDrafts[problem.id] ?? problem.isPro;
    const viaCourses: string[] = [];
    let viaOther = false;
    const inFreeSet = problem.placements.some((placement) => placement.freeSet);
    for (const placement of problem.placements) {
      if (placement.gate === 'item') viaOther = true;
      // The course rule ignores legacy rows on the same placement, as the server does.
      if (!inFreeSet && courseLocks(courses.get(placement.courseId), courseDrafts)) {
        if (!viaCourses.includes(placement.courseId)) viaCourses.push(placement.courseId);
      }
    }
    const effectivePro = ownPro || requirementWalls(problem.requirement) || viaCourses.length > 0;
    if (effectivePro) pro += 1;
    problems.set(problem.id, {
      ownPro,
      viaCourses,
      viaOther,
      effectivePro,
      changed: problem.id in problemDrafts || effectivePro !== problem.effectivePro,
    });
    const counted = new Set<string>();
    for (const placement of problem.placements) {
      if (counted.has(placement.courseId)) continue;
      counted.add(placement.courseId);
      const counts = courseCounts.get(placement.courseId);
      if (!counts) continue;
      counts.total += 1;
      if (effectivePro) counts.pro += 1;
    }
  }
  return {
    courseIsPro: (course) => courseDrafts[course.id] ?? course.isPro,
    problems,
    courseCounts,
    totals: { problems: data.problems.length, free: data.problems.length - pro, pro },
  };
}

/** Sets `id` to `value`, dropping the draft when it matches the saved state. */
function withDraft(drafts: Drafts, id: string, value: boolean, saved: boolean): Drafts {
  const { [id]: _previous, ...rest } = drafts;
  return value === saved ? rest : { ...rest, [id]: value };
}

/**
 * Drops drafts a fresh read made moot: the row is gone (archived), turned into
 * a sold-separately or other non-plan wall this lens cannot edit, or already
 * holds the drafted value. Without this a stale draft kept every later save
 * failing (400/409) until Discard threw away the operator's other edits.
 */
function pruneDrafts<T extends { id: string; isPro: boolean; requirement?: unknown }>(
  drafts: Drafts,
  rows: readonly T[],
): Drafts {
  const byId = new Map(rows.map((row) => [row.id, row]));
  let changed = false;
  const out: Drafts = {};
  for (const [id, value] of Object.entries(drafts)) {
    const row = byId.get(id);
    if (!row || row.requirement || row.isPro === value) {
      changed = true;
      continue;
    }
    out[id] = value;
  }
  return changed ? out : drafts;
}

function requirementLabel(requirement: AdminContentAccessRequirement): string {
  switch (requirement.kind) {
    case 'offer':
      return 'Sold separately';
    case 'entitlement':
      return `Needs ${requirement.id ?? 'entitlement'}`;
    default:
      return 'Locked';
  }
}

function requirementTitle(requirement: AdminContentAccessRequirement): string {
  const what =
    requirement.kind === 'offer'
      ? `Offer ${requirement.id ?? ''}${requirement.entitlement ? ` (or ${requirement.entitlement})` : ''}`
      : requirement.kind === 'entitlement'
        ? `Entitlement ${requirement.id ?? ''}`
        : 'Legacy row with no requirement: signed-in members are not walled by it';
  return `${what}. Edit it in Billing Catalog → Paywalls.`;
}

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

const CourseGroup = memo(function CourseGroup({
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

type ChangeLine = {
  key: string;
  kind: 'Course' | 'Problem';
  title: string;
  from: boolean;
  to: boolean;
};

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

      <Dialog
        open={reviewing}
        onClose={closeReview}
        title="Save content access?"
        description="Applies to learners on the next catalog refresh. Only the rows listed here are written."
        width="max-w-lg"
        footer={
          <>
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              onClick={closeReview}
            >
              Cancel
            </button>
            <button
              tabIndex={0}
              type="button"
              className={primaryBtnCls}
              disabled={saving || !reason.trim() || changeLines.length === 0}
              onClick={() => void save()}
            >
              {saving ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save{' '}
              {countLabel(changeLines.length, 'change')}
            </button>
          </>
        }
      >
        <div className="space-y-2 text-xs">
          <ul className="max-h-60 space-y-0.5 overflow-auto text-ink2" aria-label="Pending changes">
            {changeLines.map((line) => (
              <li key={line.key}>
                <span className="text-ink3">{line.kind}:</span> {line.title} —{' '}
                {line.from ? 'Pro' : 'Free'} →{' '}
                <strong className="text-ink">{line.to ? 'Pro' : 'Free'}</strong>
              </li>
            ))}
          </ul>
          <p className="text-ink3">
            After saving: {derived.totals.free} free · {derived.totals.pro} Pro of{' '}
            {derived.totals.problems} problems.
          </p>
          <textarea
            className={cn(inputCls, 'min-h-16 w-full')}
            aria-label="Reason for the audit log"
            placeholder="Reason (required, recorded in the audit log)"
            value={reason}
            maxLength={MAX_REASON}
            onChange={(e) => setReason(e.target.value)}
          />
          {saveError ? (
            <p role="alert" className="text-bad">
              {saveError}
            </p>
          ) : null}
        </div>
      </Dialog>
    </section>
  );
}
