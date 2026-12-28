import { BugIcon, DownloadIcon, Loader2Icon, RefreshCwIcon } from 'lucide-react';
import { InfoButton } from '@admin/shell/InfoPopover';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Dialog } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { countLabel } from '@/lib/utils/plural';
import { type ClientErrorStatusFilter, type ClientErrorWindow } from './clientErrorsApi';
import { STATUS_FILTERS, TRIAGE_ACTIONS, WINDOWS, type PendingTriage } from './clientErrorsHelpers';

export function ClientErrorsToolbar({
  workbench,
  query,
  onQueryChange,
  source,
  onSourceChange,
  window,
  onWindowChange,
  statusFilter,
  onStatusFilterChange,
  more,
  listed,
  remaining,
  exporting,
  loading,
  groupsCount,
  onExportCsv,
  onRefresh,
}: {
  workbench: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  source: 'all' | 'browser' | 'backend';
  onSourceChange: (value: 'all' | 'browser' | 'backend') => void;
  window: ClientErrorWindow;
  onWindowChange: (value: ClientErrorWindow) => void;
  statusFilter: ClientErrorStatusFilter;
  onStatusFilterChange: (value: ClientErrorStatusFilter) => void;
  more: boolean;
  listed: number;
  remaining: number;
  exporting: boolean;
  loading: boolean;
  groupsCount: number;
  onExportCsv: () => void;
  onRefresh: () => void;
}) {
  return (
    <>
      {workbench ? (
        <div className="mb-2 flex flex-wrap gap-2">
          <input
            className={cn(inputCls, 'min-w-48 flex-1')}
            aria-label="Search errors"
            placeholder="Search messages, releases, or locations…"
            maxLength={200}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          <select
            className={cn(inputCls, 'w-auto')}
            aria-label="Error source"
            value={source}
            onChange={(event) => onSourceChange(event.target.value as typeof source)}
          >
            <option value="all">All sources</option>
            <option value="browser">Browser</option>
            <option value="backend">Backend</option>
          </select>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        {WINDOWS.map((w) => (
          <button
            tabIndex={0}
            key={w}
            type="button"
            aria-pressed={w === window}
            className={cn(
              'min-h-8 rounded-[var(--radius)] border px-2 font-mono text-[11px] font-medium transition-colors',
              w === window
                ? 'border-border-brand bg-brand-200/30 text-accent'
                : 'border-border-control bg-control text-foreground-light hover:border-border-control-hover hover:text-ink',
            )}
            onClick={() => onWindowChange(w)}
          >
            {w}
          </button>
        ))}
        <select
          className={cn(inputCls, 'ml-1 w-auto min-w-0')}
          aria-label="Status"
          value={statusFilter}
          onChange={(event) => onStatusFilterChange(event.target.value as ClientErrorStatusFilter)}
        >
          {STATUS_FILTERS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {/* The list is capped at 30 fingerprints, so a bare count read as "this
            is all of them" on a bad day. */}
        <span className="ml-auto text-[11px] text-ink3">
          {more ? `top ${listed} of ${remaining}` : countLabel(remaining, 'group')}
        </span>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          disabled={exporting || loading || groupsCount === 0}
          onClick={onExportCsv}
          aria-label="Export client errors CSV"
          title="Download the loaded groups as CSV"
        >
          <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
        </button>
        <button
          tabIndex={0}
          type="button"
          className="inline-flex size-8 items-center justify-center rounded-[var(--radius)] border border-border-control bg-control text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={onRefresh}
          aria-label="Refresh client errors"
        >
          <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} />
        </button>
        <InfoButton
          label="About client errors"
          icon={BugIcon}
          align="end"
          info={{
            title: 'Client errors',
            summary:
              'Crash beacons from learners’ browsers, grouped by a fingerprint the server computes from the error’s name, message and location.',
            points: [
              'Pick a window (1h to 7d) and a triage status; Open is the default.',
              'Click a group to read its latest stack, URL and browser in the details sidebar.',
              'Resolve, Mute or Reopen a group with an optional note for the next operator (Site Config manage, audited).',
              'CSV exports the groups loaded here, after an audit row is written.',
            ],
            note: 'Reports are kept for 7 days, so 7d is the longest window. The list shows 30 groups at a time, newest report first; Load more pages through the rest.',
          }}
        />
      </div>
    </>
  );
}

export function ClientErrorTriageDialog({
  pendingTriage,
  triaging,
  triageNote,
  triageError,
  onNoteChange,
  onClose,
  onConfirm,
}: {
  pendingTriage: PendingTriage | null;
  triaging: boolean;
  triageNote: string;
  triageError: string;
  onNoteChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={pendingTriage !== null}
      onClose={triaging ? () => undefined : onClose}
      title={
        pendingTriage
          ? `${TRIAGE_ACTIONS.find((a) => a.status === pendingTriage.status)?.label ?? 'Triage'} ${pendingTriage.group.name || 'error'}?`
          : 'Triage'
      }
      description={
        pendingTriage
          ? `${pendingTriage.group.fingerprint} will be marked ${pendingTriage.status}.`
          : undefined
      }
      footer={
        <>
          <button
            tabIndex={triaging ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={triaging}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={triaging ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={triaging}
            onClick={onConfirm}
          >
            {triaging ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : null}
            {pendingTriage
              ? (TRIAGE_ACTIONS.find((a) => a.status === pendingTriage.status)?.label ?? 'Save')
              : 'Save'}
          </button>
        </>
      }
    >
      <Field label="Note (optional)" hint="Kept with the fingerprint for the next operator.">
        <textarea
          className={cn(inputCls, 'min-h-16 resize-y')}
          value={triageNote}
          maxLength={500}
          disabled={triaging}
          onChange={(event) => onNoteChange(event.target.value)}
          placeholder="Fixed in release abc123"
        />
      </Field>
      {triageError ? (
        <p role="alert" className="mt-2 text-xs text-bad">
          {triageError}
        </p>
      ) : null}
    </Dialog>
  );
}
