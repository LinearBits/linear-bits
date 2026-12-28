/**
 * One report: the conversation, the workflow controls, and the delete.
 *
 * The three tabs are rendered together and hidden with `hidden`, not swapped —
 * `SupportThread` holds the operator's unsent reply, and unmounting it to look
 * at the workflow tab threw the draft away.
 */
import { useEffect, useState } from 'react';
import { GitMergeIcon, StarIcon, Trash2Icon } from 'lucide-react';
import {
  FEEDBACK_KINDS,
  FEEDBACK_PRIORITIES,
  FEEDBACK_SEVERITIES,
  FEEDBACK_STATUSES,
  feedbackKindLabel,
  feedbackPriorityLabel,
  feedbackSeverityLabel,
  feedbackStatusLabel,
  type AdminFeedbackPatch,
  type AdminFeedbackRecord,
  type FeedbackAssignee,
  type FeedbackKind,
  type FeedbackPriority,
  type FeedbackSeverity,
  type FeedbackStatus,
  type FeedbackTagCount,
} from '@linearbits/shared/feedback/types';
import { stampedTime } from '@admin/lib/format';
import {
  btnCls,
  dangerCls,
  Field,
  inputCls,
  primaryBtnCls,
  UnsavedPill,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { FeedbackMlSignals, FeedbackPossibleDuplicate } from '@admin/modules/ml/FeedbackMlSignals';
import { TagEditor } from './FeedbackTags';
import { ReportActivity } from './ReportActivity';
import { DuplicatesList, MergeForm } from './ReportDuplicates';
import { SupportThread } from './SupportThread';
import { Chip } from './feedbackChip';
import {
  ASSIGNED_TONE,
  AWAITING_TONE,
  DUPLICATE_TONE,
  INTERNAL_TONE,
  KIND_TONE,
  MINE_TONE,
  NOTIFY_STATUSES,
  PRIORITY_TONE,
  STATUS_TONE,
  TARGET_TONE,
  assigneeLabel,
  awaitingOperator,
  payingReporterLabel,
  statusPatch,
  targetKey,
  targetLabel,
  type FeedbackDetailTab,
} from './feedbackPresentation';

/** So the `t` shortcut can land in the tag field. */
export const TAG_INPUT_ID = 'feedback-tag-input';

export function ReportPanel({
  record,
  activeTab,
  saving,
  canTriage,
  canDelete,
  myId,
  assignees,
  onPatch,
  onDelete,
  onReplied,
  onDraftDirty,
  tagCatalog = [],
  notifyOnStatus = true,
  onNotifyOnStatus,
  onMerge,
  onOpenReport,
  onFilterTag,
  onFilterTarget,
}: {
  record: AdminFeedbackRecord;
  activeTab: FeedbackDetailTab;
  saving: boolean;
  /** False for a view grant: the workflow controls are drawn disabled. */
  canTriage: boolean;
  canDelete: boolean;
  myId: string;
  assignees: readonly FeedbackAssignee[];
  onPatch: (patch: AdminFeedbackPatch) => void;
  // Promise-shaped so the confirm dialog can show its own busy state.
  onDelete: () => Promise<void>;
  onReplied?: () => void;
  /**
   * Whether an unsent reply or an unsaved resolution is on screen. The host
   * decides the report switch that would unmount either, so it asks first.
   */
  onDraftDirty?: (dirty: boolean) => void;
  tagCatalog?: readonly FeedbackTagCount[];
  /** Whether a status change emails the reporter. Owned by the host so `e` honours it. */
  notifyOnStatus?: boolean;
  onNotifyOnStatus?: (notify: boolean) => void;
  /** Resolves to an inline error, or '' once merged. */
  onMerge?: (into: string, notifyReporter: boolean) => Promise<string>;
  onOpenReport?: (id: string) => void;
  onFilterTag?: (tag: string) => void;
  onFilterTarget?: (key: string, label: string) => void;
}) {
  const [note, setNote] = useState(record.adminNote ?? '');
  const [resolution, setResolution] = useState(record.resolution ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const locked = saving || !canTriage;
  // The resolution is customer-visible, so it waits for an explicit Save; the
  // dirty draft joins the console's unsaved registry like a reply does.
  const resolutionDirty = resolution !== (record.resolution ?? '');
  useUnsavedChangesWarning(resolutionDirty);
  const [replyDirty, setReplyDirty] = useState(false);
  const draftDirty = replyDirty || resolutionDirty;
  useEffect(() => {
    onDraftDirty?.(draftDirty);
  }, [draftDirty, onDraftDirty]);
  useEffect(() => () => onDraftDirty?.(false), [onDraftDirty]);

  // Each draft follows only its own column. One shared effect reset both on any
  // change, so the internal note's save-on-blur response — which arrives while
  // the operator is typing the resolution — wiped the resolution draft.
  useEffect(() => {
    setNote(record.adminNote ?? '');
  }, [record.id, record.adminNote]);
  useEffect(() => {
    setResolution(record.resolution ?? '');
  }, [record.id, record.resolution]);
  useEffect(() => {
    setConfirmDelete(false);
  }, [record.id]);

  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip tone={KIND_TONE[record.kind] ?? '#94a3b8'}>{feedbackKindLabel(record.kind)}</Chip>
        {record.isInternal ? <Chip tone={INTERNAL_TONE}>Team task</Chip> : null}
        {record.severity ? (
          <Chip tone="#f87171">{feedbackSeverityLabel(record.severity)}</Chip>
        ) : null}
        <Chip tone={STATUS_TONE[record.status] ?? '#94a3b8'}>
          {feedbackStatusLabel(record.status)}
        </Chip>
        <Chip tone={PRIORITY_TONE[record.priority] ?? ASSIGNED_TONE}>
          {feedbackPriorityLabel(record.priority)}
        </Chip>
        {awaitingOperator(record) ? <Chip tone={AWAITING_TONE}>Awaiting us</Chip> : null}
        {record.assigneeProfileId ? (
          <Chip tone={record.assigneeProfileId === myId ? MINE_TONE : ASSIGNED_TONE}>
            {record.assigneeProfileId === myId
              ? 'Mine'
              : assigneeLabel(assignees, record.assigneeProfileId)}
          </Chip>
        ) : null}
        {payingReporterLabel(record) ? (
          <Chip tone="#fbbf24">{payingReporterLabel(record)}</Chip>
        ) : null}
        {record.targetType ? (
          <Chip
            tone={TARGET_TONE}
            title={`Show feedback about ${targetLabel(record)}`}
            {...(onFilterTarget
              ? { onClick: () => onFilterTarget(targetKey(record), targetLabel(record)) }
              : {})}
          >
            {record.targetType} · {targetLabel(record)}
          </Chip>
        ) : null}
        {record.duplicateOf ? (
          <Chip
            tone={DUPLICATE_TONE}
            title="Open the report this was merged into"
            {...(onOpenReport ? { onClick: () => onOpenReport(record.duplicateOf!) } : {})}
          >
            Merged into {record.duplicateOfReference || 'parent'}
          </Chip>
        ) : null}
        {(record.duplicateCount ?? 0) > 0 ? (
          <Chip tone={DUPLICATE_TONE}>
            {record.duplicateCount} {record.duplicateCount === 1 ? 'duplicate' : 'duplicates'}
          </Chip>
        ) : null}
        <span className="ml-auto break-all font-mono text-[11px] font-semibold text-ink3">
          {record.reference}
        </span>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-ink">{record.subject || 'Untitled report'}</h2>
        <p className="text-[11px] text-ink3">
          {record.profileEmail || record.contactEmail || 'anonymous visitor'}
          {record.allowContact ? ' · replies welcome' : ''} · {stampedTime(record.createdAt)}
          {record.resolvedAt ? ` · resolved ${stampedTime(record.resolvedAt)}` : ''}
        </p>
      </div>

      <TagEditor
        tags={record.tags ?? []}
        catalog={tagCatalog}
        disabled={locked}
        inputId={TAG_INPUT_ID}
        onChange={(tags) => onPatch({ tags })}
        {...(onFilterTag ? { onFilter: onFilterTag } : {})}
      />

      <div
        id="feedback-detail-panel-conversation"
        role="tabpanel"
        aria-labelledby="feedback-detail-tab-conversation"
        hidden={activeTab !== 'conversation'}
        className="space-y-3"
      >
        <p className="whitespace-pre-wrap rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2 text-sm leading-relaxed text-ink2">
          {record.message?.trim() ? record.message : 'No details written — page context only.'}
        </p>
        {record.message?.trim() ? <FeedbackMlSignals record={record} /> : null}
        <FeedbackPossibleDuplicate
          record={record}
          canMerge={!locked}
          onMerge={onMerge}
          onOpen={onOpenReport}
        />
        {record.csat ? (
          <div
            className="flex flex-wrap items-start gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2 text-xs"
            aria-label="Reporter satisfaction"
          >
            <span
              className={cn(
                'inline-flex items-center gap-1 font-semibold',
                record.csat >= 4 ? 'text-good' : record.csat <= 2 ? 'text-bad' : 'text-warn',
              )}
            >
              <StarIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Rated {record.csat}/5
            </span>
            {record.csatComment ? (
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-ink2">
                “{record.csatComment}”
              </span>
            ) : null}
            {record.csatAt ? (
              <span className="text-[10px] text-ink3">{stampedTime(record.csatAt)}</span>
            ) : null}
          </div>
        ) : null}
        <SupportThread
          record={record}
          {...(onReplied ? { onReplied } : {})}
          onDraftDirty={setReplyDirty}
        />
      </div>

      <div
        id="feedback-detail-panel-workflow"
        role="tabpanel"
        aria-labelledby="feedback-detail-tab-workflow"
        hidden={activeTab !== 'workflow'}
        className="space-y-3"
      >
        {!canTriage ? (
          <p
            className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-warn"
            role="note"
          >
            Read-only: triage requires Feedback manage.
          </p>
        ) : null}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
          <Field label="Status">
            <select
              className={inputCls}
              value={record.status}
              disabled={locked}
              onChange={(e) =>
                onPatch(statusPatch(e.target.value as FeedbackStatus, notifyOnStatus, record))
              }
            >
              {FEEDBACK_STATUSES.map((s) => (
                // Only Merge can mark a duplicate: it needs the parent report.
                <option key={s} value={s} disabled={s === 'duplicate'}>
                  {feedbackStatusLabel(s)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Priority">
            <select
              className={inputCls}
              value={record.priority}
              disabled={locked}
              onChange={(e) => onPatch({ priority: e.target.value as FeedbackPriority })}
            >
              {FEEDBACK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {feedbackPriorityLabel(p)}
                </option>
              ))}
            </select>
          </Field>
          {/* Re-classification. A reporter picks the closest chip to what they
            felt, which is often not the one triage would pick — and until this
            existed the only way to correct it was a note saying so. */}
          <Field label="Kind">
            <select
              className={inputCls}
              value={record.kind}
              disabled={locked}
              onChange={(e) => onPatch({ kind: e.target.value as FeedbackKind })}
            >
              {FEEDBACK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {feedbackKindLabel(k)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Severity">
            <select
              className={inputCls}
              value={record.severity ?? ''}
              // Severity only means something for a defect, and the server clears
              // it on a re-classification away from `bug`. Disabling it here keeps
              // the control from offering a value that would be dropped.
              disabled={locked || record.kind !== 'bug'}
              onChange={(e) => onPatch({ severity: e.target.value as FeedbackSeverity | '' })}
            >
              <option value="">none</option>
              {FEEDBACK_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {feedbackSeverityLabel(s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {record.isInternal ? null : (
          <label
            className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink2"
            title={`Mails the reporter when the status moves to ${[...NOTIFY_STATUSES]
              .map(feedbackStatusLabel)
              .join(', ')}`}
          >
            <input
              type="checkbox"
              checked={notifyOnStatus}
              disabled={locked}
              onChange={(e) => onNotifyOnStatus?.(e.target.checked)}
            />
            Email reporter on status change
            <span className="text-ink3">(planned, in progress, closed)</span>
          </label>
        )}

        <div className="flex flex-wrap items-end gap-2">
          <Field label="Assignee" className="min-w-0 flex-[1_1_14rem]">
            <select
              className={inputCls}
              value={record.assigneeProfileId ?? ''}
              disabled={locked}
              onChange={(e) => onPatch({ assigneeProfileId: e.target.value })}
            >
              <option value="">Unassigned</option>
              {/* A holder who is not on the roster — role revoked, account since
                deactivated — would otherwise silently reset the select to
                "Unassigned" and reassign the ticket on the next change. */}
              {record.assigneeProfileId &&
              !assignees.some((row) => row.id === record.assigneeProfileId) ? (
                <option value={record.assigneeProfileId}>
                  {assigneeLabel(assignees, record.assigneeProfileId)} (former operator)
                </option>
              ) : null}
              {assignees.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name?.trim() || row.email || row.id}
                  {row.id === myId ? ' (you)' : ''}
                </option>
              ))}
            </select>
          </Field>
          {myId && record.assigneeProfileId !== myId ? (
            <button
              tabIndex={locked ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={locked}
              onClick={() => onPatch({ assigneeProfileId: myId })}
            >
              Take it
            </button>
          ) : null}
          <button
            tabIndex={locked ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={locked}
            title={
              record.isInternal
                ? 'Treat this as something a customer told us'
                : 'Treat this as work the team filed for itself'
            }
            onClick={() => onPatch({ isInternal: !record.isInternal })}
          >
            {record.isInternal ? 'Move to customer queue' : 'Move to team queue'}
          </button>
        </div>

        <Field label="Internal note" hint="Saved when you leave the field.">
          <textarea
            className={cn(inputCls, 'min-h-16 resize-y')}
            value={note}
            disabled={locked}
            placeholder="Context for whoever picks this up"
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => {
              if (note !== (record.adminNote ?? '')) onPatch({ adminNote: note });
            }}
          />
        </Field>

        <Field label="Resolution — visible to the reporter">
          <textarea
            className={cn(inputCls, 'min-h-16 resize-y')}
            value={resolution}
            disabled={locked}
            placeholder="What changed, in the reporter's language"
            onChange={(e) => setResolution(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={locked || !resolutionDirty ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={locked || !resolutionDirty}
            onClick={() => onPatch({ resolution })}
          >
            Save resolution
          </button>
          <button
            tabIndex={locked || !resolutionDirty ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={locked || !resolutionDirty}
            onClick={() => setResolution(record.resolution ?? '')}
          >
            Cancel
          </button>
          {resolutionDirty ? <UnsavedPill /> : null}
        </div>

        <section className="space-y-2 border-t border-edge pt-3" aria-label="Duplicates">
          {record.duplicateOf ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-ink2">
              <GitMergeIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
              Merged into
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => onOpenReport?.(record.duplicateOf!)}
              >
                {record.duplicateOfReference || 'the original report'}
              </button>
            </p>
          ) : onMerge ? (
            <MergeForm record={record} disabled={locked} onMerge={onMerge} />
          ) : null}
          {onOpenReport ? <DuplicatesList record={record} onOpen={onOpenReport} /> : null}
        </section>

        {canDelete ? (
          <>
            <button
              tabIndex={locked ? -1 : 0}
              type="button"
              className={dangerCls}
              disabled={locked}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2Icon className="h-3.5 w-3.5" />
              Delete report
            </button>
            {/* The same dialog the bulk delete uses — one destructive-action
              vocabulary across the module, with focus and busy state handled. */}
            <ConfirmDialog
              open={confirmDelete}
              onClose={() => setConfirmDelete(false)}
              title={`Delete ${record.reference}?`}
              description="Deleted reports and their conversations are gone permanently."
              confirmLabel="Delete permanently"
              destructive
              confirmText={record.reference}
              onConfirm={onDelete}
            />
          </>
        ) : null}
      </div>

      <div
        id="feedback-detail-panel-activity"
        role="tabpanel"
        aria-labelledby="feedback-detail-tab-activity"
        hidden={activeTab !== 'activity'}
      >
        <ReportActivity record={record} active={activeTab === 'activity'} />
      </div>
    </div>
  );
}
