import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangleIcon,
  BookOpenCheckIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  GraduationCapIcon,
  RefreshCwIcon,
  RocketIcon,
  ShieldAlertIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { publishItem } from '@linearbits/shared/api/contentApi';
import { type ContentValidationResult } from '@linearbits/shared/api/learningContracts';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail } from '@admin/shell/detail/adminDetailContext';
import { LoadingLine, btnCls } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { pullAdminCatalogShared, refreshAdminCatalog } from '../contentSelection';
import { orderDraftsByPrerequisites, validateCatalogHealth } from './courseHealth';

function statusStyle(status: ContentValidationResult['status']) {
  if (status === 'healthy')
    return 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good';
  if (status === 'needs_attention')
    return 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn';
  return 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad';
}

const STATUS_RANK: Record<ContentValidationResult['status'], number> = {
  blocked: 0,
  needs_attention: 1,
  healthy: 2,
};

type HealthRow = { course: ApiContentCourse; result: ContentValidationResult };

// Module-level so the table's row keys stay stable across the re-renders an
// open details sidebar causes.
const healthRowKey = (row: HealthRow) => row.course.id;

function StatusBadge({ status }: { status: ContentValidationResult['status'] }) {
  return (
    <span className={cn(consoleChrome.badge, 'w-fit gap-1', statusStyle(status))}>
      {status === 'healthy' ? (
        <BookOpenCheckIcon className="h-3 w-3" />
      ) : (
        <CircleDashedIcon className="h-3 w-3" />
      )}
      {status.replaceAll('_', ' ')}
    </span>
  );
}

function IssueList({ issues }: { issues: ContentValidationResult['issues'] }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {issues.map((issue, index) => (
        <li key={`${issue.code}-${issue.itemId ?? index}`} className="text-[11px] text-ink3">
          <span
            className={cn('font-semibold', issue.severity === 'error' ? 'text-bad' : 'text-warn')}
          >
            {issue.severity}
          </span>{' '}
          — {issue.message}
          {issue.itemId ? <span className="ms-1 font-mono text-ink3">{issue.itemId}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function topicItemCount(course: ApiContentCourse): number {
  return (course.topics ?? []).reduce((count, topic) => count + (topic.items?.length ?? 0), 0);
}

export function CourseHealthPanel() {
  const runtime = useAppRuntime();
  const { toast } = useToast();
  const canEdit = useAdminPermission('content', 'edit');
  const req = useLatestRequest();
  const [courses, setCourses] = useState<ApiContentCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [publishProgress, setPublishProgress] = useState(0);

  // Every catalog write in this module fires the refresh event, so two pulls are
  // routinely in flight here; without the sequencer the slower, older response
  // wins and the matrix settles on the pre-write catalog.
  const load = useCallback(async () => {
    const reqId = req.begin();
    setLoading(true);
    setError(null);
    const catalog = await pullAdminCatalogShared(runtime);
    if (!req.isLatest(reqId)) return;
    if (!catalog) {
      setError('Course health is unavailable. Retry after the catalog reconnects.');
      setLoading(false);
      return;
    }
    setCourses(catalog);
    setLoading(false);
  }, [req, runtime]);

  useEffect(() => {
    void load();
    const onRefresh = () => void load();
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    return () => window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
  }, [load]);

  const results = useMemo(() => validateCatalogHealth(courses), [courses]);
  const byCourse = useMemo(
    () => new Map(results.map((result) => [result.courseId, result])),
    [results],
  );
  // Every required item still sitting in draft — the one issue an operator can
  // clear in bulk without opening each record.
  const draftItemIds = useMemo(
    () =>
      Array.from(
        new Set(
          results.flatMap((result) =>
            result.issues
              .filter((issue) => issue.code === 'unpublished_required_item' && issue.itemId)
              .map((issue) => issue.itemId as string),
          ),
        ),
      ),
    [results],
  );
  const totals = useMemo(
    () => ({
      healthy: results.filter((result) => result.status === 'healthy').length,
      blocked: results.filter((result) => result.status === 'blocked').length,
      warnings: results.reduce(
        (count, result) =>
          count + result.issues.filter((issue) => issue.severity === 'warning').length,
        0,
      ),
    }),
    [results],
  );

  const healthRows = useMemo<HealthRow[]>(
    () =>
      courses
        .filter((course) => !course.archived)
        .flatMap((course) => {
          const result = byCourse.get(course.id);
          return result ? [{ course, result }] : [];
        }),
    [byCourse, courses],
  );
  const errorCount = useMemo(
    () =>
      results.reduce(
        (count, result) =>
          count + result.issues.filter((issue) => issue.severity === 'error').length,
        0,
      ),
    [results],
  );
  const hasDetailHost = useAdminDetail() !== null;

  const columns = useMemo<AdminColumn<HealthRow>[]>(
    () => [
      {
        id: 'course',
        header: 'Course',
        sortValue: (row) => row.course.title,
        className: 'max-w-[18rem]',
        cell: (row) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{row.course.title}</p>
            <p className="truncate text-[11px] text-ink3">{row.course.id}</p>
          </div>
        ),
      },
      {
        id: 'required',
        header: 'Required',
        align: 'right',
        sortValue: (row) => row.result.requiredItems,
        cell: (row) => <span className="text-ink">{row.result.requiredItems}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        sortValue: (row) => STATUS_RANK[row.result.status],
        cell: (row) => <StatusBadge status={row.result.status} />,
      },
      {
        id: 'action',
        header: 'Teacher action',
        className: 'max-w-[24rem]',
        cell: ({ result }) => {
          const firstIssue = result.issues[0];
          if (!firstIssue) {
            return (
              <p className="truncate text-[11px] text-ink3">Core learning contract is complete.</p>
            );
          }
          const more = result.issues.length > 1 ? ` +${result.issues.length - 1} more` : '';
          // With the details sidebar a row click lists every issue; without one
          // (a test, a modal) the list stays one click away inline.
          return hasDetailHost ? (
            <p className="truncate text-[11px] text-ink3" title={firstIssue.message}>
              {firstIssue.message}
              {more}
            </p>
          ) : (
            <details className="min-w-0">
              <summary className="cursor-pointer truncate text-[11px] text-ink3">
                {firstIssue.message}
                {more}
              </summary>
              <IssueList issues={result.issues} />
            </details>
          );
        },
      },
    ],
    [hasDetailHost],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <h2 className="text-sm font-semibold text-ink">Course health</h2>
          <InfoButton
            label="About Course health"
            icon={GraduationCapIcon}
            info={{
              title: 'Course health',
              summary:
                'Each active course needs a foundation lesson, curated practice, an assessment, objectives, skills, and valid prerequisites.',
              points: [
                'Blocked courses have at least one error; needs attention means warnings only.',
                'Click a course for every issue and the items it names.',
                'Publish drafts puts every required draft live, prerequisites first.',
              ],
              note: 'Checked in the browser against the admin catalog, archived courses excluded. A published prerequisite may sit in another active course.',
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {canEdit && draftItemIds.length > 0 ? (
            <button
              tabIndex={loading ? -1 : 0}
              type="button"
              className={btnCls}
              onClick={() => setConfirmPublish(true)}
              disabled={loading}
            >
              <RocketIcon className="h-3.5 w-3.5" />
              Publish {draftItemIds.length} draft{draftItemIds.length === 1 ? '' : 's'}
            </button>
          ) : null}
          <button
            tabIndex={loading ? -1 : 0}
            type="button"
            className={btnCls}
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-xs text-bad"
        >
          <ShieldAlertIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {error}
        </div>
      ) : null}

      {/* Without this the tiles read 0 / 0 / 0 over an empty matrix while the
          catalog is still in flight — indistinguishable from a real result. */}
      {loading ? (
        <LoadingLine>Loading course health…</LoadingLine>
      ) : results.length === 0 ? (
        <div className="rounded-lg border border-edge bg-panel p-3 text-xs text-ink3">
          {/* A failed pull leaves `courses` empty too, and telling the operator to
              author a course during an outage is how a duplicate gets created. */}
          {error
            ? 'No courses could be read, so this is not an empty catalog. Retry once the connection is back.'
            : 'No unarchived courses yet. Create one in the Studio channel and it appears here.'}
        </div>
      ) : (
        <>
          <StatGrid className="md:grid-cols-3 xl:grid-cols-3">
            <StatCard
              icon={CheckCircle2Icon}
              label="Release-ready"
              value={totals.healthy}
              tone="good"
              ring={{ value: totals.healthy, max: results.length, label: 'Release-ready courses' }}
              sub={`of ${countLabel(results.length, 'active course')}`}
              info={{ summary: 'Courses that meet the whole learning contract with no issues.' }}
            />
            <StatCard
              icon={AlertTriangleIcon}
              label="Authoring warnings"
              value={totals.warnings}
              tone={totals.warnings > 0 ? 'warn' : 'good'}
              sub={
                draftItemIds.length > 0
                  ? `${countLabel(draftItemIds.length, 'required draft')}`
                  : 'No required drafts'
              }
              info={{
                summary:
                  'Warnings across every course — gaps a course can ship with, such as a required item still in draft.',
              }}
            />
            <StatCard
              icon={ShieldAlertIcon}
              label="Blocked courses"
              value={totals.blocked}
              tone={totals.blocked > 0 ? 'bad' : 'good'}
              alarm={totals.blocked > 0}
              sub={`${countLabel(errorCount, 'error')} in all`}
              info={{
                summary:
                  'Courses with at least one error, such as a missing assessment or a prerequisite learners cannot reach.',
              }}
            />
          </StatGrid>

          <AdminTable
            label="Course health matrix"
            rows={healthRows}
            columns={columns}
            rowKey={healthRowKey}
            minWidth="40rem"
            className="flex-none rounded-lg border border-edge bg-panel"
            focusable={false}
            detail={{
              icon: GraduationCapIcon,
              title: (row) => row.course.title,
              subtitle: (row) => row.course.id,
              badges: (row) => <StatusBadge status={row.result.status} />,
              render: ({ course, result }) => (
                <>
                  <AdminDetailSection
                    title="Course"
                    fields={[
                      { label: 'Course id', value: <code>{course.id}</code> },
                      { label: 'Family', value: course.family },
                      { label: 'Group', value: course.group },
                      { label: 'Topics', value: (course.topics ?? []).length },
                      { label: 'Items', value: topicItemCount(course) },
                      { label: 'Required items', value: result.requiredItems },
                    ]}
                  />
                  <AdminDetailSection
                    title={`Issues · ${result.issues.length}`}
                    {...(result.issues.length === 0
                      ? {
                          fields: [
                            {
                              label: 'Status',
                              value: 'Core learning contract is complete.',
                              wide: true,
                            },
                          ],
                        }
                      : {})}
                  >
                    {result.issues.length > 0 ? <IssueList issues={result.issues} /> : null}
                  </AdminDetailSection>
                </>
              ),
            }}
          />
        </>
      )}

      {confirmPublish && canEdit ? (
        <ConfirmDialog
          open
          onClose={() => setConfirmPublish(false)}
          title={`Publish ${draftItemIds.length} required draft${draftItemIds.length === 1 ? '' : 's'}?`}
          description={
            publishProgress > 0
              ? `Publishing ${publishProgress} of ${draftItemIds.length}…`
              : 'Every required item still in draft goes live for learners immediately. Each can be unpublished again from the studio.'
          }
          confirmLabel="Publish all"
          onConfirm={async () => {
            const publishOrder = orderDraftsByPrerequisites(draftItemIds, courses);
            if (!publishOrder) {
              throw new Error(
                'Draft prerequisites contain a cycle. Fix the links before publishing.',
              );
            }
            const prereqsOf = new Map(
              courses
                .flatMap((c) => c.topics.flatMap((topic) => topic.items))
                .map((item) => [item.id, item.prereqs ?? []]),
            );
            const failed: string[] = [];
            const blocked: string[] = [];
            const stillDraft = new Set<string>();
            setPublishProgress(0);
            try {
              for (const [index, id] of publishOrder.entries()) {
                setPublishProgress(index + 1);
                // Publishing a dependent of a draft that just failed would put
                // it live with its prerequisite still hidden.
                if ((prereqsOf.get(id) ?? []).some((prereq) => stillDraft.has(prereq))) {
                  blocked.push(id);
                  stillDraft.add(id);
                  continue;
                }
                const res = await publishItem(id);
                if (!res.ok) {
                  failed.push(id);
                  stillDraft.add(id);
                }
              }
            } finally {
              setPublishProgress(0);
              refreshAdminCatalog(runtime);
            }
            // Thrown, not toasted: the dialog stays open holding the ids that
            // failed instead of closing as if the whole batch went live.
            if (failed.length) {
              throw new Error(
                `Published ${draftItemIds.length - stillDraft.size} of ${draftItemIds.length}. Still in draft: ${failed.join(', ')}` +
                  (blocked.length
                    ? `. Held back behind a failed prerequisite: ${blocked.join(', ')}`
                    : ''),
              );
            }
            toast(`Published ${countLabel(draftItemIds.length, 'draft')}`, 'good');
          }}
        />
      ) : null}
    </div>
  );
}
