import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Loader2Icon,
  RefreshCwIcon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

// `w-full` is part of the token: a select or input left at its intrinsic width
// sat as a stub next to a full-width sibling in every filter panel in the
// console. Callers that want a narrow control override it (`cn(inputCls, 'w-20')`).
//
// One density for every control: 32px tall (`min-h-8`), 12px text, an 8px
// radius and a visible focus ring. Buttons hold `min-h-8` as a floor so a
// wrapped label still grows rather than clipping.
export const inputCls =
  'w-full min-w-0 rounded-[var(--radius)] border border-border-control bg-field px-2.5 py-1.5 text-xs text-ink outline-none transition placeholder:text-foreground-lighter hover:border-border-control-hover focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60';
export const btnCls =
  'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[var(--radius)] border border-border-control bg-control px-2.5 py-1 text-xs font-medium text-ink transition hover:border-border-control-hover hover:bg-surface-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50';
export const primaryBtnCls =
  'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[var(--radius)] border border-border-brand bg-primary-solid px-2.5 py-1 text-xs font-medium text-primary-solid-foreground transition hover:bg-primary-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-100 disabled:cursor-not-allowed disabled:opacity-50';
export const dangerCls =
  'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[var(--radius)] border border-border-destructive bg-badbg/50 px-2.5 py-1 text-xs font-medium text-bad transition hover:bg-badbg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bad/40 disabled:cursor-not-allowed disabled:opacity-50';

export function Field({
  label,
  children,
  className,
  hint,
  error,
  required = false,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  hint?: string;
  error?: string;
  required?: boolean;
}) {
  const descriptionId = useId();
  const describedChildren = Children.map(children, (child) => {
    if (
      !isValidElement<{
        'aria-describedby'?: string;
        'aria-invalid'?: boolean;
        'aria-required'?: boolean;
        required?: boolean;
      }>(child) ||
      typeof child.type !== 'string' ||
      !['input', 'select', 'textarea'].includes(child.type)
    ) {
      return child;
    }
    const currentDescription = child.props['aria-describedby'];
    const ariaDescribedBy =
      hint || error
        ? [currentDescription, descriptionId].filter(Boolean).join(' ')
        : currentDescription;
    return cloneElement(child, {
      ...(ariaDescribedBy ? { 'aria-describedby': ariaDescribedBy } : {}),
      ...(error ? { 'aria-invalid': true } : {}),
      ...(required ? { 'aria-required': true, required: true } : {}),
    });
  });
  return (
    // The hint/error is a sibling of the `<label>`, not a child of it. An
    // implicit label names the control with its whole text content, so a hint
    // inside it became part of the control's name — and `aria-describedby`
    // then read the very same node out a second time as its description.
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <label className="flex min-w-0 flex-col gap-1">
        <span
          className={cn(
            'text-[11px] font-medium text-foreground-light',
            required && 'admin-field-label--required',
          )}
        >
          {label}
        </span>
        {/* Block, not inline: an inline wrapper gives `w-full` on the control
            nothing to resolve against, so the control kept its intrinsic width. */}
        <span className="block min-w-0">{describedChildren}</span>
      </label>
      {hint || error ? (
        <span
          id={descriptionId}
          role={error ? 'alert' : undefined}
          className={cn('text-[11px]', error ? 'text-bad' : 'text-ink3')}
        >
          {error || hint}
        </span>
      ) : null}
    </div>
  );
}

export function ActionBar({
  saving,
  archived,
  dirty,
  onSave,
  onArchive,
  onDelete,
}: {
  saving: boolean;
  archived: boolean;
  /**
   * Whether the form holds unsaved edits. Omitted by callers that track no
   * draft state — Save then stays enabled, as it was before the prop existed.
   */
  dirty?: boolean;
  onSave?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
}) {
  if (!onSave && !onArchive && !onDelete) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-border-default pt-2.5">
      {onSave ? (
        <button
          tabIndex={saving || dirty === false ? -1 : 0}
          type="button"
          className={primaryBtnCls}
          disabled={saving || dirty === false}
          onClick={onSave}
        >
          {saving ? (
            <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <SaveIcon className="h-3.5 w-3.5" />
          )}
          Save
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
              <ArchiveRestoreIcon className="h-3.5 w-3.5" /> Unarchive
            </>
          ) : (
            <>
              <ArchiveIcon className="h-3.5 w-3.5" /> Archive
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
          <Trash2Icon className="h-3.5 w-3.5" /> Delete
        </button>
      ) : null}
      {dirty ? <UnsavedPill /> : null}
    </div>
  );
}

/**
 * The console's one "this form holds edits" marker.
 *
 * `ActionBar` renders it from `dirty`; the Save rows that cannot adopt ActionBar
 * — they label Save per-entity and archive from elsewhere — import it directly,
 * so every unsaved marker in the back office is the same object.
 */
export function UnsavedPill({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[4px] border border-border-warning bg-warnbg/50 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-warn',
        className,
      )}
    >
      Unsaved changes
    </span>
  );
}

/**
 * Prev/Next over a zero-based `page` of `total` rows. Both buttons hold while
 * `disabled` (a list mid-load); `children` sits between them.
 */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
  disabled = false,
  previous = 'Prev',
  next = 'Next',
  previousName,
  nextName,
  className = 'flex gap-1.5',
  children,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  disabled?: boolean;
  previous?: ReactNode;
  next?: ReactNode;
  /** Accessible names for icon-only labels. */
  previousName?: string;
  nextName?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={className}>
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        disabled={disabled || page === 0}
        onClick={() => onPage(page - 1)}
        aria-label={previousName}
      >
        {previous}
      </button>
      {children}
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        disabled={disabled || (page + 1) * pageSize >= total}
        onClick={() => onPage(page + 1)}
        aria-label={nextName}
      >
        {next}
      </button>
    </div>
  );
}

/** The console's inline loading status: a spinner and what is loading. */
export function LoadingLine({
  children,
  as: Tag = 'div',
}: {
  children: ReactNode;
  as?: 'div' | 'p';
}) {
  return (
    <Tag role="status" className="flex items-center gap-2 text-xs text-ink3">
      <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> {children}
    </Tag>
  );
}

/**
 * A failed load and its Retry. `stack` puts the message above the button;
 * `banner` is the boxed strip the content panels show above their lists.
 */
export function ErrorRetry({
  message,
  onRetry,
  layout = 'stack',
}: {
  message: ReactNode;
  onRetry: () => void;
  layout?: 'stack' | 'banner';
}) {
  if (layout === 'banner') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border-destructive bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-xs text-bad"
      >
        <span>{message}</span>
        <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
          <RefreshCwIcon className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }
  return (
    <div role="alert" className="space-y-2">
      <p className="text-xs text-bad">{message}</p>
      <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
        <RefreshCwIcon className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}

export function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/** Attach to the element(s) a form owns so ⌘S can be routed by focus. */
export type AdminSaveScopeRef = (element: HTMLElement | null) => void;

type SaveRegistration = { save: () => void; elements: Set<HTMLElement> };

interface AdminFormUiState {
  saveRegistrations: SaveRegistration[];
  saveListener: ((event: KeyboardEvent) => void) | null;
  unsavedChangeOwners: Map<string, number>;
}

const ADMIN_FORM_UI_TOKEN = createRuntimeToken<AdminFormUiState>('admin/formUi');

function formUiState(runtime: AppRuntime): AdminFormUiState {
  return runtime.get(ADMIN_FORM_UI_TOKEN, (rt) => {
    const state: AdminFormUiState = {
      saveRegistrations: [],
      saveListener: null,
      unsavedChangeOwners: new Map(),
    };
    rt.onAccountReset(() => {
      state.unsavedChangeOwners.clear();
      if (state.saveListener) {
        window.removeEventListener('keydown', state.saveListener);
        state.saveListener = null;
      }
      state.saveRegistrations.length = 0;
    });
    return state;
  });
}

function ownsFocus(registration: SaveRegistration, active: Element | null): boolean {
  if (!active) return false;
  for (const element of registration.elements) {
    // A ref callback fires with null on unmount without naming the node it
    // dropped, so detached scopes are swept here instead.
    if (!element.isConnected) registration.elements.delete(element);
    else if (element.contains(active)) return true;
  }
  return false;
}

function dispatchSaveShortcut(state: AdminFormUiState, event: KeyboardEvent) {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return;
  const active = document.activeElement;
  const owner =
    [...state.saveRegistrations]
      .reverse()
      .find((registration) => ownsFocus(registration, active)) ??
    state.saveRegistrations[state.saveRegistrations.length - 1];
  if (!owner) return;
  event.preventDefault();
  owner.save();
}

/**
 * ⌘S for one form. Callers register against a single shared listener rather
 * than adding their own: a console can hold two dirty forms at once (the item
 * editor and the free-set picker in Content Studio), and per-caller listeners
 * meant one press fired every save — committing a panel the operator was not
 * looking at.
 *
 * The form holding focus wins. Attach the returned ref to the form's container
 * to take part; a caller that ignores it falls back to the most recently
 * enabled registration, which is only ever consulted when focus sits outside
 * every registered form.
 */
export function useAdminSaveShortcut(onSave: () => void, enabled: boolean): AdminSaveScopeRef {
  const runtime = useAppRuntime();
  const saveRef = useRef(onSave);
  const elementsRef = useRef<Set<HTMLElement> | null>(null);
  elementsRef.current ??= new Set();
  const elements = elementsRef.current;
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);
  useEffect(() => {
    if (!enabled) return;
    const state = formUiState(runtime);
    const registration: SaveRegistration = { save: () => saveRef.current(), elements };
    state.saveRegistrations.push(registration);
    if (!state.saveListener) {
      state.saveListener = (event) => dispatchSaveShortcut(state, event);
      window.addEventListener('keydown', state.saveListener);
    }
    return () => {
      const index = state.saveRegistrations.indexOf(registration);
      if (index >= 0) state.saveRegistrations.splice(index, 1);
      if (state.saveRegistrations.length === 0 && state.saveListener) {
        window.removeEventListener('keydown', state.saveListener);
        state.saveListener = null;
      }
    };
  }, [elements, enabled, runtime]);
  return useCallback(
    (element: HTMLElement | null) => {
      if (element) elements.add(element);
    },
    [elements],
  );
}

/**
 * Dirty owners, counted per console channel. The key matters: a layout change
 * can only discard the edits of a panel it is about to unmount, and the console
 * used to confirm against a single process-wide counter — so editing a
 * workbench-level model prompted when an unrelated panel was collapsed.
 * An owner that names no channel is module-level state that outlives every
 * panel, and is therefore never at risk from a layout change.
 */
const MODULE_LEVEL_OWNER = '';

const AdminPanelKindContext = createContext<string | undefined>(undefined);

/**
 * Scopes the dirty owners registered anywhere inside a console panel to that
 * panel's channel, so a panel editor is protected without every module having
 * to name its own channel at the `useUnsavedChangesWarning` call site. A model
 * hoisted above the panel tree sees no provider and stays module-level.
 */
export function AdminPanelKindProvider({ kind, children }: { kind: string; children: ReactNode }) {
  return <AdminPanelKindContext.Provider value={kind}>{children}</AdminPanelKindContext.Provider>;
}

export function hasAdminUnsavedChanges(runtime: AppRuntime) {
  return formUiState(runtime).unsavedChangeOwners.size > 0;
}

/** Which of `kinds` currently own unsaved edits, in the order given. */
export function dirtyAdminPanelKinds(runtime: AppRuntime, kinds: Iterable<string>): string[] {
  const { unsavedChangeOwners } = formUiState(runtime);
  return [...kinds].filter((kind) => unsavedChangeOwners.has(kind));
}

export function useUnsavedChangesWarning(dirty: boolean, panelKind?: string) {
  const runtime = useAppRuntime();
  const owningPanelKind = useContext(AdminPanelKindContext);
  const key = panelKind ?? owningPanelKind ?? MODULE_LEVEL_OWNER;
  useEffect(() => {
    if (!dirty) return;
    const { unsavedChangeOwners } = formUiState(runtime);
    unsavedChangeOwners.set(key, (unsavedChangeOwners.get(key) ?? 0) + 1);
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      const remaining = (unsavedChangeOwners.get(key) ?? 1) - 1;
      if (remaining > 0) unsavedChangeOwners.set(key, remaining);
      else unsavedChangeOwners.delete(key);
      window.removeEventListener('beforeunload', handler);
    };
  }, [dirty, key, runtime]);
}
