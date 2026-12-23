import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloadIcon, Loader2Icon, PlusIcon, SaveIcon, SearchIcon } from 'lucide-react';
import { isValidIanaTimezone } from '@/surfaces/career/calendly/calendlyUi';
import { cn } from '@admin/lib/cn';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  primaryBtnCls,
  UnsavedPill,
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
  type AdminEventTypePatch,
} from './schedulingApi';
import {
  OWNER_LIST_ID,
  ReadOnlyNote,
  filterFormStyle,
  ownerOptions,
  splitGridStyle,
  statusTone,
  type DirtyPanelProps,
} from './schedulingShared';

const EVENT_PAGE_SIZE = 50;
/**
 * The scheduling list route caps a page at 100 (`adminPageLimit`): asking for
 * 200 came back with 100, read as a short last page, and ended the walk there.
 */
const EXPORT_PAGE = 100;
const EVENT_TYPE_EXPORT_CAP = 5000;

const EVENT_TYPE_CSV_COLUMNS: readonly CsvColumn<AdminEventType>[] = [
  { header: 'id', value: (row) => row.id },
  { header: 'title', value: (row) => row.title },
  { header: 'kind', value: (row) => row.kind },
  { header: 'status', value: (row) => row.status },
  { header: 'owner_profile_id', value: (row) => row.ownerProfileId },
  { header: 'owner_name', value: (row) => row.ownerName },
  { header: 'owner_email', value: (row) => row.ownerEmail },
  { header: 'duration_minutes', value: (row) => row.durationMinutes },
  { header: 'buffer_before_min', value: (row) => row.bufferBeforeMin },
  { header: 'buffer_after_min', value: (row) => row.bufferAfterMin },
  { header: 'min_notice_min', value: (row) => row.minNoticeMin },
  { header: 'max_advance_days', value: (row) => row.maxAdvanceDays },
  { header: 'timezone', value: (row) => row.timezone },
  { header: 'location', value: (row) => row.location },
  { header: 'link_enabled', value: (row) => row.linkEnabled },
  { header: 'created_at', value: (row) => row.createdAt },
  { header: 'updated_at', value: (row) => row.updatedAt },
];

/** Every event type matching the filter, in server-sized pages, stopped at the cap. */
export async function collectEventTypesForExport(
  filter: { query?: string; status?: 'active' | 'archived' },
  cap = EVENT_TYPE_EXPORT_CAP,
  list: typeof listAdminEventTypes = listAdminEventTypes,
): Promise<{ rows: AdminEventType[]; total: number; capped: boolean }> {
  const rows: AdminEventType[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += EXPORT_PAGE) {
    const end = Math.min(start + EXPORT_PAGE, cap);
    const page = await list({ ...filter, start, end });
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length < end - start || rows.length >= total) break;
  }
  const kept = rows.slice(0, cap);
  return { rows: kept, total, capped: total > kept.length };
}

const EMPTY_EVENT: AdminEventTypeInput = {
  ownerProfileId: '',
  reason: '',
  title: 'Interview',
  description: '',
  durationMinutes: 30,
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
  minNoticeMin: 240,
  maxAdvanceDays: 60,
  timezone: 'UTC',
  location: '',
  color: '',
  kind: 'interview',
  linkEnabled: true,
  status: 'active',
};

/** The editable columns, in the order a PATCH lists them. */
const PATCHABLE_KEYS = [
  'title',
  'description',
  'durationMinutes',
  'bufferBeforeMin',
  'bufferAfterMin',
  'minNoticeMin',
  'maxAdvanceDays',
  'timezone',
  'location',
  'color',
  'kind',
  'linkEnabled',
  'status',
] as const satisfies readonly (keyof AdminEventTypeInput)[];

function eventDraft(row: AdminEventType): AdminEventTypeInput {
  return {
    ownerProfileId: row.ownerProfileId,
    reason: '',
    title: row.title,
    description: row.description,
    durationMinutes: row.durationMinutes,
    bufferBeforeMin: row.bufferBeforeMin,
    bufferAfterMin: row.bufferAfterMin,
    minNoticeMin: row.minNoticeMin,
    maxAdvanceDays: row.maxAdvanceDays,
    timezone: row.timezone,
    location: row.location,
    color: row.color,
    kind: row.kind,
    linkEnabled: row.linkEnabled,
    status: row.status,
  };
}

/**
 * Only the fields the operator changed. Sending the whole form made every save
 * an "escalation" to the server's freeze gate, so archiving a link during an
 * Interview freeze 503'd, and it rewrote columns another operator had changed
 * since this form loaded.
 */
function eventTypePatch(
  draft: AdminEventTypeInput,
  baseline: AdminEventTypeInput,
): AdminEventTypePatch {
  const patch: Record<string, unknown> = { reason: draft.reason.trim() };
  for (const key of PATCHABLE_KEYS) {
    if (draft[key] !== baseline[key]) patch[key] = draft[key];
  }
  return patch as AdminEventTypePatch;
}

type NumberKey =
  'durationMinutes' | 'bufferBeforeMin' | 'bufferAfterMin' | 'minNoticeMin' | 'maxAdvanceDays';

/** The server's clamps (calendly api.go), which it applies without saying so. */
const NUMBER_BOUNDS: Record<NumberKey, { min: number; max: number }> = {
  durationMinutes: { min: 5, max: 1440 },
  bufferBeforeMin: { min: 0, max: 1440 },
  bufferAfterMin: { min: 0, max: 1440 },
  minNoticeMin: { min: 0, max: 100000 },
  maxAdvanceDays: { min: 1, max: 365 },
};
const NUMBER_KEYS = Object.keys(NUMBER_BOUNDS) as NumberKey[];

function numberError(value: number, key: NumberKey): string {
  const { min, max } = NUMBER_BOUNDS[key];
  if (!Number.isFinite(value)) return 'Required.';
  if (!Number.isInteger(value)) return 'Use a whole number.';
  if (value < min || value > max) return `Use ${min} to ${max.toLocaleString()}.`;
  return '';
}

const TIMEZONE_LIST_ID = 'scheduling-timezones';

/**
 * The zone's canonical spelling when the input differs from it only by case.
 * Intl matches "america/chicago" case-insensitively, but the server's
 * `time.LoadLocation` does not on Linux, and stores a miss as UTC.
 */
function canonicalTimezoneCase(timezone: string): string {
  try {
    const canonical = new Intl.DateTimeFormat('en-US', { timeZone: timezone }).resolvedOptions()
      .timeZone;
    return canonical.toLowerCase() === timezone.toLowerCase() ? canonical : timezone;
  } catch {
    return timezone;
  }
}

function timeZoneOptions(): readonly string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

type EventTypeStatusFilter = '' | 'active' | 'archived';
type EventTypeDraftAction =
  | { kind: 'select'; row: AdminEventType }
  | { kind: 'create' }
  | { kind: 'search'; query: string }
  | { kind: 'status'; status: EventTypeStatusFilter }
  | { kind: 'page'; page: number };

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

  // An empty field is NaN, not 0: Number('') would send 0 and the server would
  // quietly raise it to its minimum.
  const numberField = (label: string, key: NumberKey) => {
    const error = numberError(draft[key], key);
    return (
      <Field label={label} {...(error ? { error } : {})}>
        <input
          className={inputCls}
          type="number"
          min={NUMBER_BOUNDS[key].min}
          max={NUMBER_BOUNDS[key].max}
          step={1}
          value={Number.isFinite(draft[key]) ? draft[key] : ''}
          disabled={locked}
          onChange={(event) => {
            const raw = event.target.value.trim();
            set(key, raw === '' ? Number.NaN : Number(raw));
          }}
        />
      </Field>
    );
  };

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
      <section className="min-h-0 overflow-auto rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_30%,transparent)] p-3">
        {!hasTarget ? (
          <p className={consoleChrome.empty}>
            {canManage
              ? 'Select an event type, or create a new one.'
              : 'Select an event type to inspect it.'}
          </p>
        ) : (
          <>
            <p className="mb-2 text-sm font-semibold text-ink">
              {creating ? 'New event type' : draft.title || 'Event type'}
            </p>
            {!canManage ? (
              <div className="mb-2">
                <ReadOnlyNote>create or edit event types</ReadOnlyNote>
              </div>
            ) : null}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2">
              <Field
                label="Owner profile ID"
                required={creating}
                hint={
                  creating ? 'Owns the public booking link.' : 'Ownership cannot be reassigned.'
                }
              >
                <input
                  className={inputCls}
                  value={draft.ownerProfileId ?? ''}
                  disabled={!creating || locked}
                  list={OWNER_LIST_ID}
                  onChange={(event) => set('ownerProfileId', event.target.value)}
                />
                <datalist id={OWNER_LIST_ID}>{ownerOptions(rows)}</datalist>
              </Field>
              <Field label="Title" required>
                <input
                  className={inputCls}
                  value={draft.title}
                  disabled={locked}
                  maxLength={200}
                  onChange={(event) => set('title', event.target.value)}
                />
              </Field>
              <Field label="Kind">
                <select
                  className={inputCls}
                  value={draft.kind}
                  disabled={locked}
                  onChange={(event) => set('kind', event.target.value as 'meeting' | 'interview')}
                >
                  <option value="interview">interview</option>
                  <option value="meeting">meeting</option>
                </select>
              </Field>
              {numberField('Duration (minutes)', 'durationMinutes')}
              <Field label="Timezone" required>
                <input
                  className={inputCls}
                  value={draft.timezone}
                  disabled={locked}
                  placeholder="America/Chicago"
                  list={TIMEZONE_LIST_ID}
                  onChange={(event) => set('timezone', event.target.value)}
                />
                <datalist id={TIMEZONE_LIST_ID}>
                  {timeZones.map((zone) => (
                    <option key={zone} value={zone} />
                  ))}
                </datalist>
              </Field>
              <Field label="Location">
                <input
                  className={inputCls}
                  value={draft.location}
                  disabled={locked}
                  maxLength={500}
                  onChange={(event) => set('location', event.target.value)}
                />
              </Field>
              {numberField('Buffer before', 'bufferBeforeMin')}
              {numberField('Buffer after', 'bufferAfterMin')}
              {numberField('Minimum notice', 'minNoticeMin')}
              {numberField('Advance window (days)', 'maxAdvanceDays')}
              <Field label="Status">
                <select
                  className={inputCls}
                  value={draft.status}
                  disabled={locked}
                  onChange={(event) => set('status', event.target.value as 'active' | 'archived')}
                >
                  <option value="active">active</option>
                  <option value="archived">archived</option>
                </select>
              </Field>
              <div className="flex items-end">
                <label className="flex items-center gap-2 pb-1.5 text-xs text-ink2">
                  <input
                    type="checkbox"
                    checked={draft.linkEnabled}
                    disabled={locked}
                    onChange={(event) => set('linkEnabled', event.target.checked)}
                  />
                  Public booking link enabled
                </label>
              </div>
              <Field label="Description" className="col-span-full">
                <textarea
                  className={cn(inputCls, 'min-h-16')}
                  value={draft.description}
                  disabled={locked}
                  maxLength={5000}
                  onChange={(event) => set('description', event.target.value)}
                />
              </Field>
              <Field
                label="Operator reason"
                className="col-span-full"
                required
                hint="Stored with the change in operation history."
              >
                <textarea
                  className={cn(inputCls, 'min-h-12')}
                  value={draft.reason}
                  disabled={locked}
                  maxLength={500}
                  onChange={(event) => set('reason', event.target.value)}
                />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                tabIndex={saving || !dirty || !canManage || numbersInvalid ? -1 : 0}
                type="button"
                className={primaryBtnCls}
                disabled={saving || !dirty || !canManage || numbersInvalid}
                onClick={() => void save()}
              >
                {saving ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <SaveIcon className="h-3.5 w-3.5" />
                )}
                {creating ? 'Create event type' : 'Save event type'}
              </button>
              {dirty ? <UnsavedPill /> : null}
            </div>
          </>
        )}
      </section>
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
