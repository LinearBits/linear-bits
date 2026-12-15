import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Download,
  Info,
  ListFilter,
  PanelRight,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Btn, Field, TextArea, TextInput } from '@linearbits/design/ui/formControls';
import { SegmentedBarSvg, type SegmentedBarItem } from '@linearbits/design/ui/MicroViz';
import { Pager } from '@linearbits/design/ui/Pager';
import { TimestampInfo } from '@linearbits/design/ui/TelemetryPrimitives';
import { useToast } from '@linearbits/design/ui/toast';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { useOptionalPlatformHost, type EntityApi, type NotifyTone, type PlatformHost } from '../host';
import type { EntityAction, EntityField, EntityRecord, EntitySurface } from '../module';
import type { EntityActionContext } from '../module';
import { DataTable, type DataTableColumn, type SortValue } from './DataTable';
import { EntityRefPicker, useSdkRefLabels } from './EntityRefPicker';
import {
  checkRows,
  formatRowsPlainText,
  parseRowsDraft,
  rowsDraftText,
  rowsSpec,
} from './entityRows';
import { EntityRowsField, EntityRowsTable, type SdkRowInputProps } from './EntityRowsField';
import { Badge, Callout, Select, Tabs, type TabItem } from './primitives';
import { ConfirmDialog, Sheet } from './Sheet';
import { moveReviewFocus, RecordInspector } from './RecordReview';

export interface EntityTablePageProps<R extends EntityRecord = EntityRecord> {
  /** Declarative surface metadata created via `defineEntitySurface(...)`. */
  readonly surface: EntitySurface;
  /** Optional entity client; defaults to `host.entityApi(surface.entity)`. */
  readonly api?: EntityApi<R> | undefined;
  /** Optional permission predicate (`resource:action`); defaults to `host.can` or allow-all. */
  readonly can?: ((permission: string) => boolean) | undefined;
  /** Optional notification callback; falls back to `host.notify` or ToastProvider. */
  readonly onNotify?: ((message: string, tone?: NotifyTone) => void) | undefined;
  /** Initial rows per page (default 15). */
  readonly pageSize?: number | undefined;
  /** Optional extra buttons rendered alongside Export and New in the page header. */
  readonly headerActions?: ReactNode;
  /** Override row click behavior instead of opening the built-in detail sheet. */
  readonly onOpenRecord?: ((record: R) => void) | undefined;
  /** Override "+ New" action instead of opening the built-in create sheet. */
  readonly onCreateRecord?: (() => void) | undefined;
  /** Who is acting, for the surface actions' `when`. */
  readonly actionContext?: Omit<EntityActionContext, 'now'> | undefined;
}

type SheetState<R extends EntityRecord> =
  | { readonly kind: 'closed' }
  | { readonly kind: 'detail'; readonly record: R }
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly record: R };

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(raw: string): string {
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function downloadCsv(
  filename: string,
  fields: readonly EntityField[],
  rows: readonly EntityRecord[],
  refLabels?: ReadonlyMap<string, string>,
) {
  if (typeof document === 'undefined') return;
  const header = fields.map((f) => escapeCsvCell(f.label)).join(',');
  const lines = rows.map((row) =>
    fields.map((f) => escapeCsvCell(formatPlainValue(f, row, refLabels))).join(','),
  );
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let sdkDateFormatter: Intl.DateTimeFormat | null = null;
let sdkDateTimeFormatter: Intl.DateTimeFormat | null = null;
let sdkNumberFormatter: Intl.NumberFormat | null = null;
const sdkCurrencyFormatters = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(currency: string): Intl.NumberFormat {
  let fmt = sdkCurrencyFormatters.get(currency);
  if (!fmt) {
    fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency });
    sdkCurrencyFormatters.set(currency, fmt);
  }
  return fmt;
}

function formatPlainValue(
  field: EntityField,
  record: EntityRecord,
  refLabels?: ReadonlyMap<string, string>,
): string {
  const raw = record[field.key];
  if (raw === null || raw === undefined || raw === '') return '';
  if (field.type === 'boolean') return raw === true || raw === 'true' ? 'Yes' : 'No';
  if (field.type === 'enum') {
    const str = String(raw);
    return field.options?.find((opt) => opt.value === str)?.label ?? str;
  }
  if (field.type === 'ref') {
    const str = String(raw);
    return refLabels?.get(str) ?? str;
  }
  if (field.type === 'date' || field.type === 'datetime') {
    const dt = new Date(String(raw));
    if (!Number.isNaN(dt.getTime())) {
      if (field.type === 'datetime') {
        sdkDateTimeFormatter ??= new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        return sdkDateTimeFormatter.format(dt);
      }
      sdkDateFormatter ??= new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
      return sdkDateFormatter.format(dt);
    }
  }
  if (field.type === 'money' || field.type === 'number' || field.type === 'integer') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(num)) {
      if (field.type === 'money') {
        const currency =
          field.currencyField && typeof record[field.currencyField] === 'string'
            ? String(record[field.currencyField])
            : 'USD';
        try {
          return getCurrencyFormatter(currency).format(num);
        } catch {
          return String(num);
        }
      }
      sdkNumberFormatter ??= new Intl.NumberFormat();
      return sdkNumberFormatter.format(num);
    }
  }
  if (field.type === 'percent') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(num)) return `${num}%`;
  }
  if (field.type === 'json') {
    if (rowsSpec(field)) {
      return formatRowsPlainText(field, raw, (sub, row) => formatPlainValue(sub, row, refLabels));
    }
    if (typeof raw === 'object') return JSON.stringify(raw);
  }
  return String(raw);
}

function renderFieldCell(
  field: EntityField,
  record: EntityRecord,
  refLabels?: ReadonlyMap<string, string>,
  mode: 'cell' | 'detail' = 'cell',
): ReactNode {
  const raw = record[field.key];
  if (rowsSpec(field)) {
    if (mode === 'detail') {
      return (
        <EntityRowsTable
          field={field}
          value={raw}
          renderSub={(sub, row) => renderFieldCell(sub, row, refLabels, 'cell')}
          formatSub={(sub, row) => formatPlainValue(sub, row, refLabels)}
        />
      );
    }
    const summary = formatPlainValue(field, record, refLabels);
    return summary || <span className="text-ink3">—</span>;
  }
  if (raw === null || raw === undefined || raw === '') {
    return <span className="text-ink3">—</span>;
  }
  if (field.type === 'enum') {
    const str = String(raw);
    const opt = field.options?.find((o) => o.value === str);
    return <Badge tone={opt?.tone ?? 'neutral'}>{opt?.label ?? str}</Badge>;
  }
  if (field.type === 'boolean') {
    const yes = raw === true || raw === 'true';
    return <Badge tone={yes ? 'good' : 'neutral'}>{yes ? 'Yes' : 'No'}</Badge>;
  }
  if (mode === 'detail' && field.type === 'datetime') {
    const dt = new Date(String(raw));
    if (!Number.isNaN(dt.getTime())) {
      return <TimestampInfo value={dt} />;
    }
  }
  return formatPlainValue(field, record, refLabels);
}

function toInputValue(field: EntityField, record?: EntityRecord): string {
  if (rowsSpec(field)) {
    return rowsDraftText(field, record ? record[field.key] : field.defaultValue);
  }
  const raw = record ? record[field.key] : field.defaultValue;
  if (raw === null || raw === undefined) {
    if (field.type === 'enum' && field.required) {
      return field.options?.find((opt) => opt.selectable !== false)?.value ?? '';
    }
    return '';
  }
  if (field.type === 'json' && typeof raw === 'object') {
    return JSON.stringify(raw, null, 2);
  }
  if (field.type === 'date' && typeof raw === 'string') {
    return raw.slice(0, 10);
  }
  if (field.type === 'datetime' && typeof raw === 'string') {
    return raw.slice(0, 16);
  }
  return String(raw);
}

function buildInitialDraft(
  surface: EntitySurface,
  mode: 'create' | 'edit',
  record?: EntityRecord,
): Record<string, string | boolean> {
  const draft: Record<string, string | boolean> = {};
  for (const field of surface.fields) {
    if (field.type === 'boolean') {
      const raw = record ? record[field.key] : field.defaultValue;
      draft[field.key] = Boolean(raw);
    } else {
      draft[field.key] = toInputValue(field, record);
    }
  }
  if (mode === 'create' && surface.initialStatus) {
    const statusKey = surface.statusField ?? 'status';
    if (!draft[statusKey]) {
      draft[statusKey] = surface.initialStatus;
    }
  }
  return draft;
}

function parseFieldPayload(
  fields: readonly EntityField[],
  draft: Readonly<Record<string, string | boolean>>,
  mode: 'create' | 'edit',
  currentStatus: string,
): { values: Record<string, unknown>; errors: Record<string, string> } {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const field of fields) {
    if (field.readOnly) continue;
    if (field.form === false) continue;
    if (mode === 'edit' && field.form === 'create') continue;
    if (mode === 'edit' && field.editableIn?.length && !field.editableIn.includes(currentStatus)) {
      continue;
    }
    const raw = draft[field.key];
    if (field.type === 'boolean') {
      values[field.key] = Boolean(raw);
      continue;
    }
    if (rowsSpec(field)) {
      const checked = checkRows(field, parseRowsDraft(typeof raw === 'string' ? raw : '[]'));
      if (checked.message) {
        errors[field.key] = checked.message;
      } else {
        values[field.key] = checked.value;
      }
      continue;
    }
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) {
      if (field.required) {
        errors[field.key] = `${field.label} is required`;
      } else if (mode === 'edit') {
        values[field.key] = null;
      }
      continue;
    }
    if (field.type === 'number' || field.type === 'money' || field.type === 'percent' || field.type === 'integer') {
      const num = Number(text);
      if (!Number.isFinite(num) || (field.type === 'integer' && !Number.isInteger(num))) {
        errors[field.key] =
          field.type === 'integer' ? 'Must be a whole number' : 'Must be a valid number';
        continue;
      }
      values[field.key] = num;
      continue;
    }
    if (field.type === 'json') {
      try {
        values[field.key] = JSON.parse(text);
      } catch {
        errors[field.key] = 'Must be valid JSON';
      }
      continue;
    }
    values[field.key] = text;
  }

  return { values, errors };
}

function isRecordLocked(surface: EntitySurface, record: EntityRecord): boolean {
  if (!surface.lockedWhen) return false;
  return Object.entries(surface.lockedWhen).some(([k, v]) => record[k] === v);
}

function canEditRecord(
  surface: EntitySurface,
  record: EntityRecord,
  canPerm: (p: string) => boolean,
): boolean {
  if (surface.allowEdit === false) return false;
  if (!canPerm(`${surface.resource}:edit`)) return false;
  return !isRecordLocked(surface, record);
}

function canDeleteRecord(
  surface: EntitySurface,
  record: EntityRecord,
  canPerm: (p: string) => boolean,
): boolean {
  if (surface.allowDelete === false) return false;
  if (!canPerm(`${surface.resource}:delete`)) return false;
  if (isRecordLocked(surface, record)) return false;
  if (surface.deletableIn?.length) {
    const status = String(record[surface.statusField ?? 'status'] ?? '');
    return surface.deletableIn.includes(status);
  }
  return true;
}

/**
 * Ready-made CRUD list + search + filter + sortable table + detail/edit Sheet
 * driven solely by `EntitySurface` and `EntityApi`. Works out-of-the-box with
 * `host.entityApi`, `createStateEntityApi`, or `createRestEntityApi`.
 */
export function EntityTablePage<R extends EntityRecord = EntityRecord>({
  surface,
  api,
  can,
  onNotify,
  pageSize = 15,
  headerActions,
  onOpenRecord,
  onCreateRecord,
  actionContext,
}: EntityTablePageProps<R>) {
  const host = useOptionalPlatformHost();
  const toast = useToast();
  const effectiveApi = useMemo(
    () => api ?? host?.entityApi<R>(surface.entity),
    [api, host, surface.entity],
  );
  const checkPerm = useCallback(
    (permission: string) => (can ? can(permission) : host ? host.can(permission) : true),
    [can, host],
  );
  const notify = useCallback(
    (message: string, tone: NotifyTone = 'info') => {
      if (onNotify) {
        onNotify(message, tone);
        return;
      }
      if (host) {
        host.notify(message, tone);
        return;
      }
      toast.push(message, tone);
    },
    [host, onNotify, toast],
  );

  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [statusTab, setStatusTab] = useState<string>('all');
  const [refFilters, setRefFilters] = useState<Readonly<Record<string, string>>>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<SortValue>(surface.defaultSort);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<readonly R[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState<R>>({ kind: 'closed' });
  const [review, setReview] = useState(false);
  const reviewing = review && !onOpenRecord;
  const reviewButton = useRef<HTMLButtonElement>(null);
  const lastRow = useRef<HTMLButtonElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<R | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    action: EntityAction;
    record: R;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const filterWrapRef = useRef<HTMLDivElement>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const filterChipsRef = useRef<HTMLUListElement>(null);
  // Where focus goes once a removed filter chip has unmounted: the chip that
  // took its place, or the Filter button when none is left.
  const chipFocusAfter = useRef<string | null>(null);
  const infoId = useId();
  const filterPanelId = useId();

  const reload = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  const refFilterFields = useMemo(
    () =>
      host
        ? surface.fields.filter(
            (field) =>
              field.type === 'ref' &&
              Boolean(field.refEntity) &&
              !(field.key in (surface.baseFilter ?? {})),
          )
        : [],
    [host, surface.baseFilter, surface.fields],
  );

  const activeRefFilters = useMemo(
    () => refFilterFields.filter((field) => Boolean(refFilters[field.key])),
    [refFilterFields, refFilters],
  );
  useEffect(() => {
    const key = chipFocusAfter.current;
    if (key === null) return;
    chipFocusAfter.current = null;
    const chip = key
      ? filterChipsRef.current?.querySelector<HTMLButtonElement>(
          `[data-filter-chip="${CSS.escape(key)}"]`,
        )
      : null;
    (chip ?? filterBtnRef.current)?.focus();
  }, [activeRefFilters]);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!filterWrapRef.current?.contains(event.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setFilterOpen(false);
        filterBtnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setAppliedQuery(queryInput.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const statusKey = surface.statusField ?? 'status';
  const listFilter = useMemo(() => {
    const next: Record<string, unknown> = { ...(surface.baseFilter ?? {}) };
    for (const [key, val] of Object.entries(refFilters)) {
      if (val) next[key] = val;
    }
    if (statusTab !== 'all') {
      next[statusKey] = statusTab;
    }
    return Object.keys(next).length > 0 ? next : undefined;
  }, [refFilters, statusKey, statusTab, surface.baseFilter]);

  useEffect(() => {
    if (!effectiveApi) {
      setError('No EntityApi provided and no PlatformHost mounted.');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void effectiveApi
      .list({
        page,
        size: pageSize,
        ...(appliedQuery ? { q: appliedQuery } : {}),
        ...(sort ? { sort } : {}),
        ...(surface.searchFields?.length ? { searchFields: surface.searchFields } : {}),
        ...(listFilter ? { filter: listFilter } : {}),
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        setRows(res.items);
        setTotal(res.total);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : `Failed to load ${surface.title}`);
        setLoading(false);
      });
    return () => controller.abort();
  }, [appliedQuery, effectiveApi, listFilter, page, pageSize, refreshTick, sort, surface.searchFields, surface.title]);

  const visibleFields = useMemo(
    () => surface.fields.filter((f) => f.column !== false),
    [surface.fields],
  );

  const selected = sheet.kind === 'detail' ? sheet.record : null;
  const detailRecord = reviewing
    ? selected && !loading && !error
      ? (rows.find((r) => selected === r || (r.id != null && r.id === selected.id)) ?? null)
      : null
    : selected;

  const labelRecords = useMemo<readonly EntityRecord[]>(() => {
    const items: EntityRecord[] = [...rows];
    if (detailRecord) items.push(detailRecord);
    if (activeRefFilters.length > 0) items.push(refFilters);
    return items;
  }, [activeRefFilters.length, detailRecord, refFilters, rows]);

  const refLabels = useSdkRefLabels(host, surface.fields, labelRecords);

  const columns = useMemo<DataTableColumn<R>[]>(
    () =>
      visibleFields.map((field) => ({
        key: field.key,
        header: field.label,
        sortable: true,
        align:
          field.type === 'money' ||
          field.type === 'number' ||
          field.type === 'integer' ||
          field.type === 'percent'
            ? 'right'
            : 'left',
        wrap: field.type === 'longtext',
        render: (row) => renderFieldCell(field, row, refLabels, 'cell'),
      })),
    [refLabels, visibleFields],
  );

  const statusFieldDef = useMemo(
    () => surface.fields.find((f) => f.key === statusKey),
    [statusKey, surface.fields],
  );

  const statusTabItems = useMemo<TabItem[]>(() => {
    if (!surface.statusTabs?.length) return [];
    const rest: TabItem[] = surface.statusTabs.map((val) => ({
      id: val,
      label: statusFieldDef?.options?.find((opt) => opt.value === val)?.label ?? val,
    }));
    return [{ id: 'all', label: 'All' }, ...rest];
  }, [statusFieldDef, surface.statusTabs]);

  const canCreate = surface.allowCreate !== false && checkPerm(`${surface.resource}:create`);
  const recordLabel = (record: R): string => {
    const titleKey = surface.titleField ?? visibleFields[0]?.key ?? 'id';
    const val = record[titleKey];
    return val ? String(val) : `${surface.noun} ${String(record.id ?? '').slice(0, 8)}`;
  };

  const handleOpenRow = (row: R) => {
    if (onOpenRecord) {
      onOpenRecord(row);
      return;
    }
    setSheet({ kind: 'detail', record: row });
  };

  const handleStartCreate = () => {
    if (onCreateRecord) {
      onCreateRecord();
      return;
    }
    setSheet({ kind: 'create' });
  };

  const handleDeleteConfirm = async () => {
    if (!effectiveApi || !deleteTarget?.id) return;
    setDeleting(true);
    try {
      await effectiveApi.remove(deleteTarget.id);
      notify(`Deleted ${surface.noun.toLowerCase()}.`, 'success');
      setDeleteTarget(null);
      setSheet({ kind: 'closed' });
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : `Could not delete ${surface.noun}`, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const runAction = async (action: EntityAction, record: R) => {
    setActionBusy(true);
    try {
      await action.run(record, {});
      notify(action.done, 'success');
      setPendingAction(null);
      setSheet({ kind: 'closed' });
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : `${action.label} failed`, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const [showInfo, setShowInfo] = useState(false);
  const statusSegments = useMemo((): readonly SegmentedBarItem[] => {
    if (!surface.statusTabs?.length || rows.length === 0) return [];
    const statusFieldDef = surface.fields.find((f) => f.key === statusKey);
    const counts = new Map<string, number>();
    for (const row of rows) {
      const val = String(row[statusKey] ?? '');
      if (val) counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    return surface.statusTabs.map((status) => {
      const opt = statusFieldDef?.options?.find((o) => o.value === status);
      const rawTone = opt?.tone;
      const tone =
        rawTone === 'good' || rawTone === 'warn' || rawTone === 'bad' || rawTone === 'accent'
          ? rawTone
          : 'default';
      return {
        label: opt?.label ?? status,
        value: counts.get(status) ?? 0,
        tone,
      };
    });
  }, [rows, statusKey, surface.fields, surface.statusTabs]);
  // A time-based `when` (an appointment that has started) is checked again
  // each minute while the record is open.
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!detailRecord) return undefined;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [detailRecord]);
  const availableActions = useMemo(() => {
    if (!detailRecord || !surface.actions?.length) return [];
    const currentStatus = String(detailRecord[statusKey] ?? '');
    const ctx: EntityActionContext = { ...actionContext, now: new Date(clock) };
    return surface.actions.filter(
      (action) =>
        (!action.from?.length || action.from.includes(currentStatus)) &&
        (!action.permission || checkPerm(action.permission)) &&
        (!action.when || action.when(detailRecord, ctx)),
    );
  }, [actionContext, checkPerm, clock, detailRecord, statusKey, surface.actions]);

  return (
    <div className="@container mx-auto flex w-full min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xl font-semibold leading-tight tracking-tight text-ink">
            {surface.title}
          </h1>
          <span className="shrink-0 rounded-full border border-edge/80 bg-panel2/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-ink3">
            {total}
          </span>
          {surface.description ? (
            <button
              type="button"
              onClick={() => setShowInfo((prev) => !prev)}
              aria-expanded={showInfo}
              aria-controls={showInfo ? infoId : undefined}
              aria-label={showInfo ? 'Hide surface description' : 'Show surface description'}
              title={surface.description}
              className={`grid size-6 shrink-0 place-items-center rounded-md border border-edge/70 bg-panel2/50 text-ink3 transition-colors hover:border-accent/40 hover:text-ink pointer-coarse:size-11 ${focusRing}`}
            >
              <Info className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {statusSegments.length > 0 ? (
            <div className="hidden items-center gap-1.5 border-s border-edge/70 ps-2 md:inline-flex">
              <SegmentedBarSvg
                segments={statusSegments}
                width={76}
                height={5}
                title={`${surface.title} status mix`}
              />
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {headerActions}
          {!onOpenRecord && (
            <Btn
              ref={reviewButton}
              className="@3xl:[--review-layout:split]"
              variant={reviewing ? 'ghost' : 'quiet'}
              size="sm"
              aria-pressed={reviewing}
              icon={<PanelRight aria-hidden="true" className="size-3.5" />}
              onClick={(event) => {
                lastRow.current = null;
                setReview(!reviewing);
                const split =
                  getComputedStyle(event.currentTarget)
                    .getPropertyValue('--review-layout')
                    .trim() === 'split';
                setSheet(
                  !reviewing && split && rows[0] && !loading && !error
                    ? { kind: 'detail', record: rows[0] }
                    : { kind: 'closed' },
                );
              }}
            >
              Review
            </Btn>
          )}
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-edge/70 bg-panel2/60 p-0.5">
            <Btn
              size="sm"
              variant="quiet"
              icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              aria-label={`Refresh ${surface.title}`}
              onClick={reload}
            />
            <Btn
              size="sm"
              variant="quiet"
              icon={<Download className="size-3.5" aria-hidden="true" />}
              onClick={() => downloadCsv(`${surface.id}.csv`, visibleFields, rows, refLabels)}
              disabled={rows.length === 0}
            >
              Export CSV
            </Btn>
          </div>
          {canCreate && (
            <Btn
              ref={newButtonRef}
              size="sm"
              variant="primary"
              icon={<Plus className="size-3.5" aria-hidden="true" />}
              onClick={handleStartCreate}
            >
              New {surface.noun}
            </Btn>
          )}
        </div>
      </header>

      {surface.description && showInfo ? (
        <p
          id={infoId}
          className="rounded-lg border border-edge/70 bg-panel2/40 px-2.5 py-1.5 text-xs leading-snug text-ink3"
        >
          {surface.description}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {statusTabItems.length > 0 ? (
          <Tabs
            items={statusTabItems}
            value={statusTab}
            aria-label={`${surface.title} status filter`}
            onChange={(next) => {
              setStatusTab(next);
              setPage(1);
            }}
          />
        ) : (
          <div />
        )}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:flex-initial">
          {refFilterFields.length > 0 && host ? (
            <div ref={filterWrapRef} className="relative">
              <button
                ref={filterBtnRef}
                type="button"
                aria-expanded={filterOpen}
                aria-controls={filterOpen ? filterPanelId : undefined}
                onClick={() => setFilterOpen((prev) => !prev)}
                className={`inline-flex h-8 items-center gap-1.5 border border-edge/80 bg-panel px-2.5 text-xs font-medium text-ink2 transition-colors hover:border-accent/40 hover:text-ink pointer-coarse:h-11 ${RADIUS_CTRL} ${focusRing}`}
              >
                <ListFilter className="size-3.5" aria-hidden="true" />
                <span>
                  {activeRefFilters.length > 0 ? `Filter · ${activeRefFilters.length}` : 'Filter'}
                </span>
              </button>
              {filterOpen ? (
                <div
                  id={filterPanelId}
                  role="dialog"
                  aria-label={`Filter ${surface.title}`}
                  className={`absolute end-0 z-30 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2.5 border border-edge bg-panel p-3 text-ink shadow-lg ${RADIUS_SHELL}`}
                >
                  {refFilterFields.map((field) => (
                    <Field key={field.key} label={field.label} dense>
                      <EntityRefPicker
                        host={host}
                        entity={field.refEntity!}
                        filter={field.refFilter}
                        name={`filter-${field.key}`}
                        label={field.label}
                        value={refFilters[field.key] ?? ''}
                        placeholder={`Find ${field.label.toLowerCase()}…`}
                        onChange={(id) => {
                          setRefFilters((prev) => {
                            const next = { ...prev };
                            if (id) next[field.key] = id;
                            else delete next[field.key];
                            return next;
                          });
                          setPage(1);
                          if (id) {
                            // The panel unmounts with the picker that has focus.
                            filterBtnRef.current?.focus();
                            setFilterOpen(false);
                          }
                        }}
                      />
                    </Field>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="relative min-w-0 flex-1 sm:max-w-xs sm:flex-initial">
            <Search
              className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <TextInput
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={`Search ${surface.title.toLowerCase()}…`}
              aria-label={`Search ${surface.title}`}
              className="h-8 w-full ps-8 text-xs sm:w-56"
            />
          </div>
        </div>
      </div>

      {activeRefFilters.length > 0 ? (
        <ul
          ref={filterChipsRef}
          className="flex flex-wrap items-center gap-1.5"
          aria-label="Active filters"
        >
          {activeRefFilters.map((field, index) => {
            const val = refFilters[field.key]!;
            const labelText = refLabels.get(val) ?? val;
            return (
              <li key={field.key}>
                <span
                  className={`inline-flex items-center gap-1 border border-accent/30 bg-accent/10 py-0.5 ps-2 pe-1 text-xs text-ink ${RADIUS_CTRL}`}
                >
                  <span className="text-ink3">{field.label}:</span>
                  <span className="max-w-44 truncate font-medium" title={labelText}>
                    {labelText}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${field.label.toLowerCase()} filter`}
                    data-filter-chip={field.key}
                    onClick={() => {
                      const neighbour =
                        activeRefFilters[index + 1] ?? activeRefFilters[index - 1];
                      chipFocusAfter.current = neighbour?.key ?? '';
                      setRefFilters((prev) => {
                        const next = { ...prev };
                        delete next[field.key];
                        return next;
                      });
                      setPage(1);
                    }}
                    className={`grid size-5 place-items-center rounded text-ink3 hover:bg-panel hover:text-ink ${focusRing}`}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </span>
              </li>
            );
          })}
          {activeRefFilters.length > 1 ? (
            <li>
              <button
                type="button"
                onClick={() => {
                  chipFocusAfter.current = '';
                  setRefFilters({});
                  setPage(1);
                }}
                className={`rounded px-1.5 py-0.5 text-xs font-medium text-accent hover:bg-panel2 ${focusRing}`}
              >
                Clear filters
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}

      {error && (
        <Callout tone="bad" role="alert" title={`Could not load ${surface.title}`}>
          {error}
        </Callout>
      )}

      <div
        className={
          reviewing && detailRecord
            ? 'grid min-w-0 gap-3 @3xl:max-h-[72dvh] @3xl:grid-cols-[minmax(14rem,2fr)_minmax(0,3fr)] @3xl:grid-rows-[minmax(0,1fr)]'
            : 'contents'
        }
      >
        {reviewing && !loading && !error && rows.length ? (
          <ul
            aria-label={`Review ${surface.title}`}
            className={`max-h-[72dvh] min-h-0 divide-y divide-edge overflow-auto border border-edge bg-panel ${RADIUS_SHELL} ${detailRecord ? 'hidden @3xl:block' : ''}`}
          >
            {rows.map((row, i) => (
              <li key={row.id ?? i}>
                <button
                  type="button"
                  aria-pressed={detailRecord === row}
                  onKeyDown={moveReviewFocus}
                  onClick={(event) => {
                    lastRow.current = event.currentTarget;
                    handleOpenRow(row);
                  }}
                  className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-2 border-s-2 px-3 py-3 text-start text-sm text-ink ${focusRing} ${detailRecord === row ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-panel2'}`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{recordLabel(row)}</span>
                  {statusFieldDef &&
                    statusFieldDef.column !== false &&
                    renderFieldCell(statusFieldDef, row, refLabels)}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <DataTable
            label={surface.title}
            columns={columns}
            rows={rows}
            rowKey={(row, idx) => String(row.id ?? idx)}
            loading={loading}
            failed={Boolean(error)}
            sort={sort}
            sortClearable
            hideableColumns
            persistKey={`entity:${surface.id}`}
            onSort={(nextSort) => {
              setSort(nextSort);
              setPage(1);
            }}
            onRowActivate={handleOpenRow}
            empty={{
              illustration:
                appliedQuery || activeRefFilters.length > 0 ? 'empty-search' : 'empty-table',
              title: appliedQuery
                ? `No ${surface.title.toLowerCase()} match "${appliedQuery}"`
                : activeRefFilters.length > 0
                  ? `No ${surface.title.toLowerCase()} match the active filters`
                  : `No ${surface.title.toLowerCase()} yet`,
              ...(canCreate && !appliedQuery && activeRefFilters.length === 0
                ? {
                    hint: `Create your first ${surface.noun.toLowerCase()} to get started.`,
                    action: (
                      <Btn variant="primary" size="sm" onClick={handleStartCreate}>
                        New {surface.noun}
                      </Btn>
                    ),
                  }
                : {}),
            }}
          />
        )}

        {detailRecord && (
          <RecordInspector
            docked={reviewing}
            trigger={lastRow}
            record={detailRecord}
            onClose={() => {
              setSheet({ kind: 'closed' });
              if (reviewing)
                requestAnimationFrame(() => {
                  (lastRow.current?.isConnected ? lastRow.current : reviewButton.current)?.focus();
                });
            }}
            title={recordLabel(detailRecord)}
            subtitle={surface.noun}
            footer={
              <>
                {canDeleteRecord(surface, detailRecord, checkPerm) && detailRecord.id && (
                  <Btn
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                    onClick={() => setDeleteTarget(detailRecord)}
                  >
                    Delete
                  </Btn>
                )}
                {availableActions.map((action) => (
                  <Btn
                    key={action.id}
                    variant={action.danger ? 'danger' : 'ghost'}
                    size="sm"
                    loading={actionBusy}
                    onClick={() => {
                      if (action.confirm) {
                        setPendingAction({ action, record: detailRecord });
                      } else {
                        void runAction(action, detailRecord);
                      }
                    }}
                  >
                    {action.label}
                  </Btn>
                ))}
                {canEditRecord(surface, detailRecord, checkPerm) && (
                  <Btn
                    variant="primary"
                    size="sm"
                    icon={<Pencil className="size-3.5" aria-hidden="true" />}
                    onClick={() => setSheet({ kind: 'edit', record: detailRecord })}
                  >
                    Edit
                  </Btn>
                )}
              </>
            }
          >
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
              {surface.fields
                .filter((field) => field.detail !== false)
                .map((field) => (
                  <div
                    key={field.key}
                    className={`min-w-0 space-y-1 break-words ${rowsSpec(field) ? 'col-span-full' : ''}`}
                  >
                    <dt className="text-xs font-medium text-ink3">{field.label}</dt>
                    <dd className="text-sm text-ink">
                      {renderFieldCell(field, detailRecord, refLabels, 'detail')}
                    </dd>
                  </div>
                ))}
            </dl>
          </RecordInspector>
        )}
      </div>

      {total > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-ink3">
            {total} {total === 1 ? surface.noun.toLowerCase() : surface.title.toLowerCase()}
          </span>
          <Pager page={page - 1} pageCount={pageCount}
            onPageChange={(zeroBased) => setPage(zeroBased + 1)} />
        </div>
      )}

      {(sheet.kind === 'create' || sheet.kind === 'edit') && effectiveApi && (
        <EntityFormSheet
          mode={sheet.kind}
          surface={surface}
          record={sheet.kind === 'edit' ? sheet.record : undefined}
          api={effectiveApi}
          host={host}
          restoreFocusTo={sheet.kind === 'create' ? newButtonRef : undefined}
          onClose={() => setSheet({ kind: 'closed' })}
          onSaved={(saved, verb) => {
            notify(`${surface.noun} ${verb}.`, 'success');
            setSheet({ kind: 'detail', record: saved });
            reload();
          }}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${surface.noun}?`}
        body={`This permanently removes ${deleteTarget ? recordLabel(deleteTarget) : surface.noun}.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.action.label ?? ''}
        body={pendingAction?.action.confirm ?? ''}
        confirmLabel={pendingAction?.action.label ?? 'Confirm'}
        tone={pendingAction?.action.danger ? 'danger' : 'primary'}
        busy={actionBusy}
        onConfirm={() =>
          pendingAction && void runAction(pendingAction.action, pendingAction.record)
        }
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}

function SdkFieldInput({
  host,
  field,
  value,
  onChange,
  disabled = false,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': ariaRequired,
  nested = false,
}: SdkRowInputProps & { readonly host: PlatformHost | null; readonly nested?: boolean }) {
  const NestedInput = useCallback(
    (props: SdkRowInputProps) => <SdkFieldInput {...props} host={host} nested />,
    [host],
  );

  if (field.type === 'boolean') {
    return (
      <label className="inline-flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={Boolean(value)}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-required={ariaRequired}
          onChange={(e) => onChange(e.target.checked)}
          className="accent-[var(--accent)]"
        />
        <span>{field.label}</span>
      </label>
    );
  }

  if (field.type === 'enum') {
    const options = [
      ...(field.required ? [] : [{ value: '', label: 'Select…' }]),
      ...(field.options ?? [])
        .filter((opt) => opt.selectable !== false || opt.value === value)
        .map((opt) => ({ value: opt.value, label: opt.label })),
    ];
    return (
      <Select
        options={options}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={ariaRequired}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  // Rows inside a row are edited as their JSON, which saves exactly what was
  // typed; the structured editor would hand its untyped drafts to the outer row.
  if (rowsSpec(field) && !nested) {
    return (
      <EntityRowsField
        field={field}
        value={typeof value === 'string' ? value : '[]'}
        disabled={disabled}
        Input={NestedInput}
        onChange={onChange}
      />
    );
  }

  if (field.type === 'ref' && field.refEntity && host) {
    return (
      <EntityRefPicker
        host={host}
        entity={field.refEntity}
        filter={field.refFilter}
        name={field.key}
        label={field.label}
        value={typeof value === 'string' ? value : ''}
        required={field.required === true}
        disabled={disabled}
        placeholder={field.placeholder}
        onChange={onChange}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-required={ariaRequired}
      />
    );
  }

  if (field.type === 'longtext' || field.type === 'json') {
    return (
      <TextArea
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={ariaRequired}
        value={typeof value === 'string' ? value : ''}
        placeholder={field.placeholder}
        rows={field.type === 'json' ? 5 : 3}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  const inputType =
    field.type === 'number' ||
    field.type === 'integer' ||
    field.type === 'money' ||
    field.type === 'percent'
      ? 'number'
      : field.type === 'date'
        ? 'date'
        : field.type === 'datetime'
          ? 'datetime-local'
          : field.type === 'email'
            ? 'email'
            : field.type === 'phone'
              ? 'tel'
              : field.type === 'url'
                ? 'url'
                : 'text';

  return (
    <TextInput
      type={inputType}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required={ariaRequired}
      step={field.type === 'integer' ? '1' : inputType === 'number' ? 'any' : undefined}
      value={typeof value === 'string' ? value : ''}
      placeholder={field.placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function EntityFormSheet<R extends EntityRecord>({
  mode,
  surface,
  record,
  api,
  host,
  restoreFocusTo,
  onClose,
  onSaved,
  onError,
}: {
  readonly mode: 'create' | 'edit';
  readonly surface: EntitySurface;
  readonly record?: R | undefined;
  readonly api: EntityApi<R>;
  readonly host: PlatformHost | null;
  readonly restoreFocusTo?: React.RefObject<HTMLButtonElement | null> | undefined;
  readonly onClose: () => void;
  readonly onSaved: (record: R, verb: 'created' | 'updated') => void;
  readonly onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState(() => buildInitialDraft(surface, mode, record));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const currentStatus = String(record?.[surface.statusField ?? 'status'] ?? surface.initialStatus ?? '');
  const RowInput = useCallback(
    (props: SdkRowInputProps) => <SdkFieldInput {...props} host={host} nested />,
    [host],
  );

  const editableFields = useMemo(
    () =>
      surface.fields.filter((field) => {
        if (field.readOnly || field.form === false) return false;
        if (mode === 'edit' && field.form === 'create') return false;
        if (mode === 'edit' && field.editableIn?.length && !field.editableIn.includes(currentStatus)) {
          return false;
        }
        return true;
      }),
    [currentStatus, mode, surface.fields],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const { values, errors: fieldErrors } = parseFieldPayload(
      surface.fields,
      draft,
      mode,
      currentStatus,
    );
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    setSubmitting(true);
    try {
      const saved =
        mode === 'create'
          ? await api.create(values)
          : await api.update(
              String(record?.id ?? ''),
              values,
              typeof record?.['updatedAt'] === 'string' ? record['updatedAt'] : undefined,
            );
      onSaved(saved, mode === 'create' ? 'created' : 'updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to save ${surface.noun}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title={mode === 'create' ? `New ${surface.noun}` : `Edit ${surface.noun}`}
      footer={
        <>
          <Btn variant="quiet" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Btn>
          <Btn variant="primary" size="sm" type="submit" form={`entity-form-${surface.id}`} loading={submitting}>
            {mode === 'create' ? `Create ${surface.noun}` : 'Save changes'}
          </Btn>
        </>
      }
    >
      <form
        id={`entity-form-${surface.id}`}
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col gap-3"
      >
        {editableFields.map((field) => {
          const val = draft[field.key];
          const setVal = (next: string | boolean) => {
            setDraft((prev) => ({ ...prev, [field.key]: next }));
            setErrors((prev) => {
              if (!prev[field.key]) return prev;
              const copy = { ...prev };
              delete copy[field.key];
              return copy;
            });
          };

          if (rowsSpec(field)) {
            return (
              <EntityRowsField
                key={field.key}
                field={field}
                value={typeof val === 'string' ? val : '[]'}
                Input={RowInput}
                hint={field.hint}
                error={errors[field.key]}
                onChange={setVal}
              />
            );
          }

          if (field.type === 'boolean') {
            return (
              <Field key={field.key} hint={field.hint} error={errors[field.key]}>
                <SdkFieldInput host={host} field={field} value={Boolean(val)} onChange={setVal} />
              </Field>
            );
          }

          return (
            <Field
              key={field.key}
              label={field.label}
              required={field.required}
              hint={field.hint}
              error={errors[field.key]}
            >
              <SdkFieldInput
                host={host}
                field={field}
                value={typeof val === 'string' ? val : ''}
                onChange={setVal}
              />
            </Field>
          );
        })}
      </form>
    </Sheet>
  );
}
