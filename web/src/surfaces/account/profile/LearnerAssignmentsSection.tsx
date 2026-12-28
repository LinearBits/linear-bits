import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  ClipboardListIcon,
  Loader2Icon,
  PlayCircleIcon,
  RefreshCwIcon,
} from 'lucide-react';
import type { Assignment } from '@linearbits/shared';
import { Button } from '@linearbits/shared/ui/formControls';
import { useLiveCatalog } from '@/content/catalogStore';
import { cn } from '@/lib/utils/cn';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { chromeText } from '@/shell/chromeUi';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { getLearnerAssignments, saveLearnerAssignmentStatus } from '@/platform/api/coachingApi';
import { PLUGIN_META_SUMMARY } from '@/core/pluginMetaSummary';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestPlanProblemAccess } from '@/surfaces/learning/learn/plans/planProblemAccessRequest';
import { useWorkspaceNavigation } from '@/store/workspace';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { PremiumFeatureUpsell } from '@/surfaces/learning/learn/premium/PremiumFeatureUpsell';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { CardHeader, IconChip } from '@/components/shared/profileUi';

type LearnerStatus = Extract<Assignment['status'], 'assigned' | 'in_progress' | 'completed'>;

function itemLabel(catalog: ReturnType<typeof useLiveCatalog>, id: string): string {
  return catalog.getItem(id)?.title ?? PLUGIN_META_SUMMARY[id]?.t ?? id;
}

function formatDue(dueAt?: string): string | null {
  if (!dueAt) return null;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return null;
  return due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function statusLabel(status: Assignment['status']): string {
  switch (status) {
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Canceled';
    default:
      return 'Assigned';
  }
}

/**
 * Learner inbox for educator assignments. Completes the coach → learner loop:
 * admins create assignments; learners see them here and can start / complete.
 */
/**
 * A signed-in Free account gets the Pro prompt instead of this section: its
 * routes are Pro-only, so loading it only ever produced an "unavailable"
 * error. Guests and Pro accounts see the section as before.
 */
export function LearnerAssignmentsSection() {
  const access = usePersonalizationAccess();
  if (!access.needsSignIn && !access.planUnresolved && !access.canMark) {
    return (
      <PremiumFeatureUpsell
        feature="personalization"
        title="Coach assignments come with Pro"
        lede="Assignments from a coach you share your learning with are part of Pro."
      />
    );
  }
  return <LearnerAssignmentsSectionBody />;
}

function LearnerAssignmentsSectionBody() {
  const runtime = useAppRuntime();
  const { enterProblemInMode } = useWorkspaceNavigation();
  const { userId, isAnonymous, loading: authLoading, identityEpoch } = useAuth();
  const accountId = !authLoading && userId && !isAnonymous ? userId : null;
  const audienceKey = accountId ? JSON.stringify([accountId, identityEpoch]) : null;
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  // Shadows the module proxy: subscribing re-renders the rows (titles, lock
  // chips) when the API catalog replaces the boot one.
  const catalog = useLiveCatalog();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [statusFilter, setStatusFilter] = useState<Assignment['status'] | null>(null);
  const firstTitle = useRef<HTMLHeadingElement>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState('');
  const loadSeq = useRef(0);
  const activeMutationsRef = useRef(new Map<string, { audience: string }>());
  const audienceKeyRef = useRef(audienceKey);
  audienceKeyRef.current = audienceKey;

  const load = useCallback(
    async (cursor?: string) => {
      const seq = ++loadSeq.current;
      const append = Boolean(cursor);
      if (!accountId || !audienceKey) {
        setAssignments([]);
        setLoadedFor(null);
        setNextCursor(null);
        setError('Sign in free to see assignments from your coaches.');
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setLoadingMore(false);
      }
      setError('');
      const result = await getLearnerAssignments(cursor);
      if (seq !== loadSeq.current) return;
      if (!result.ok) {
        setError('Assignments are unavailable right now. Try again in a moment.');
        if (!append) {
          setAssignments([]);
          setNextCursor(null);
          setLoadedFor(audienceKey);
        }
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      // Keep server keyset order. Re-sorting merged pages would reshuffle
      // rows the learner already saw relative to the next cursor.
      const rows = result.data?.assignments ?? [];
      if (append) {
        setAssignments((current) => {
          const merged = new Map(current.map((row) => [row.id, row]));
          for (const row of rows) merged.set(row.id, row);
          return [...merged.values()];
        });
      } else {
        setAssignments(rows);
      }
      setLoadedFor(audienceKey);
      setNextCursor(result.data?.nextCursor ?? null);
      setLoading(false);
      setLoadingMore(false);
    },
    [accountId, audienceKey],
  );

  useEffect(() => {
    if (authLoading) return;
    setStatusFilter(null);
    setBusyIds(
      new Set(
        [...activeMutationsRef.current.entries()]
          .filter(([, token]) => token.audience === audienceKey)
          .map(([id]) => id),
      ),
    );
    void load();
    return () => {
      loadSeq.current += 1;
    };
  }, [authLoading, audienceKey, load]);

  const audienceLoaded = loadedFor === audienceKey;
  const visibleAssignments = audienceLoaded ? assignments : [];
  const statuses = new Map<Assignment['status'], number>();
  for (const { status } of visibleAssignments)
    statuses.set(status, (statuses.get(status) ?? 0) + 1);
  const selectedStatus = visibleAssignments.length ? statusFilter : null;
  if (selectedStatus && !statuses.has(selectedStatus)) statuses.set(selectedStatus, 0);
  const filteredAssignments = selectedStatus
    ? visibleAssignments.filter((assignment) => assignment.status === selectedStatus)
    : visibleAssignments;
  const visibleNextCursor = audienceLoaded ? nextCursor : null;
  const viewLoading = authLoading || Boolean(accountId && (!audienceLoaded || loading));
  const viewError =
    !authLoading && !accountId
      ? 'Sign in free to see assignments from your coaches.'
      : audienceLoaded
        ? error
        : '';

  const patchStatus = async (assignment: Assignment, status: LearnerStatus) => {
    const actionAudience = audienceKey;
    if (
      !actionAudience ||
      activeMutationsRef.current.get(assignment.id)?.audience === actionAudience
    )
      return false;
    const token = { audience: actionAudience };
    activeMutationsRef.current.set(assignment.id, token);
    setBusyIds((current) => new Set(current).add(assignment.id));
    setError('');
    try {
      const result = await saveLearnerAssignmentStatus(assignment.id, status);
      if (audienceKeyRef.current !== actionAudience) return false;
      if (!result.ok) {
        setError(humanizeRequestError(result, 'Could not update assignment status.'));
        return false;
      }
      setAssignments((current) =>
        current.map((row) => (row.id === assignment.id ? { ...row, ...result.data, status } : row)),
      );
      return true;
    } finally {
      if (activeMutationsRef.current.get(assignment.id) === token) {
        activeMutationsRef.current.delete(assignment.id);
        if (audienceKeyRef.current === actionAudience) {
          setBusyIds((current) => {
            const next = new Set(current);
            next.delete(assignment.id);
            return next;
          });
        }
      }
    }
  };

  const openItem = async (assignment: Assignment, itemId: string) => {
    const verdict = lockVerdictFor(itemId);
    // Same open test as plans (`!locked && !reason`): a walled item must not
    // mark the assignment begun and route the learner onto the wall.
    if (verdict.locked || verdict.reason) {
      requestPlanProblemAccess(itemId, verdict.reason ?? 'plan', runtime);
      return;
    }
    if (assignment.status === 'assigned') {
      const ok = await patchStatus(assignment, 'in_progress');
      if (!ok) return;
    }
    enterProblemInMode(itemId, 'learn');
  };

  const openFirstItem = (assignment: Assignment) => {
    const first = assignment.itemIds[0];
    if (!first) return;
    void openItem(assignment, first);
  };

  return (
    <div className="space-y-4">
      <div className="pf-card">
        <CardHeader
          icon={ClipboardListIcon}
          title="Assignments from coaches"
          description="Work your coach assigned shows up here. Start an item to mark it in progress; mark complete when you finish the set."
          actions={
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void load()}
              disabled={viewLoading || busyIds.size > 0}
              className="active:scale-95 touch-manipulation transition-transform"
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', viewLoading && 'animate-spin')} />
              Refresh
            </Button>
          }
        />
      </div>

      {viewError ? (
        <div
          role="alert"
          className={cn(
            'rounded-[var(--pf-radius-ctl)] border border-bad/30 bg-bad/10 p-3.5 text-bad',
            chromeText.sm,
          )}
        >
          <p>{viewError}</p>
          {!accountId ? (
            <Button
              type="button"
              size="xs"
              className="mt-2 active:scale-95 touch-manipulation transition-transform"
              onClick={() => openAuthDialog({ tab: 'signup', source: 'assignments' })}
            >
              Sign in free
            </Button>
          ) : null}
        </div>
      ) : null}

      {!authLoading && !accountId ? (
        <div aria-hidden="true" className="pf-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="pf-subhead">Sample coach assignment preview</span>
            <span className="pf-pill" data-tone="muted">
              Illustrative set
            </span>
          </div>
          <div className="pf-inset mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">
                  Sliding Window &amp; Two Pointers Sprint
                </p>
                <p className="mt-0.5 text-[0.6875rem] text-ink3">
                  In progress · 3 problems · Assigned by Coach Rivera
                </p>
              </div>
              <span className="pf-pill">2 / 3 completed</span>
            </div>
          </div>
        </div>
      ) : null}

      {viewLoading ? (
        <div role="status" className="pf-card flex items-center gap-2.5 text-ink3">
          <Loader2Icon className="h-4 w-4 animate-spin text-[var(--ph,var(--accent))]" />
          <span className={chromeText.sm}>Loading assignments…</span>
        </div>
      ) : null}

      {/* Not while an error is showing: "No open assignments" beside a
          load-failure alert asserted an empty list we never managed to read. */}
      {!viewLoading && !viewError && visibleAssignments.length === 0 ? (
        <div className="pf-empty">
          <IconChip icon={CircleDashedIcon} size="lg" />
          <p className={cn('max-w-sm text-ink3', chromeText.sm)}>
            No open assignments. When a coach assigns practice, it will appear here.
          </p>
        </div>
      ) : null}

      {!viewLoading && (statuses.size > 1 || selectedStatus) ? (
        <div
          role="group"
          aria-label="Filter loaded assignments by status"
          className="flex flex-wrap items-center gap-1 border-b border-edge pb-2"
        >
          {[null, ...statuses.keys()].map((status) => (
            <button
              tabIndex={0}
              key={status ?? 'all'}
              type="button"
              onClick={() => setStatusFilter(status)}
              aria-pressed={selectedStatus === status}
              className="inline-flex min-h-8 items-center gap-2 rounded-md border border-transparent px-2.5 text-xs font-medium text-ink3 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-pressed:border-edge aria-pressed:bg-panel aria-pressed:text-ink pointer-coarse:min-h-11"
            >
              {status ? statusLabel(status) : 'All'}
              <span className="font-mono tabular-nums text-ink3">
                {status ? statuses.get(status) : visibleAssignments.length}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {!viewLoading && selectedStatus && filteredAssignments.length === 0 ? (
        <div className="pf-card flex flex-wrap items-center justify-between gap-3">
          <p role="status" className={cn('min-w-0 flex-[1_1_12rem] text-ink2', chromeText.sm)}>
            No loaded assignments are {statusLabel(selectedStatus).toLowerCase()}.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStatusFilter(null);
              requestAnimationFrame(() => firstTitle.current?.focus());
            }}
          >
            Show all assignments
          </Button>
        </div>
      ) : null}

      {!viewLoading && filteredAssignments.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-4">
          {filteredAssignments.map((assignment, index) => {
            const due = formatDue(assignment.dueAt);
            const busy = busyIds.has(assignment.id);
            const canUpdateStatus =
              assignment.status === 'assigned' || assignment.status === 'in_progress';
            return (
              <article
                key={assignment.id}
                className="pf-card pf-card--interactive min-w-0 [overflow-wrap:anywhere]"
                aria-label={assignment.title}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <IconChip icon={ClipboardListIcon} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4
                          ref={index === 0 ? firstTitle : undefined}
                          tabIndex={-1}
                          className="pf-card__title rounded-sm focus-visible:outline-accent"
                        >
                          {assignment.title}
                        </h4>
                        {assignment.status === 'completed' ? (
                          <span className="pf-pill" data-tone="good">
                            <CheckCircle2Icon className="h-3 w-3" />
                            Done
                          </span>
                        ) : assignment.status === 'in_progress' ? (
                          <span className="pf-pill">
                            <PlayCircleIcon className="h-3 w-3" />
                            Active
                          </span>
                        ) : null}
                      </div>
                      <p className={cn('mt-0.5 text-ink3', chromeText.sm)}>
                        {statusLabel(assignment.status)}
                        {assignment.createdByName ? ` · from ${assignment.createdByName}` : ''}
                        {due ? ` · due ${due}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canUpdateStatus && assignment.itemIds[0] ? (
                      <Button
                        size="xs"
                        onClick={() => openFirstItem(assignment)}
                        disabled={busy}
                        className="active:scale-95 touch-manipulation transition-transform shadow-theme-xs"
                      >
                        <PlayCircleIcon className="h-3.5 w-3.5" />
                        {assignment.status === 'assigned' ? 'Start' : 'Continue'}
                      </Button>
                    ) : null}
                    {/* Completion needs a start: an untouched set marked done
                        reads to the coach as finished with zero attempts. */}
                    {canUpdateStatus &&
                    (assignment.status === 'in_progress' || assignment.itemIds.length === 0) ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => void patchStatus(assignment, 'completed')}
                        disabled={busy}
                        className="active:scale-95 touch-manipulation transition-transform"
                      >
                        {busy ? (
                          <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2Icon className="h-3.5 w-3.5" />
                        )}
                        Mark complete
                      </Button>
                    ) : null}
                  </div>
                </div>
                {assignment.itemIds.length > 0 ? (
                  <ul className="mt-4 space-y-1 border-t border-edge pt-3">
                    {assignment.itemIds.map((itemId) => {
                      const catalogItem = catalog.getItem(itemId);
                      const label = itemLabel(catalog, itemId);
                      const lock = catalogLockPresentation(
                        catalogItem,
                        lockVerdictFor(itemId),
                        lockHold,
                      );
                      return (
                        <li
                          key={itemId}
                          className="-mx-1.5 flex min-w-0 items-center justify-between gap-2 rounded-md p-1.5 transition-colors hover:bg-[var(--ph-soft)]"
                        >
                          <button
                            tabIndex={busy ? -1 : 0}
                            type="button"
                            className={cn(
                              'min-w-0 text-start text-ink2 [overflow-wrap:anywhere] underline-offset-2 transition-colors hover:text-ink hover:underline active:scale-[0.99] touch-manipulation',
                              chromeText.sm,
                            )}
                            aria-label={`${label}${lock.ariaSuffix}`}
                            // An item starts the assignment; while that write is
                            // in flight a second click started a second one.
                            disabled={busy}
                            onClick={() => {
                              void openItem(assignment, itemId);
                            }}
                          >
                            {label}
                          </button>
                          {lock.locked ? (
                            <ContentLockChip
                              data-testid="assignment-item-lock"
                              unlock={lock.unlock}
                              itemKind={catalogItem?.kind}
                              className="shrink-0"
                            />
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}

      {!viewLoading && visibleNextCursor ? (
        <div className="flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void load(visibleNextCursor)}
            disabled={loadingMore || busyIds.size > 0}
            className="active:scale-95 touch-manipulation transition-transform"
          >
            {loadingMore ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
            {loadingMore ? 'Loading more assignments…' : 'Load more assignments'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
