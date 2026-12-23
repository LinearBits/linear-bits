import { XIcon } from 'lucide-react';
import {
  FEEDBACK_APPS,
  FEEDBACK_KINDS,
  FEEDBACK_PRIORITIES,
  FEEDBACK_STATUSES,
  feedbackKindLabel,
  feedbackPriorityLabel,
  feedbackStatusLabel,
  type FeedbackApp,
  type FeedbackKind,
  type FeedbackPriority,
  type FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { SUGGESTED_PRIORITIES, type SuggestedPriority } from '@admin/modules/ml/FeedbackMlSignals';
import { feedbackAppLabel, type QueueFilter } from './feedbackPresentation';

export function FeedbackFiltersPanel({
  statusFilter,
  kindFilter,
  appFilter,
  priorityFilter,
  suggestedPriorityFilter,
  hasSuggestions,
  queueFilter,
  tagFilter,
  tagCatalog,
  sinceFilter,
  untilFilter,
  targetFilter,
  openOnly,
  awaitingOnly,
  mineOnly,
  myId,
  onStatusChange,
  onKindChange,
  onAppChange,
  onPriorityChange,
  onSuggestedPriorityChange,
  onQueueChange,
  onTagChange,
  onSinceChange,
  onUntilChange,
  onClearTarget,
  onOpenOnlyChange,
  onAwaitingOnlyChange,
  onMineOnlyChange,
  onClear,
  onDone,
}: {
  statusFilter: FeedbackStatus | '';
  kindFilter: FeedbackKind | '';
  appFilter: FeedbackApp | '';
  priorityFilter: FeedbackPriority | '';
  suggestedPriorityFilter: SuggestedPriority | '';
  hasSuggestions: boolean;
  queueFilter: QueueFilter;
  tagFilter: string;
  tagCatalog: readonly { tag: string; count: number }[];
  sinceFilter: string;
  untilFilter: string;
  targetFilter: { key: string; label: string } | null;
  openOnly: boolean;
  awaitingOnly: boolean;
  mineOnly: boolean;
  myId: string;
  onStatusChange: (next: FeedbackStatus | '') => void;
  onKindChange: (next: FeedbackKind | '') => void;
  onAppChange: (next: FeedbackApp | '') => void;
  onPriorityChange: (next: FeedbackPriority | '') => void;
  onSuggestedPriorityChange: (next: SuggestedPriority | '') => void;
  onQueueChange: (next: QueueFilter) => void;
  onTagChange: (next: string) => void;
  onSinceChange: (next: string) => void;
  onUntilChange: (next: string) => void;
  onClearTarget: () => void;
  onOpenOnlyChange: (next: boolean) => void;
  onAwaitingOnlyChange: (next: boolean) => void;
  onMineOnlyChange: (next: boolean) => void;
  onClear: () => void;
  onDone: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
        <Field label="Status">
          <select
            data-popover-autofocus
            className={inputCls}
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value as FeedbackStatus | '')}
          >
            <option value="">any</option>
            {FEEDBACK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {feedbackStatusLabel(s)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kind">
          <select
            className={inputCls}
            value={kindFilter}
            onChange={(e) => onKindChange(e.target.value as FeedbackKind | '')}
          >
            <option value="">any</option>
            {FEEDBACK_KINDS.map((k) => (
              <option key={k} value={k}>
                {feedbackKindLabel(k)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="App">
          <select
            className={inputCls}
            value={appFilter}
            onChange={(e) => onAppChange(e.target.value as FeedbackApp | '')}
          >
            <option value="">any</option>
            {FEEDBACK_APPS.map((a) => (
              <option key={a} value={a}>
                {feedbackAppLabel(a)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select
            className={inputCls}
            value={priorityFilter}
            onChange={(e) => onPriorityChange(e.target.value as FeedbackPriority | '')}
          >
            <option value="">any</option>
            {FEEDBACK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {feedbackPriorityLabel(p)}
              </option>
            ))}
          </select>
        </Field>
        {hasSuggestions || suggestedPriorityFilter ? (
          <Field label="Suggested priority">
            <select
              className={inputCls}
              value={suggestedPriorityFilter}
              title="The triage model's suggestion; narrows the reports on this page"
              onChange={(e) => onSuggestedPriorityChange(e.target.value as SuggestedPriority | '')}
            >
              <option value="">any</option>
              {SUGGESTED_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p.toUpperCase()} (this page)
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Queue">
          <select
            className={inputCls}
            value={queueFilter}
            onChange={(e) => onQueueChange(e.target.value as QueueFilter)}
          >
            <option value="">both</option>
            <option value="customer">Customer feedback</option>
            <option value="internal">Team tasks</option>
          </select>
        </Field>
        <Field label="Tag">
          <select
            className={inputCls}
            value={tagFilter}
            onChange={(e) => onTagChange(e.target.value)}
          >
            <option value="">any</option>
            {tagFilter && !tagCatalog.some((row) => row.tag === tagFilter) ? (
              <option value={tagFilter}>#{tagFilter}</option>
            ) : null}
            {tagCatalog.map((row) => (
              <option key={row.tag} value={row.tag}>
                #{row.tag} ({row.count})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Filed from">
          <input
            type="date"
            className={inputCls}
            value={sinceFilter}
            max={untilFilter || undefined}
            onChange={(e) => onSinceChange(e.target.value)}
          />
        </Field>
        <Field label="Filed until">
          <input
            type="date"
            className={inputCls}
            value={untilFilter}
            min={sinceFilter || undefined}
            onChange={(e) => onUntilChange(e.target.value)}
          />
        </Field>
      </div>
      {targetFilter ? (
        <p className="flex items-center gap-1.5 text-xs text-ink2">
          About <span className="font-semibold text-ink">{targetFilter.label}</span>
          <button
            tabIndex={0}
            type="button"
            className="rounded-full p-0.5 text-ink3 hover:text-bad focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
            aria-label="Stop filtering by what the report is about"
            onClick={onClearTarget}
          >
            <XIcon className="h-3 w-3" aria-hidden="true" />
          </button>
        </p>
      ) : null}
      {/* One wrapping row, so a third toggle costs no extra height. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink2">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => onOpenOnlyChange(e.target.checked)}
          />
          Needs action only
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={awaitingOnly}
            onChange={(e) => onAwaitingOnlyChange(e.target.checked)}
          />
          Awaiting our reply
        </label>
        {myId ? (
          // Server-side: the list asks for `assignee=me`.
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => onMineOnlyChange(e.target.checked)}
            />
            Assigned to me
          </label>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-edge pt-2">
        <button tabIndex={0} type="button" className={btnCls} onClick={onClear}>
          Clear
        </button>
        {/* The selects above apply as they change; this promotes a typed
          search and closes the popover. */}
        <button tabIndex={0} type="button" className={primaryBtnCls} onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}
