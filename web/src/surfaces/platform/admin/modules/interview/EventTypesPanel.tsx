import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloadIcon, PlusIcon, SearchIcon } from 'lucide-react';
import { isValidIanaTimezone } from '@/surfaces/career/calendly/calendlyUi';
import { cn } from '@linearbits/shared/ui/cn';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  createAdminEventType,
  listAdminEventTypes,
  updateAdminEventType,
  type AdminEventType,
  type AdminEventTypeInput,
} from './schedulingApi';
import {
  filterFormStyle,
  splitGridStyle,
  statusTone,
  type DirtyPanelProps,
} from './schedulingShared';
import {
  EMPTY_EVENT,
  EVENT_PAGE_SIZE,
  EVENT_TYPE_CSV_COLUMNS,
  EVENT_TYPE_EXPORT_CAP,
  NUMBER_KEYS,
  canonicalTimezoneCase,
  collectEventTypesForExport,
  eventDraft,
  eventTypePatch,
  numberError,
  timeZoneOptions,
  type EventTypeDraftAction,
  type EventTypeStatusFilter,
} from './eventTypesHelpers';
import { EventTypeFormPane } from './EventTypeFormPane';

export { collectEventTypesForExport };

export function EventTypesPanel({ onDirtyChange }: DirtyPanelProps) {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('interview', 'manage');
  const [rows, setRows] = useState<AdminEventType[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [status, setStatus] = useState<EventTypeStatusFilter>('active');
  const [reloadRevision, setReloadRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<AdminEventTypeInput>(EMPTY_EVENT);
  const [baseline, setBaseline] = useState<AdminEventTypeInput>(EMPTY_EVENT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [pendingDraftAction, setPendingDraftAction] = useState<EventTypeDraftAction | null>(null);
  const [timeZones] = useState(timeZoneOptions);
  const requestRef = useRef(0);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const dirtyRef = useRef(dirty);
  const selectedIdRef = useRef(selectedId);
  const creatingRef = useRef(creating);
  dirtyRef.current = dirty;
  selectedIdRef.current = selectedId;
  creatingRef.current = creating;
  useUnsavedChangesWarning(dirty);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  // The form edits one target: a new event type, or the selected one. With
  // neither there is nothing a Save could write to.
  const hasTarget = creating || selectedId !== null;
  const locked = saving || !canManage;
  const numbersInvalid = NUMBER_KEYS.some((key) => numberError(draft[key], key) !== '');

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError('');
    try {
      const result = await listAdminEventTypes({
        start: page * EVENT_PAGE_SIZE,
        end: (page + 1) * EVENT_PAGE_SIZE,
        ...(appliedQuery ? { query: appliedQuery } : {}),
        ...(status ? { status } : {}),
      });
      if (request !== requestRef.current) return;
      setRows(result.rows);
      setTotal(result.total);
      if (!creatingRef.current && !dirtyRef.current) {
        const next = result.rows.find((row) => row.id === selectedIdRef.current) ?? result.rows[0];
        setSelectedId(next?.id ?? null);
        const value = next ? eventDraft(next) : EMPTY_EVENT;
        setDraft(value);
        setBaseline(value);
      }
    } catch (err) {
      if (request !== requestRef.current) return;
      setError(err instanceof Error ? err.message : 'Event type search failed');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [appliedQuery, page, status]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load, reloadRevision]);

  const applyDraftAction = (action: EventTypeDraftAction) => {
    if (action.kind === 'select') {
      const value = eventDraft(action.row);
      setCreating(false);
      setSelectedId(action.row.id);
      setDraft(value);
      setBaseline(value);
      return;
    }
    if (action.kind === 'create') {
      // A new event type is usually a sibling of the one on screen, so it
      // starts with that owner rather than a blank id to paste by hand.
      const owner = rows.find((row) => row.id === selectedId)?.ownerProfileId ?? '';
      const value = { ...EMPTY_EVENT, ownerProfileId: owner };
      setCreating(true);
      setSelectedId(null);
      setDraft(value);
      setBaseline(value);
      return;
    }

    const selected = rows.find((row) => row.id === selectedId);
    const value = selected ? eventDraft(selected) : { ...EMPTY_EVENT };
    setCreating(false);
    setDraft(value);
    setBaseline(value);
    if (action.kind === 'page') {
      setPage(action.page);
    } else {
      setPage(0);
      if (action.kind === 'search') setAppliedQuery(action.query);
      else setStatus(action.status);
    }
    setReloadRevision((revision) => revision + 1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const filter = {
        ...(appliedQuery ? { query: appliedQuery } : {}),
        ...(status ? { status } : {}),
      };
      const result = await collectEventTypesForExport(filter);
      // The audit row first: an export the server could not record is not produced.
      await recordConsoleExport('interview_event_types', result.rows.length, {
        q: appliedQuery,
        status,
        ...(result.capped ? { capped_at: EVENT_TYPE_EXPORT_CAP } : {}),
      });
      downloadCsv('event-types', EVENT_TYPE_CSV_COLUMNS, result.rows);
      toast(
        result.capped
          ? `Exported the first ${result.rows.length.toLocaleString()} of ${result.total.toLocaleString()} event types — narrow the filter for the rest`
          : `Exported ${result.rows.length.toLocaleString()} event type${result.rows.length === 1 ? '' : 's'}`,
        result.capped ? 'info' : 'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  const requestDraftAction = (action: EventTypeDraftAction) => {
    if (dirty) {
      setPendingDraftAction(action);
      return;
    }
    applyDraftAction(action);
  };

  const save = async () => {
    if (!canManage || !hasTarget) return;
    if (draft.reason.trim().length < 3) {
      toast('Add a reason of at least 3 characters.', 'bad');
      return;
    }
    const ownerProfileId = draft.ownerProfileId?.trim();
    if (!draft.title.trim() || !draft.timezone.trim() || (creating && !ownerProfileId)) {
      toast('Owner, title, and timezone are required.', 'bad');
      return;
    }
    if (numbersInvalid) return;
    // The server stores an unknown zone as UTC without saying so: a typo
    // ("America/Chicgo") silently shifted every slot of the link by the zone's
    // offset while the save reported success.
    const timezone = draft.timezone.trim();
    const timezoneChanged = creating || timezone !== baseline.timezone;
    if (timezoneChanged && !isValidIanaTimezone(timezone)) {
      toast(
        `“${timezone}” is not a known timezone — use an IANA name like America/Chicago.`,
        'bad',
      );
      return;
    }
    const submitted = timezoneChanged
      ? { ...draft, timezone: canonicalTimezoneCase(timezone) }
      : draft;
    const patch = creating ? null : eventTypePatch(submitted, baseline);
    if (patch && Object.keys(patch).length === 1) {
      toast('Change a field before saving — a reason alone updates nothing.', 'bad');
      return;
    }
    setSaving(true);
    try {
      const result = creating
        ? await createAdminEventType({ ...submitted, ownerProfileId: ownerProfileId! })
        : await updateAdminEventType(selectedId!, patch!);
      if (!result.ok) throw new Error(result.error);
      toast(creating ? 'Event type created.' : 'Event type updated.', 'good');
      setCreating(false);
      setSelectedId(result.data.eventType.id);
      setStatus('');
      setAppliedQuery('');
      setQuery('');
      setPage(0);
      const value = eventDraft(result.data.eventType);
      setDraft(value);
      setBaseline(value);
      setReloadRevision((revision) => revision + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Event type save failed', 'bad');
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof AdminEventTypeInput>(key: K, value: AdminEventTypeInput[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="grid min-h-0 flex-1 gap-3" style={splitGridStyle}>
      <section className="flex min-h-0 flex-col gap-2 overflow-y-auto">
        <form
          className="grid gap-2"
          style={filterFormStyle}
          onSubmit={(event) => {
            event.preventDefault();
            requestDraftAction({ kind: 'search', query: query.trim() });
          }}
        >
          <Field label="Owner or title">
            <input
              className={inputCls}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search event types"
            />
          </Field>
          <Field label="Status">
            <select
              className={inputCls}
              value={status}
              onChange={(event) =>
                requestDraftAction({
                  kind: 'status',
                  status: event.target.value as EventTypeStatusFilter,
                })
              }
            >
              <option value="">all</option>
              <option value="active">active</option>
              <option value="archived">archived</option>
            </select>
          </Field>
          <button tabIndex={0} type="submit" className={cn(btnCls, 'self-end')}>
            <SearchIcon className="h-3.5 w-3.5" /> Search
          </button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] tabular-nums text-ink3">{total} event types</span>
          <span className="inline-flex flex-wrap gap-1.5">
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={exporting || loading || total === 0}
              onClick={() => void exportCsv()}
              title={`Download the event types matching the current filters (up to ${EVENT_TYPE_EXPORT_CAP.toLocaleString()})`}
            >
              <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
            </button>
            {canManage ? (
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => requestDraftAction({ kind: 'create' })}
              >
                <PlusIcon className="h-3.5 w-3.5" /> New
              </button>
            ) : null}
          </span>
        </div>
        {error ? (
          <ErrorRetry
            layout="banner"
            message={error}
            onRetry={() => setReloadRevision((revision) => revision + 1)}
          />
        ) : null}
        {loading ? (
          <LoadingLine as="p">Loading event types…</LoadingLine>
        ) : error && rows.length === 0 ? null : rows.length === 0 ? (
          <p className={consoleChrome.empty}>No event types match these filters.</p>
        ) : (
          <div className="min-h-0 flex-1 space-y-1 overflow-auto">
            {rows.map((row) => (
              <button
                tabIndex={0}
                key={row.id}
                type="button"
                aria-pressed={row.id === selectedId && !creating}
                className={cn(
                  'w-full rounded-lg border border-edge px-2.5 py-1.5 text-left text-xs',
                  row.id === selectedId &&
                    !creating &&
                    'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]',
                )}
                onClick={() => requestDraftAction({ kind: 'select', row })}
              >
                <span className="flex min-w-0 items-center justify-between gap-2">
                  <strong className="min-w-0 truncate text-ink">{row.title}</strong>
                  <span
                    className={cn(
                      'shrink-0 rounded border px-1.5 py-0.5 text-[10px]',
                      statusTone(row.status),
                    )}
                  >
                    {row.status}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-ink3">
                  {row.ownerName || row.ownerEmail || row.ownerProfileId} · {row.durationMinutes}{' '}
                  min{row.linkEnabled ? '' : ' · link off'}
                </span>
              </button>
            ))}
          </div>
        )}
        {total > EVENT_PAGE_SIZE ? (
          <Pager
            className="flex flex-wrap gap-2"
            page={page}
            pageSize={EVENT_PAGE_SIZE}
            total={total}
            disabled={loading}
            onPage={(next) => requestDraftAction({ kind: 'page', page: next })}
          />
        ) : null}
      </section>
      <EventTypeFormPane
        hasTarget={hasTarget}
        canManage={canManage}
        creating={creating}
        locked={locked}
        saving={saving}
        dirty={dirty}
        numbersInvalid={numbersInvalid}
        draft={draft}
        rows={rows}
        timeZones={timeZones}
        onSet={set}
        onSave={() => void save()}
      />
      <ConfirmDialog
        open={pendingDraftAction !== null}
        onClose={() => setPendingDraftAction(null)}
        title="Discard unsaved event type changes?"
        description="The current event type draft will be reset before changing records or reloading filtered results."
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          if (!pendingDraftAction) return;
          applyDraftAction(pendingDraftAction);
        }}
      />
    </div>
  );
}
