import {
  useCallback,
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  BarChart3Icon,
  CloudOffIcon,
  EyeOffIcon,
  SearchIcon,
  SearchXIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ModuleHue } from '../../hues';
import {
  announce,
  Btn,
  chromeText,
  cn,
  EmptyState,
  focusRing,
  INPUT_CLS,
  MiniBarHistogramSvg,
  RADIUS_CTRL,
} from './base';
import { usePageKitHost, usePagePrefs } from './pagePrefs';
import {
  firstControl,
  focusLost,
  HEADING_CONTROL,
  rescueFocus,
  type FocusTarget,
} from './focusRescue';
import { usePageKeys } from './pageKeys';

/**
 * Small pieces the hub and report screens share: the KPI row, a door to
 * another screen, a load failure with retry, a filtered-empty state, and a
 * search box.
 */

/**
 * The headline tiles on top of a hub or report (`StatTile` children). The
 * viewer can hide every summary row from the view options (Shift K); a hidden
 * row leaves a one-line way to bring them back.
 */
export function KpiRow({
  label,
  children,
  className,
  busy = false,
  live = false,
  essential = false,
  id,
  ref,
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  /** The figures are being fetched again (aria-busy). */
  readonly busy?: boolean | undefined;
  /** Announce changes politely (a live preview row). */
  readonly live?: boolean | undefined;
  /** The figures are the screen's content (an end-of-day report): the summary-tiles toggle leaves them. */
  readonly essential?: boolean | undefined;
  readonly id?: string | undefined;
  /**
   * The row (`tabIndex={-1}`, with the focus ring), so a page can move focus
   * onto the figures after an action.
   */
  readonly ref?: Ref<HTMLDListElement> | undefined;
}) {
  const { prefs } = usePageKitHost();
  const showKpis = usePagePrefs().showKpis || essential;
  const rowRef = useRef<HTMLDListElement>(null);
  const attachRow = useCallback(
    (node: HTMLDListElement | null) => {
      rowRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  const focusRow = useRef(false);
  useEffect(() => {
    if (!showKpis || !focusRow.current) return;
    focusRow.current = false;
    rowRef.current?.focus();
  }, [showKpis]);
  if (!showKpis) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          focusRow.current = true;
          prefs.setFlag('showKpis', true);
        }}
        className={cn(
          focusRing,
          RADIUS_CTRL,
          chromeText.xs,
          'erp-kpis-hidden inline-flex items-center gap-2 self-start border border-dashed border-edge2 bg-panel2/40 px-2.5 py-1 text-ink3 hover:border-[var(--eh-line)] hover:text-ink pointer-coarse:min-h-11',
        )}
      >
        <BarChart3Icon aria-hidden="true" className="size-3.5 text-[var(--eh-ink)]" />
        <span>Show {label.toLowerCase()}</span>
        <MiniBarHistogramSvg values={[3, 6, 4, 8, 7]} width={32} height={11} tone="accent" />
        <kbd aria-hidden="true" className="erp-kbd text-[12px]">
          Shift K
        </kbd>
      </button>
    );
  }
  return (
    <div className="group/kpis relative">
      {!essential && (
        <div
          data-print="hide"
          className="mb-1 flex min-w-0 items-center justify-between gap-2 md:pointer-fine:contents"
        >
          <span
            aria-hidden="true"
            className={cn(chromeText.xs, 'truncate font-medium text-ink2 md:pointer-fine:hidden')}
          >
            {label}
          </span>
          <button
            tabIndex={0}
            type="button"
            onClick={() => prefs.setFlag('showKpis', false)}
            aria-label={`Hide ${label.toLowerCase()}`}
            title={`Hide ${label.toLowerCase()} (Shift K)`}
            className={cn(
              focusRing,
              'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-edge bg-panel px-2.5 py-0.5 text-[12px] font-medium text-ink3 shadow-xs transition-opacity hover:border-[var(--eh-line)] hover:text-ink',
              'md:pointer-fine:absolute md:pointer-fine:-top-2 md:pointer-fine:end-1.5 md:pointer-fine:z-10 md:pointer-fine:min-h-0 md:pointer-fine:px-1.5 md:pointer-fine:opacity-0 group-hover/kpis:opacity-100 focus-visible:opacity-100',
            )}
          >
            <EyeOffIcon aria-hidden="true" className="size-2.5" />
            <span>Hide</span>
          </button>
        </div>
      )}
      <dl
        ref={attachRow}
        id={id}
        tabIndex={-1}
        aria-label={label}
        aria-busy={busy || undefined}
        aria-live={live ? 'polite' : undefined}
        className={cn(
          focusRing,
          'erp-kpis m-0 grid grid-cols-2 gap-[var(--erp-gap,0.375rem)] sm:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]',
          className,
        )}
      >
        {children}
      </dl>
    </div>
  );
}

/** A card linking to another screen: hued icon, title, one line of context. */
export function HubLink({
  to,
  icon: Icon,
  title,
  hint,
  meta,
  hue,
}: {
  readonly to: string;
  readonly icon: LucideIcon;
  readonly title: string;
  readonly hint?: string | undefined;
  /** A short figure on the right (a count). */
  readonly meta?: string | undefined;
  readonly hue?: ModuleHue | undefined;
}) {
  return (
    <Link
      to={to}
      data-erp-hue={hue}
      className="erp-card group flex h-full min-w-0 items-center gap-3 border px-3 py-2.5 active:scale-[0.99]"
    >
      <span
        aria-hidden="true"
        className="erp-chip size-8 transition-[border-color,color,background-color] duration-150 group-hover:border-[var(--eh-line)] group-hover:bg-[var(--eh-soft)] group-hover:text-[var(--eh-ink)]"
      >
        <Icon className="size-4" strokeWidth={1.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            chromeText.sm,
            'block wrap-anywhere font-medium tracking-[-0.01em] text-ink',
          )}
        >
          {title}
        </span>
        {hint && (
          <span className={cn(chromeText.xs, 'line-clamp-2 block wrap-anywhere text-ink3')}>
            {hint}
          </span>
        )}
      </span>
      {meta && (
        <span
          className={cn(
            chromeText.xs,
            'shrink-0 rounded-full border border-border-muted bg-surface-75/80 px-2 py-0.5 font-mono font-medium text-[var(--eh-ink)] tabular-nums',
          )}
        >
          {meta}
        </span>
      )}
      <ArrowRightIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-ink3 transition-[color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:text-[var(--eh-ink)] group-focus-visible:text-[var(--eh-ink)] motion-reduce:transition-none rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
      />
    </Link>
  );
}

/**
 * A screen or panel that could not load, with a way to try again. `bare`
 * drops the frame inside a section body or inspector; `quiet` makes it a
 * status instead of an alert (not announced on arrival), for a panel whose
 * page already raised the same failure. Leave out `onRetry` when another card
 * on the page already retries the same read, so one failure shows one retry.
 */
export function LoadFailed({
  title,
  error,
  hint,
  onRetry,
  retryLabel = 'Try again',
  action,
  bare = false,
  quiet = false,
  className,
}: {
  readonly title: string;
  readonly error?: string | null | undefined;
  /** Shown when there is no error message (a render failure, reassurance). */
  readonly hint?: string | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly retryLabel?: string | undefined;
  /** A second way out beside the retry ("Back to workflows"). */
  readonly action?: ReactNode;
  readonly bare?: boolean | undefined;
  readonly quiet?: boolean | undefined;
  readonly className?: string | undefined;
}) {
  const detail = error || hint;
  return (
    <div
      role={quiet ? 'status' : 'alert'}
      className={cn(
        'min-w-0 overflow-hidden wrap-anywhere',
        !bare && 'rounded-[var(--radius)] border border-edge bg-panel',
        className,
      )}
    >
      <div className="flex items-center gap-2.5 px-3.5 py-2.5">
        <span className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-warn text-[var(--warn-contrast)]">
          <CloudOffIcon aria-hidden="true" className="size-3" strokeWidth={2} />
        </span>
        <p className="m-0 min-w-0 text-xs font-semibold text-ink">{title}</p>
      </div>
      {error ? (
        <div className="border-y border-warn/35 bg-warnbg px-3.5 py-2.5 text-warn">
          <pre className="m-0 max-h-28 overflow-auto font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
            {error}
          </pre>
        </div>
      ) : detail ? (
        <p className="m-0 px-3.5 pb-2.5 text-xs leading-relaxed text-ink2">{detail}</p>
      ) : null}
      {(onRetry || action) && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-2 px-3.5 py-2',
            !bare && 'border-t border-edge bg-surface-75',
          )}
        >
          {onRetry && (
            <Btn variant="ghost" size="xs" onClick={onRetry}>
              {retryLabel}
            </Btn>
          )}
          {action}
        </div>
      )}
    </div>
  );
}

interface NoMatchesOptions {
  /** The search text, quoted in the title when there is one. */
  readonly query?: string | undefined;
  /** Clears the search and every filter. */
  readonly onClear: () => void;
  readonly clearLabel?: string | undefined;
  /** Replaces "No matches" / "No matches for “q”" (a filter-specific or translated title). */
  readonly title?: string | undefined;
  /** Replaces "Try fewer filters or a different search." */
  readonly hint?: string | undefined;
  /** Replaces the crossed-out search icon. */
  readonly icon?: ReactNode;
  /** A second way out beside Clear ("Ask a question", "Show all services"). */
  readonly action?: ReactNode;
  /**
   * Where focus goes once Clear has removed this block: an element, a ref, a
   * function, or a CSS selector (looked up nearest first). By default the
   * nearest search box that remains, else the nearest section heading, else
   * the first control around the block (the first row now shown).
   */
  readonly focusAfterClear?: FocusTarget | string;
}

const SEARCH_BOX = 'input[type="search"]:not(:disabled),[role="searchbox"]';

function scopesOf(node: Element | null): readonly Element[] {
  const scopes: Element[] = [];
  for (let at = node?.parentElement; at && at !== document.body; at = at.parentElement) {
    scopes.push(at);
    if (at.matches('main,[role="main"],[role="dialog"],[role="alertdialog"]')) break;
  }
  return scopes;
}

function nearestMatch(scopes: readonly Element[], selector: string): HTMLElement | null {
  for (const scope of scopes) {
    const match = scope.isConnected ? scope.querySelector<HTMLElement>(selector) : null;
    if (match) return match;
  }
  return document.querySelector<HTMLElement>(selector);
}

/** The nearest search box, else section heading, else first control that remains. */
function defaultLanding(scopes: readonly Element[]): HTMLElement | null {
  const live = scopes.filter((scope) => scope.isConnected);
  for (const scope of live) {
    const found =
      scope.querySelector<HTMLElement>(SEARCH_BOX) ??
      scope.querySelector<HTMLElement>(HEADING_CONTROL);
    if (found) return found;
  }
  const nearest = live[0];
  return nearest ? firstControl(nearest) : null;
}

/** The Clear button of a filtered-empty block; rescues focus when the block unmounts. */
function ClearAction({
  label,
  onClear,
  focusAfterClear,
}: {
  readonly label: string;
  readonly onClear: () => void;
  readonly focusAfterClear: FocusTarget | string | undefined;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const cleared = useRef<readonly Element[] | null>(null);
  const after = useRef(focusAfterClear);
  after.current = focusAfterClear;
  useEffect(
    () => () => {
      const scopes = cleared.current;
      cleared.current = null;
      if (!scopes || !focusLost()) return;
      const target = after.current;
      if (typeof target === 'string') {
        const match = nearestMatch(scopes, target);
        if (match) {
          match.focus();
          return;
        }
      } else if (target !== undefined && rescueFocus(target)) {
        return;
      }
      defaultLanding(scopes)?.focus();
    },
    [],
  );
  return (
    <Btn
      ref={ref}
      variant="ghost"
      onClick={() => {
        cleared.current = scopesOf(ref.current);
        onClear();
      }}
      onBlur={(event) => {
        if (event.relatedTarget) cleared.current = null;
      }}
    >
      {label}
    </Btn>
  );
}

/**
 * The filtered-empty state as `DataTable`'s `empty` prop: "No matches" with a
 * way to clear the search and filters. The first-run empty state (nothing
 * created yet, with its create action) is a different message.
 */
export function noMatchesEmpty({
  query,
  onClear,
  clearLabel = 'Clear filters',
  title,
  hint = 'Try fewer filters or a different search.',
  icon = <SearchXIcon />,
  action,
  focusAfterClear,
}: NoMatchesOptions): {
  readonly icon: ReactNode;
  readonly title: string;
  readonly hint: string;
  readonly action: ReactNode;
} {
  const shown = query?.trim();
  const clear = (
    <ClearAction label={clearLabel} onClear={onClear} focusAfterClear={focusAfterClear} />
  );
  return {
    icon,
    title: title ?? (shown ? `No matches for “${shown}”` : 'No matches'),
    hint,
    action: action ? (
      <span className="inline-flex flex-wrap items-center justify-center gap-2">
        {clear}
        {action}
      </span>
    ) : (
      clear
    ),
  };
}

/**
 * A search or filter that left nothing to show, with a way back ("Clear
 * filters"). Announces its title politely through `announce()` when it
 * appears and when the query changes. A list that already keeps a live
 * result count uses `noMatchesEmpty` instead, so the outcome is not read
 * twice. `bare` drops the frame inside a section body.
 */
export function NoMatches({
  bare = false,
  className,
  ...options
}: NoMatchesOptions & {
  readonly bare?: boolean | undefined;
  readonly className?: string | undefined;
}) {
  const empty = noMatchesEmpty(options);
  useEffect(() => {
    announce(empty.title);
  }, [empty.title]);
  return (
    <div
      className={cn(
        !bare && 'rounded-[var(--radius)] border border-dashed border-edge2 bg-panel',
        className,
      )}
    >
      <EmptyState
        className={bare ? 'py-6' : 'py-8'}
        icon={empty.icon}
        title={empty.title}
        hint={empty.hint}
        action={empty.action}
      />
    </div>
  );
}

type SearchInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'type'
  | 'className'
  | 'size'
  | 'placeholder'
  | 'aria-label'
  | 'children'
  | 'dangerouslySetInnerHTML'
>;

/**
 * A search input with its icon and an accessible name. `slashFocus` makes `/`
 * jump to it from anywhere on the page (one per page: the main search). Other
 * input attributes pass through (an id, `onKeyDown`, combobox ARIA, `data-*`).
 * Off paper, except inside an `PageToolbar print="params"`, where a box with
 * text prints as a report parameter: `Label: “text”` (`printLabel` replaces
 * the label there).
 */
export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  className,
  inputRef,
  slashFocus = false,
  size = 'md',
  onClear,
  clearLabel = 'Clear search',
  printLabel,
  ...inputProps
}: SearchInputProps & {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly placeholder?: string | undefined;
  readonly className?: string | undefined;
  readonly inputRef?: Ref<HTMLInputElement> | undefined;
  readonly slashFocus?: boolean | undefined;
  /** `lg` for a hero search at the top of a help or catalogue screen. */
  readonly size?: 'md' | 'lg' | undefined;
  /** Shows a clear button while there is text. */
  readonly onClear?: (() => void) | undefined;
  readonly clearLabel?: string | undefined;
  /** Names the search on paper ("Search"), where the label would read awkwardly. */
  readonly printLabel?: string | undefined;
}) {
  const ownRef = useRef<HTMLInputElement | null>(null);
  usePageKeys(slashFocus ? { '/': () => ownRef.current?.focus() } : NO_KEYS);
  const setRef = (node: HTMLInputElement | null) => {
    ownRef.current = node;
    if (typeof inputRef === 'function') inputRef(node);
    else if (inputRef) inputRef.current = node;
  };
  const clearable = Boolean(onClear && value);
  const query = value.trim();
  return (
    <div
      data-print={query ? undefined : 'hide'}
      data-print-text={query ? `${printLabel ?? label}: “${query}”` : undefined}
      className={cn('erp-search relative min-w-0', className)}
    >
      <SearchIcon
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-ink3',
          size === 'lg' ? 'size-4' : 'size-3.5',
        )}
      />
      <input
        {...inputProps}
        ref={setRef}
        type="search"
        aria-label={label}
        aria-keyshortcuts={slashFocus ? '/' : inputProps['aria-keyshortcuts']}
        placeholder={placeholder ?? label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          INPUT_CLS,
          size === 'lg' ? 'ps-9 py-2 text-[length:var(--fs,0.875rem)]' : 'ps-8',
          (slashFocus || clearable) && 'pe-8',
          clearable && 'pointer-coarse:pe-10 [&::-webkit-search-cancel-button]:appearance-none',
        )}
      />
      {clearable ? (
        <button
          tabIndex={0}
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            onClear?.();
            ownRef.current?.focus();
          }}
          className={cn(
            focusRing,
            RADIUS_CTRL,
            'absolute end-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center text-ink3 hover:bg-panel2 hover:text-ink pointer-coarse:size-8',
          )}
        >
          <XIcon aria-hidden="true" className="size-3.5" />
        </button>
      ) : (
        slashFocus &&
        !value && (
          <kbd
            aria-hidden="true"
            className="erp-kbd pointer-events-none absolute end-2 top-1/2 -translate-y-1/2"
          >
            /
          </kbd>
        )
      )}
    </div>
  );
}

const NO_KEYS: Readonly<Record<string, () => void>> = {};
