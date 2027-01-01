/**
 * The triage queue: 50 rows, their chips, the bulk bar, and the pager.
 *
 * Memoized, and that is the point of it being its own component: the workbench
 * above owns the search box, and rebuilding a fifty-row table on every keystroke
 * (for a query that is only applied on submit) was visible as lag while typing.
 * Every prop it takes is therefore a value or a stable callback.
 */
import { memo, useState } from 'react';
import { Trash2Icon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import {
  FEEDBACK_PRIORITIES,
  FEEDBACK_STATUSES,
  feedbackKindLabel,
  feedbackPriorityLabel,
  feedbackStatusLabel,
  type AdminFeedbackRecord,
  type FeedbackAssignee,
  type FeedbackPriority,
  type FeedbackStatus,
  type FeedbackTagCount,
} from '@linearbits/shared/feedback/types';
import {
  FEEDBACK_OVERDUE_HOURS,
  isFeedbackOverdue,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  Pager,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { FeedbackTriageChip } from '@admin/modules/ml/FeedbackMlSignals';
import { type FeedbackSignals } from '@admin/modules/ml/mlLabApi';
import { TagInput } from './FeedbackTags';
import { Chip } from './feedbackChip';
import {
  ASSIGNED_TONE,
  AWAITING_TONE,
  CAPTURE_TONE,
  DUPLICATE_TONE,
  INTERNAL_TONE,
  KIND_TONE,
  MINE_TONE,
  OVERDUE_TONE,
  PAGE_SIZE,
  PRIORITY_TONE,
  STATUS_TONE,
  TAG_TONE,
  TARGET_TONE,
  NOTIFY_STATUSES,
  UNASSIGN_VALUE,
  assigneeLabel,
  awaitingOperator,
  payingReporterLabel,
  targetKey,
  targetLabel,
} from './feedbackPresentation';
import type { FeedbackInboxView } from './useFeedbackModel';
import { InboxViewSwitch, type FeedbackInboxViewCounts } from './InboxViewSwitch';

export type { FeedbackInboxViewCounts } from './InboxViewSwitch';

const NO_TRIAGE: ReadonlyMap<string, FeedbackSignals> = new Map<string, FeedbackSignals>([]);

function InboxPanelView({
  rows,
  hiddenBySuggestion = 0,
  triage = NO_TRIAGE,
  total,
  page,
  loading,
  error,
  onRetry,
  selectedId,
  myId,
  assignees,
  mineOnly,
  saving,
  canTriage,
  canDelete,
  selection,
  filterSummary,
  onSelect,
  onClearFilters,
  onShowAll,
  onPage,
  onToggleRow,
  onToggleAll,
  onBulkStatus,
  onBulkPriority,
  onBulkAssign,
  onBulkDelete,
  tagCatalog,
  tagFilter,
  targetFilterKey,
  onBulkTag,
  onFilterTag,
  onFilterTarget,
  view,
  viewCounts = null,
  onView,
}: {
  rows: AdminFeedbackRecord[];
  /** Loaded rows the suggested-priority filter is hiding on this page. */
  hiddenBySuggestion?: number;
  /** The triage model's read of each row, by id; empty when it is unavailable. */
  triage?: ReadonlyMap<string, FeedbackSignals>;
  total: number;
  page: number;
  loading: boolean;
  error: string;
  onRetry: () => void;
  selectedId: string | null;
  myId: string;
  assignees: readonly FeedbackAssignee[];
  mineOnly: boolean;
  saving: boolean;
  /** False for a view grant: the bulk bar and its checkboxes are not drawn. */
  canTriage: boolean;
  canDelete: boolean;
  selection: ReadonlySet<string>;
  /** Human-readable list of the narrowing filters, empty when none are set. */
  filterSummary: string;
  onSelect: (id: string) => void;
  onClearFilters: () => void;
  onShowAll: () => void;
  onPage: (page: number) => void;
  onToggleRow: (id: string) => void;
  onToggleAll: (ids: string[], select: boolean) => void;
  /** `notify` asks the server to email each customer reporter about the move. */
  onBulkStatus: (status: FeedbackStatus, notify: boolean) => void;
  onBulkPriority: (priority: FeedbackPriority) => void;
  /** Empty string clears the assignment, matching the patch contract. */
  onBulkAssign: (profileId: string) => void;
  onBulkDelete: () => Promise<void>;
  tagCatalog: readonly FeedbackTagCount[];
  tagFilter: string;
  targetFilterKey: string;
  onBulkTag: (tag: string) => void;
  onFilterTag: (tag: string) => void;
  onFilterTarget: (key: string, label: string) => void;
  /**
   * Open hides the terminal statuses, Closed shows only them. Null while an
   * explicit status filter overrides the view; undefined draws no switch.
   */
  view?: FeedbackInboxView | null;
  /** Whole-inbox counts from the stats endpoint; null while they load. */
  viewCounts?: FeedbackInboxViewCounts | null;
  onView?: (view: FeedbackInboxView) => void;
}) {
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkNotify, setBulkNotify] = useState(true);
  const [pendingBulkStatus, setPendingBulkStatus] = useState<FeedbackStatus | null>(null);
  const pageIds = rows.map((row) => row.id);
  // Internal tasks have no reporter to mail; only customer reports count.
  const reportersToEmail = rows.filter((row) => selection.has(row.id) && !row.isInternal).length;
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selection.has(id));
  const someSelected = !allSelected && pageIds.some((id) => selection.has(id));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {!canTriage ? (
        <p
          className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[12px] text-warn"
          role="note"
        >
          Read-only: triage requires Feedback manage.
        </p>
      ) : null}
      {onView && view !== undefined ? (
        <InboxViewSwitch view={view} viewCounts={viewCounts} onView={onView} />
      ) : null}
      <div className="flex items-center gap-2">
        {canTriage && rows.length > 0 ? (
          <label className="flex items-center gap-1.5 text-[12px] text-ink3">
            <input
              className="size-3.5 accent-[var(--accent)]"
              type="checkbox"
              checked={allSelected}
              ref={(control) => {
                if (control) control.indeterminate = someSelected;
              }}
              aria-label="Select every report on this page"
              onChange={(e) => onToggleAll(pageIds, e.target.checked)}
            />
            All
          </label>
        ) : null}
        <p aria-live="polite" className="text-[12px] font-medium tabular-nums text-ink3">
          {hiddenBySuggestion > 0
            ? // The suggested-priority filter narrows the loaded page only;
              // a range would claim these are the first rows of the queue.
              `${rows.length} of ${rows.length + hiddenBySuggestion} on this page match the suggested priority`
            : rows.length
              ? // Counted from the rows actually rendered: a delete shrinks the
                // page in place, and assuming a full one made the range lie.
                `${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + rows.length} of ${total}`
              : // An empty page is not an empty inbox: saying "0 reports" beside
                // an enabled pager over a non-zero total contradicts itself.
                total
                ? `0 of ${total} on this page`
                : '0 reports'}
        </p>
      </div>
      {/* Costs no vertical space until something is selected. */}
      {canTriage && selection.size > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1.5">
          <span className="text-[12px] font-semibold text-ink2">{selection.size} selected</span>
          {/* Every one of these goes through the same bulkPatch, which is the
              reason they can be added at all: triage is a sweep, and a queue
              you can only re-prioritise one row at a time is a queue nobody
              re-prioritises. Each select snaps back to its prompt because it is
              an action, not a value — the selection has many rows and therefore
              no single current answer to show. */}
          <select
            className={cn(inputCls, 'min-w-0 flex-1 basis-32 px-2 py-1 text-xs')}
            value=""
            disabled={saving}
            aria-label="Set status for the selected reports"
            onChange={(e) => {
              const next = e.target.value as FeedbackStatus | '';
              if (!next) return;
              // A change that mails every reporter in the selection is asked
              // for first, like a bulk delete: one stray pick was a mass email.
              if (bulkNotify && reportersToEmail > 0 && NOTIFY_STATUSES.has(next)) {
                setPendingBulkStatus(next);
              } else {
                onBulkStatus(next, bulkNotify);
              }
            }}
          >
            <option value="">Set status…</option>
            {/* Only Merge can mark a duplicate: it needs the parent report. */}
            {FEEDBACK_STATUSES.filter((s) => s !== 'duplicate').map((s) => (
              <option key={s} value={s}>
                {feedbackStatusLabel(s)}
              </option>
            ))}
          </select>
          <select
            className={cn(inputCls, 'min-w-0 flex-1 basis-32 px-2 py-1 text-xs')}
            value=""
            disabled={saving}
            aria-label="Set priority for the selected reports"
            onChange={(e) => {
              const next = e.target.value as FeedbackPriority | '';
              if (next) onBulkPriority(next);
            }}
          >
            <option value="">Set priority…</option>
            {FEEDBACK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {feedbackPriorityLabel(p)}
              </option>
            ))}
          </select>
          <select
            className={cn(inputCls, 'min-w-0 flex-1 basis-32 px-2 py-1 text-xs')}
            value=""
            disabled={saving}
            aria-label="Assign the selected reports"
            onChange={(e) => {
              const next = e.target.value;
              // '' is the prompt, not "unassign" — clearing is its own row so a
              // mis-click on the label cannot silently drop five assignments.
              if (next) onBulkAssign(next === UNASSIGN_VALUE ? '' : next);
            }}
          >
            <option value="">Assign…</option>
            {myId ? <option value={myId}>To me</option> : null}
            {assignees
              .filter((row) => row.id !== myId)
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name?.trim() || row.email || row.id}
                </option>
              ))}
            <option value={UNASSIGN_VALUE}>Unassign</option>
          </select>
          <TagInput
            catalog={tagCatalog}
            disabled={saving}
            label="Tag the selected reports"
            placeholder="Add tag…"
            className="min-w-0 flex-1 basis-40"
            onAdd={onBulkTag}
          />
          <label
            className="flex items-center gap-1 text-[12px] text-ink2"
            title="Status changes to planned, in progress or closed email each customer reporter"
          >
            <input
              type="checkbox"
              checked={bulkNotify}
              onChange={(e) => setBulkNotify(e.target.checked)}
            />
            Email reporters
          </label>
          {canDelete ? (
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={dangerCls}
              disabled={saving}
              onClick={() => setConfirmBulkDelete(true)}
            >
              <Trash2Icon className="h-3.5 w-3.5" /> Delete
            </button>
          ) : null}
        </div>
      ) : null}
      {loading ? (
        <LoadingLine>Loading reports…</LoadingLine>
      ) : error ? (
        <ErrorRetry layout="banner" message={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <div className={consoleChrome.empty}>
          {mineOnly ? (
            <>
              Nothing in this queue is assigned to you.
              <button tabIndex={0} type="button" className={btnCls} onClick={onShowAll}>
                Show all
              </button>
            </>
          ) : filterSummary ? (
            <>
              <p>No reports match {filterSummary}.</p>
              <button tabIndex={0} type="button" className={btnCls} onClick={onClearFilters}>
                Clear filters
              </button>
            </>
          ) : (
            'Nothing in the inbox.'
          )}
        </div>
      ) : (
        <div
          className="@container/reports min-h-32 min-w-0 flex-1 overflow-auto overscroll-x-contain rounded-md border border-edge focus-visible:outline-accent"
          role="region"
          aria-label="Feedback inbox table"
          tabIndex={0}
        >
          <table
            className="w-full border-collapse text-start text-xs @max-[48rem]/reports:block"
            aria-label="Feedback inbox"
          >
            <thead className="top-0 z-10 bg-[var(--studio-rail,var(--surface-2))] text-[12px] text-ink2 @min-[48rem]/reports:sticky @max-[48rem]/reports:sr-only">
              <tr>
                {canTriage ? (
                  <th scope="col" className="w-8 px-2 py-1.5">
                    <span className="sr-only">Select</span>
                  </th>
                ) : null}
                <th scope="col" className="px-2 py-1.5 font-medium">
                  Report
                </th>
                <th scope="col" className="px-2 py-1.5 font-medium">
                  Kind
                </th>
                <th scope="col" className="px-2 py-1.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-2 py-1.5 font-medium">
                  Priority
                </th>
                <th scope="col" className="px-2 py-1.5 font-medium">
                  Owner
                </th>
                <th scope="col" className="px-2 py-1.5 text-end font-medium">
                  Updated
                </th>
              </tr>
            </thead>
            <tbody className="@max-[48rem]/reports:block">
              {rows.map((row) => {
                const selected = selectedId === row.id;
                const reporter = row.profileEmail || row.contactEmail || 'anonymous';
                return (
                  <tr
                    key={row.id}
                    aria-selected={selected}
                    // The whole row opens the report in the workspace beside the
                    // list; its own controls (the title button, chips, the
                    // checkbox) keep their clicks. Keyboard users reach it
                    // through the title button.
                    onClick={(event) => {
                      if (
                        (event.target as HTMLElement).closest(
                          'a,button,input,select,textarea,label',
                        )
                      ) {
                        return;
                      }
                      onSelect(row.id);
                    }}
                    className={cn(
                      'cursor-pointer border-t border-edge transition-colors @max-[48rem]/reports:flex @max-[48rem]/reports:flex-wrap @max-[48rem]/reports:items-start @max-[48rem]/reports:gap-x-1.5 @max-[48rem]/reports:gap-y-1 @max-[48rem]/reports:px-2.5 @max-[48rem]/reports:py-2.5 @max-[48rem]/reports:first:border-t-0 @max-[48rem]/reports:[&>td]:min-w-0 @max-[48rem]/reports:[&>td]:max-w-full @max-[48rem]/reports:[&>td]:p-0',
                      selected
                        ? 'bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)] shadow-[inset_2px_0_var(--studio-active,var(--accent))]'
                        : selection.has(row.id)
                          ? 'bg-[color:color-mix(in_srgb,var(--accent)_4%,transparent)]'
                          : 'hover:bg-[color:color-mix(in_srgb,var(--surface-2)_45%,transparent)]',
                    )}
                  >
                    {canTriage ? (
                      <td className="px-2 py-1.5 align-top">
                        <input
                          className="size-3.5 accent-[var(--accent)]"
                          type="checkbox"
                          checked={selection.has(row.id)}
                          aria-label={`Select ${row.reference}`}
                          onChange={() => onToggleRow(row.id)}
                        />
                      </td>
                    ) : null}
                    <td className="max-w-[19rem] px-2 py-1.5 align-top @max-[48rem]/reports:flex-[1_0_calc(100%-1.75rem)]">
                      <button
                        tabIndex={0}
                        type="button"
                        className="block w-full min-w-0 rounded-md text-start outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
                        aria-label={`Open ${row.reference}: ${row.subject || row.message}`}
                        onClick={() => onSelect(row.id)}
                      >
                        <span className="line-clamp-2 font-medium text-ink [overflow-wrap:anywhere] hover:text-accent">
                          {row.subject || row.message}
                        </span>
                        <span className="block font-mono text-[12px] text-ink3 [overflow-wrap:anywhere]">
                          {row.reference}
                        </span>
                        <span className="line-clamp-2 text-[12px] text-ink3 [overflow-wrap:anywhere]">
                          {row.app}
                          {row.route ? ` · ${row.route}` : ''} · {reporter}
                        </span>
                      </button>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {isFeedbackOverdue(row) ? (
                          <Chip
                            tone={OVERDUE_TONE}
                            title={`Waiting on us for over ${FEEDBACK_OVERDUE_HOURS} h`}
                          >
                            Overdue
                          </Chip>
                        ) : null}
                        {awaitingOperator(row) ? (
                          <Chip tone={AWAITING_TONE}>Awaiting us</Chip>
                        ) : null}
                        {row.isInternal ? <Chip tone={INTERNAL_TONE}>Task</Chip> : null}
                        {row.hasScreenshot ? <Chip tone={CAPTURE_TONE}>Capture</Chip> : null}
                        {payingReporterLabel(row) ? (
                          <Chip tone="#fbbf24">{payingReporterLabel(row)}</Chip>
                        ) : null}
                        {row.targetType ? (
                          <Chip
                            tone={TARGET_TONE}
                            active={targetFilterKey === targetKey(row)}
                            title={`Show feedback about ${targetLabel(row)}`}
                            onClick={() => onFilterTarget(targetKey(row), targetLabel(row))}
                          >
                            {targetLabel(row)}
                          </Chip>
                        ) : null}
                        {row.duplicateOfReference ? (
                          <Chip tone={DUPLICATE_TONE}>Dup of {row.duplicateOfReference}</Chip>
                        ) : null}
                        {(row.duplicateCount ?? 0) > 0 ? (
                          <Chip tone={DUPLICATE_TONE}>+{row.duplicateCount} dup</Chip>
                        ) : null}
                        {(row.tags ?? []).map((tag) => (
                          <Chip
                            key={tag}
                            tone={TAG_TONE}
                            active={tagFilter === tag}
                            title={`Show reports tagged #${tag}`}
                            onClick={() => onFilterTag(tag)}
                          >
                            #{tag}
                          </Chip>
                        ))}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 align-top">
                      <Chip tone={KIND_TONE[row.kind] ?? ASSIGNED_TONE}>
                        {feedbackKindLabel(row.kind)}
                      </Chip>
                    </td>
                    <td className="px-2 py-1.5 align-top">
                      <Chip tone={STATUS_TONE[row.status] ?? ASSIGNED_TONE}>
                        {feedbackStatusLabel(row.status)}
                      </Chip>
                    </td>
                    <td className="px-2 py-1.5 align-top">
                      <span className="flex flex-col items-start gap-1 @max-[48rem]/reports:flex-row @max-[48rem]/reports:flex-wrap">
                        <Chip tone={PRIORITY_TONE[row.priority] ?? ASSIGNED_TONE}>
                          {feedbackPriorityLabel(row.priority)}
                        </Chip>
                        <FeedbackTriageChip signals={triage.get(row.id)} />
                      </span>
                    </td>
                    <td className="px-2 py-1.5 align-top">
                      {row.assigneeProfileId ? (
                        <Chip tone={row.assigneeProfileId === myId ? MINE_TONE : ASSIGNED_TONE}>
                          {row.assigneeProfileId === myId
                            ? 'Mine'
                            : assigneeLabel(assignees, row.assigneeProfileId)}
                        </Chip>
                      ) : (
                        <span className="text-[12px] text-ink3">Unassigned</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-end align-top text-[12px] text-ink3 @min-[48rem]/reports:whitespace-nowrap @max-[48rem]/reports:ms-auto">
                      {stampedTime(row.updatedAt || row.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={onPage} />
      <ConfirmDialog
        open={pendingBulkStatus !== null}
        onClose={() => setPendingBulkStatus(null)}
        title={`Mark ${countLabel(selection.size, 'report')} ${
          pendingBulkStatus ? feedbackStatusLabel(pendingBulkStatus).toLowerCase() : ''
        } and email the reporters?`}
        description={`${countLabel(reportersToEmail, 'customer reporter')} will get an email about the change. Untick Email reporters to change the status without one.`}
        confirmLabel="Change status and email"
        onConfirm={() => {
          if (pendingBulkStatus) onBulkStatus(pendingBulkStatus, true);
        }}
      />
      <ConfirmDialog
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        title={`Delete ${countLabel(selection.size, 'report')}?`}
        description="Deleted reports and their conversations are gone permanently."
        confirmLabel="Delete permanently"
        destructive
        confirmText={`delete ${selection.size}`}
        onConfirm={onBulkDelete}
      />
    </div>
  );
}

export const InboxPanel = memo(InboxPanelView);
