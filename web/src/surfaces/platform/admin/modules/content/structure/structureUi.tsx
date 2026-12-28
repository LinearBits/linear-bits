import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  PlusIcon,
  RefreshCwIcon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { consoleChrome } from '@admin/shell/console';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  LoadingLine,
  primaryBtnCls,
  UnsavedPill,
} from '@admin/shell/forms/adminFormUi';

/**
 * Shared chrome for the three structure editors (tech skills, browse taxonomy,
 * pattern cards). Each is a list-plus-editor workbench over one catalog read;
 * the pieces here keep their load, error, and action rows behaving alike.
 */

/** Columns collapse to one below ~40rem of panel width, not of viewport. */
export const STRUCTURE_GRID_STYLE: CSSProperties = {
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))',
  gridAutoRows: 'minmax(22rem, 1fr)',
};

/**
 * One catalog read with out-of-order protection.
 *
 * A failed refresh keeps the last good catalog on screen: the editor below it
 * may hold unsaved edits, and swapping it for an empty list both lost the
 * operator's place and offered "create the first one" over a catalog that
 * merely failed to load.
 */
export function useStructureLoad<T>(fetcher: () => Promise<T>) {
  const req = useLatestRequest();
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = req.begin();
    setLoading(true);
    setError(null);
    try {
      const next = await fetcherRef.current();
      if (!req.isLatest(id)) return;
      setData(next);
    } catch (loadError) {
      if (!req.isLatest(id)) return;
      setError(loadError instanceof Error ? loadError.message : 'Could not load this catalog.');
    } finally {
      if (req.isLatest(id)) setLoading(false);
    }
  }, [req]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, load };
}

export function StructureHeader({
  title,
  info,
  meta,
  refreshing,
  onRefresh,
}: {
  title: string;
  /** How the catalog reaches learners, behind an eye beside the title. */
  info: AdminInfo;
  /** A short count line beside the title. */
  meta?: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1">
        <p className={consoleChrome.metaLabel}>{title}</p>
        <InfoButton info={{ title, ...info }} label={`About ${title.toLowerCase()}`} />
        {meta ? <span className="truncate text-[11px] text-ink3">{meta}</span> : null}
      </div>
      <button
        tabIndex={refreshing ? -1 : 0}
        type="button"
        className={cn(btnCls, 'shrink-0')}
        disabled={refreshing}
        onClick={onRefresh}
        aria-label={`Refresh ${title.toLowerCase()}`}
      >
        <RefreshCwIcon className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
      </button>
    </div>
  );
}

/**
 * Loading and failure states for a structure catalog. Children render only
 * once a catalog has loaded; a later failed refresh shows a banner above them.
 */
export function StructureLoadGate({
  loaded,
  loading,
  error,
  loadingLabel,
  onRetry,
  children,
}: {
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadingLabel: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (!loaded) {
    if (loading) return <LoadingLine>{loadingLabel}</LoadingLine>;
    return <ErrorRetry layout="banner" message={error ?? 'Could not load.'} onRetry={onRetry} />;
  }
  return (
    <>
      {error ? <ErrorRetry layout="banner" message={error} onRetry={onRetry} /> : null}
      {children}
    </>
  );
}

/** A bordered workbench column: heading with count, optional add button, body. */
export function EntityColumn({
  heading,
  count,
  addLabel,
  onAdd,
  addDisabled,
  className,
  children,
}: {
  heading: string;
  count: number;
  /** Visible label of the add button; omitted when the operator cannot create. */
  addLabel?: string;
  onAdd?: () => void;
  addDisabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-col gap-2 overflow-y-auto rounded-lg border border-edge p-2',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{`${heading} (${count})`}</p>
        {addLabel && onAdd ? (
          <button
            tabIndex={addDisabled ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={addDisabled}
            onClick={onAdd}
          >
            <PlusIcon className="h-3 w-3" /> {addLabel}
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function EntityList<T extends { id: string; archived?: boolean | undefined }>({
  items,
  selectedId,
  onSelect,
  labelOf,
  empty,
}: {
  items: readonly T[];
  selectedId: string | null;
  onSelect: (item: T) => void;
  labelOf: (item: T) => string;
  empty: string;
}) {
  return (
    <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
      {items.length === 0 ? (
        <li className={cn(consoleChrome.empty, 'py-2 text-[11px]')}>{empty}</li>
      ) : null}
      {items.map((item) => (
        <li key={item.id}>
          <button
            tabIndex={0}
            type="button"
            aria-current={selectedId === item.id ? 'true' : undefined}
            onClick={() => onSelect(item)}
            className={cn(
              'flex w-full min-w-0 items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-panel2',
              selectedId === item.id &&
                'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
              item.archived && 'opacity-50',
            )}
          >
            <span className="min-w-0 truncate" title={labelOf(item)}>
              {labelOf(item)}
            </span>
            <span className="ms-auto shrink-0 font-mono text-[10px] text-ink3">{item.id}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The action row under a structure editor.
 *
 * Editing shows Save (when permitted), the unsaved marker, optional archive
 * toggle and Delete; creating shows Create and Cancel. A validation or write
 * failure is shown here, beside the button that produced it, rather than in the
 * load banner whose Retry re-reads the catalog and cannot fix it.
 */
export function EditorActions({
  mode,
  saving,
  dirty,
  error,
  onSave,
  saveLabel = 'Save',
  archived,
  onArchive,
  onDelete,
  deleteLabel = 'Delete',
  onCreate,
  createLabel = 'Create',
  onCancel,
}: {
  mode: 'edit' | 'create';
  saving: boolean;
  dirty: boolean;
  error?: string | null;
  onSave?: () => void;
  saveLabel?: string;
  archived?: boolean;
  onArchive?: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  onCreate?: () => void;
  createLabel?: string;
  onCancel?: () => void;
}) {
  return (
    <div className="space-y-1.5 border-t border-edge pt-2">
      {error ? (
        <p role="alert" className="text-[11px] text-bad">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5">
        {mode === 'edit' ? (
          <>
            {onSave ? (
              <button
                tabIndex={saving || !dirty ? -1 : 0}
                type="button"
                className={primaryBtnCls}
                disabled={saving || !dirty}
                onClick={onSave}
              >
                <SaveIcon className="h-3 w-3" /> {saveLabel}
              </button>
            ) : null}
            {onArchive ? (
              <button
                tabIndex={saving ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={saving}
                onClick={onArchive}
              >
                {archived ? (
                  <>
                    <ArchiveRestoreIcon className="h-3 w-3" /> Unarchive
                  </>
                ) : (
                  <>
                    <ArchiveIcon className="h-3 w-3" /> Archive
                  </>
                )}
              </button>
            ) : null}
            {onDelete ? (
              <button
                tabIndex={saving ? -1 : 0}
                type="button"
                className={dangerCls}
                disabled={saving}
                onClick={onDelete}
              >
                <Trash2Icon className="h-3 w-3" /> {deleteLabel}
              </button>
            ) : null}
          </>
        ) : (
          <>
            {onCreate ? (
              <button
                tabIndex={saving ? -1 : 0}
                type="button"
                className={primaryBtnCls}
                disabled={saving}
                onClick={onCreate}
              >
                <PlusIcon className="h-3 w-3" /> {createLabel}
              </button>
            ) : null}
            {onCancel ? (
              <button
                tabIndex={saving ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={saving}
                onClick={onCancel}
              >
                Cancel
              </button>
            ) : null}
          </>
        )}
        {dirty ? <UnsavedPill /> : null}
      </div>
    </div>
  );
}

/** Comma-separated ids, trimmed, blanks dropped. */
export function splitIds(raw: string): string[] {
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

/** A blank or unparseable order field, as an integer or undefined. */
export function parseSortOrder(raw: string): number | undefined {
  const trimmed = raw.trim();
  const value = Number(trimmed);
  return trimmed && Number.isFinite(value) ? Math.trunc(value) : undefined;
}
