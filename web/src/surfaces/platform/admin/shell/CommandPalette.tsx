import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftIcon,
  CornerDownLeftIcon,
  KeyboardIcon,
  Loader2Icon,
  LogOutIcon,
  MoonIcon,
  ScrollTextIcon,
  SearchIcon,
  SunIcon,
  XIcon,
} from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { isPlatformOwner, profileCanAccessModule } from '@linearbits/shared/permissions';
import { pagePath } from '@/lib/navigation/appRoute';
import { visibleAdminModules } from './adminRegistry';
import {
  NAVIGATION_DESTINATIONS,
  recordHitPath,
  type Item,
  type SearchHit,
} from './commandPaletteItems';
import { useAuth } from './adminAuth';
import { openAdminKeyboardShortcuts } from './KeyboardShortcutsDialog';
import { useGuardedAction, useGuardedNavigate } from './navigationGuard';
import { useBodyScrollLock, useEscape, useFocusTrap } from './overlays';
import { useTheme } from './useTheme';
import { loadLauncherPreferences } from '@admin/lib/launcherPreferences';
import { resourceIcon } from '@admin/lib/resourceIcons';
import { cn } from '@linearbits/shared/ui/cn';

export { recordHitPath } from './commandPaletteItems';

/**
 * Buttons that "open search" used to dispatch a synthetic ⌘K keydown, which the
 * palette receives as a *toggle* — so clicking Search while the palette was open
 * closed it. This event only ever opens.
 */
/** The record search endpoint ignores shorter queries. */
const MIN_RECORD_QUERY = 3;
const OPEN_EVENT = 'admin:command-palette';
const EMPTY_HITS: SearchHit[] = [];

export function openAdminCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * Global Cmd-K palette: jump to any module or search every table at once.
 * Mount once (in AdminShell). Toggled with ⌘K / Ctrl-K.
 */
export function CommandPalette() {
  const { profile, signOut } = useAuth();
  const navigate = useGuardedNavigate();
  const guardedAction = useGuardedAction();
  const { dark, toggle: toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [retry, setRetry] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const titleId = `command-palette-title-${generatedId}`;
  const listboxId = `command-palette-listbox-${generatedId}`;
  const statusId = `command-palette-status-${generatedId}`;
  const normalizedQuery = query.trim();
  const canSearchRecords = profileCanAccessModule(profile, 'database', 'view');
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEscape(open, close);
  useBodyScrollLock(open);
  // The shared trap takes a selector, not a ref. `[role="combobox"]` is the
  // search input and there is exactly one in this dialog; without it focus would
  // land on the first focusable instead and the palette would open un-typable.
  useFocusTrap(open, dialogRef, { initialFocusSelector: '[role="combobox"]' });

  useEffect(() => {
    if (open) {
      setActive(0);
      return;
    }
    setQuery('');
    setDebouncedQuery('');
  }, [open]);

  useEffect(() => {
    if (!open || !canSearchRecords || normalizedQuery.length < MIN_RECORD_QUERY) {
      setDebouncedQuery('');
      return undefined;
    }
    const t = setTimeout(() => setDebouncedQuery(normalizedQuery), 180);
    return () => clearTimeout(t);
  }, [canSearchRecords, normalizedQuery, open]);

  const searchQuery = useAccountQuery(
    open && canSearchRecords && debouncedQuery.length >= MIN_RECORD_QUERY
      ? accountQuery(
          ['admin', 'command-palette-search', debouncedQuery, retry],
          async (signal) => {
            let res;
            try {
              res = await platformFetchStatus<{ results: SearchHit[] }>(
                `/api/admin/search?q=${encodeURIComponent(debouncedQuery)}`,
                { signal },
              );
            } catch (err) {
              if (signal.aborted) throw err;
              throw new Error('Search could not be completed');
            }
            if (!res.ok) throw new Error(res.error);
            return res.data.results ?? EMPTY_HITS;
          },
          { staleTime: 0 },
        )
      : null,
  );
  const queryReady = open && canSearchRecords && debouncedQuery === normalizedQuery;
  const pendingDebounce =
    open &&
    canSearchRecords &&
    normalizedQuery.length >= MIN_RECORD_QUERY &&
    debouncedQuery !== normalizedQuery;
  const loading = open && canSearchRecords && (pendingDebounce || searchQuery.isFetching);
  const error = queryReady && searchQuery.error ? searchQuery.error.message : null;
  const hits = queryReady ? (searchQuery.data ?? EMPTY_HITS) : EMPTY_HITS;

  const modules = useMemo(() => {
    const q = normalizedQuery.toLowerCase();
    return visibleAdminModules(profile).filter(
      (m) =>
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.group.toLowerCase().includes(q) ||
        m.id.includes(q),
    );
  }, [normalizedQuery, profile]);

  // Read when the palette opens, so a module visited since the last open shows.
  const recentModules = useMemo(() => {
    if (!open || normalizedQuery) return [];
    const visible = visibleAdminModules(profile);
    return loadLauncherPreferences(profile?.id ?? '')
      .recent.map((id) => visible.find((module) => module.id === id))
      .filter((module): module is (typeof visible)[number] => Boolean(module));
  }, [normalizedQuery, open, profile]);

  const commands = useMemo<Extract<Item, { kind: 'command' }>[]>(() => {
    const q = normalizedQuery.toLowerCase();
    const audit = visibleAdminModules(profile).find((module) => module.id === 'audit');
    const all: Extract<Item, { kind: 'command' }>[] = [
      ...(audit
        ? [
            {
              kind: 'command' as const,
              id: 'open-audit',
              title: 'Open audit log',
              description: 'Every audited admin action with its before/after.',
              group: 'Command',
              icon: ScrollTextIcon,
              accent: audit.accent,
              keywords: 'audit history log actions',
              run: () => navigate(`/admin/${audit.path}`),
            },
          ]
        : []),
      {
        kind: 'command',
        id: 'toggle-theme',
        title: 'Toggle theme',
        description: dark ? 'Switch to light mode.' : 'Switch to dark mode.',
        group: 'Command',
        icon: dark ? SunIcon : MoonIcon,
        accent: '#f59e0b',
        keywords: 'theme dark light mode appearance',
        run: toggleTheme,
      },
      {
        kind: 'command',
        id: 'keyboard-shortcuts',
        title: 'Keyboard shortcuts',
        description: 'Every key the console answers to.',
        group: 'Command',
        icon: KeyboardIcon,
        accent: '#64748b',
        keywords: 'keys shortcuts help hotkeys',
        run: openAdminKeyboardShortcuts,
      },
      {
        kind: 'command',
        id: 'back-to-app',
        title: 'Back to LinearBits',
        description: 'Leave the console for the learning app.',
        group: 'Command',
        icon: ArrowLeftIcon,
        accent: '#14b8a6',
        keywords: 'exit leave app learn home',
        run: () => navigate(pagePath('learn')),
      },
      {
        kind: 'command',
        id: 'sign-out',
        title: 'Sign out',
        description: 'End this session.',
        group: 'Command',
        icon: LogOutIcon,
        accent: '#ef4444',
        keywords: 'logout log out sign out',
        run: () => guardedAction(() => void signOut?.()),
      },
    ];
    return all.filter(
      (command) =>
        !q ||
        command.title.toLowerCase().includes(q) ||
        command.keywords.includes(q) ||
        command.id.includes(q),
    );
  }, [dark, guardedAction, navigate, normalizedQuery, profile, signOut, toggleTheme]);

  const destinations = useMemo(() => {
    const q = normalizedQuery.toLowerCase();
    return NAVIGATION_DESTINATIONS.filter(
      (item) =>
        (!item.fullAdminOnly || isPlatformOwner(profile)) &&
        (!q ||
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.id.includes(q)),
    );
  }, [normalizedQuery, profile]);

  const items = useMemo<Item[]>(
    () => [
      ...destinations,
      ...recentModules.map((m) => ({
        kind: 'module' as const,
        id: m.id,
        title: m.title,
        description: m.description,
        group: 'Recent',
        path: m.path,
        icon: m.icon,
        accent: m.accent,
      })),
      ...commands,
      ...modules.map((m) => ({
        kind: 'module' as const,
        id: m.id,
        title: m.title,
        description: m.description,
        group: m.group,
        path: m.path,
        icon: m.icon,
        accent: m.accent,
      })),
      ...hits.map((hit) => ({ kind: 'record' as const, hit })),
    ],
    [destinations, recentModules, commands, modules, hits],
  );

  useEffect(() => {
    setActive((a) => Math.min(a, Math.max(0, items.length - 1)));
  }, [items.length]);

  const activeIndex = Math.min(active, Math.max(0, items.length - 1));
  const activeOptionId = items.length > 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  useEffect(() => {
    if (!activeOptionId || typeof document === 'undefined') return;
    document.getElementById(activeOptionId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeOptionId]);

  const activate = (item: Item | undefined) => {
    if (!item) return;
    close();
    if (item.kind === 'destination') navigate(item.path);
    else if (item.kind === 'module') navigate(`/admin/${item.path}`);
    else if (item.kind === 'command') item.run();
    else navigate(recordHitPath(profile, item.hit));
  };

  const statusMessage = loading
    ? `Searching records for ${normalizedQuery}`
    : error
      ? `Record search failed: ${error}`
      : normalizedQuery.length >= MIN_RECORD_QUERY
        ? `${items.length} ${items.length === 1 ? 'result' : 'results'} available`
        : `${items.length} ${items.length === 1 ? 'command' : 'commands'} available`;

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="admin-dialog-scrim fixed inset-0 z-[90] flex items-start justify-center bg-[color:color-mix(in_srgb,var(--bg)_70%,transparent)] p-2 pt-[4dvh] backdrop-blur-sm sm:p-4 sm:pt-[12dvh]"
      onPointerDown={close}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          // The list keys belong to the search field. Handled for the whole
          // dialog, Enter on the focused Close button opened the highlighted
          // result instead of closing; and Enter that commits an IME
          // composition is not a choice of result either.
          if (e.target instanceof HTMLButtonElement || e.nativeEvent.isComposing) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (items.length > 0) setActive((a) => (a + 1) % items.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (items.length > 0) setActive((a) => (a - 1 + items.length) % items.length);
          } else if (e.key === 'Home') {
            e.preventDefault();
            setActive(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            setActive(Math.max(0, items.length - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            activate(items[activeIndex]);
          }
        }}
        className="admin-dialog flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius)] sm:max-h-[76dvh] border border-border-overlay bg-overlay text-ink shadow-xl outline-none"
      >
        <h2 id={titleId} className="sr-only">
          Command palette
        </h2>
        <div className="flex items-center gap-2 border-b border-border-default pe-1.5 ps-3">
          <SearchIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-foreground-lighter" />
          <input
            ref={searchRef}
            role="combobox"
            aria-label="Search admin"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-describedby={statusId}
            aria-expanded="true"
            aria-activedescendant={activeOptionId}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder={
              canSearchRecords
                ? 'Jump to a page or module, or search every table…'
                : 'Jump to an available page or module…'
            }
            className="min-w-0 flex-1 bg-transparent py-3 text-base sm:text-sm text-ink outline-none placeholder:text-foreground-lighter"
          />
          {query ? (
            <button
              tabIndex={0}
              type="button"
              className="shrink-0 rounded-[var(--radius)] px-2 py-1.5 text-xs text-foreground-light hover:bg-surface-200 hover:text-ink focus-visible:outline-accent"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setActive(0);
                searchRef.current?.focus();
              }}
            >
              Clear
            </button>
          ) : null}
          {loading ? (
            <Loader2Icon aria-hidden="true" className="h-4 w-4 animate-spin text-accent" />
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={close}
            aria-label="Close command palette"
            className="grid size-8 shrink-0 place-items-center rounded-[var(--radius)] text-foreground-lighter transition-colors hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <XIcon aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <p id={statusId} role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {statusMessage}
        </p>
        {error ? (
          <div className="border-b border-border-destructive bg-badbg/35 px-3 py-1.5 text-xs text-bad">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
                <span className="font-semibold">Record search unavailable.</span> {error}
              </div>
              <button
                tabIndex={0}
                type="button"
                className="rounded-[var(--radius)] border border-border-control bg-control px-2.5 py-1 text-xs text-ink hover:border-border-control-hover hover:bg-surface-200 focus-visible:outline-accent"
                onClick={() => {
                  setRetry((v) => v + 1);
                  searchRef.current?.focus();
                }}
              >
                Retry search
              </button>
            </div>
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          <ul id={listboxId} role="listbox" aria-label="Command results" aria-busy={loading}>
            {items.map((item, i) => {
              const isActive = i === activeIndex;
              const optionId = `${listboxId}-option-${i}`;
              if (item.kind !== 'record') {
                const Icon = item.icon;
                return (
                  <li
                    id={optionId}
                    role="option"
                    aria-selected={isActive}
                    key={`${item.kind}:${item.group}:${item.id}`}
                    onPointerMove={(event) => {
                      if (event.pointerType === 'mouse') setActive(i);
                    }}
                    onClick={() => activate(item)}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius)] px-2 py-1.5 sm:min-h-9 text-left transition-colors',
                      isActive
                        ? 'bg-selection text-ink shadow-[inset_2px_0_var(--brand-default,var(--accent))]'
                        : 'text-foreground-light hover:bg-surface-200/70',
                    )}
                  >
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-[var(--radius)] border border-border-muted"
                      style={{ backgroundColor: `${item.accent}1a`, color: item.accent }}
                    >
                      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium [overflow-wrap:anywhere]">
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          'block text-[11px] text-foreground-lighter [overflow-wrap:anywhere]',
                          !isActive && 'line-clamp-1',
                        )}
                      >
                        {item.description}
                      </span>
                    </span>
                    <span className="max-w-[28%] shrink-0 text-right heading-meta text-[10px] text-foreground-lighter [overflow-wrap:anywhere]">
                      {item.group}
                    </span>
                    {isActive ? (
                      <CornerDownLeftIcon
                        aria-hidden="true"
                        className="hidden size-3.5 shrink-0 text-accent sm:block"
                      />
                    ) : null}
                  </li>
                );
              }
              const Icon = resourceIcon(item.hit.icon);
              return (
                <li
                  id={optionId}
                  role="option"
                  aria-selected={isActive}
                  key={`r:${item.hit.resource}:${item.hit.id}`}
                  onPointerMove={(event) => {
                    if (event.pointerType === 'mouse') setActive(i);
                  }}
                  onClick={() => activate(item)}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius)] px-2 py-1.5 sm:min-h-9 text-left text-sm transition-colors',
                    isActive
                      ? 'bg-selection text-ink shadow-[inset_2px_0_var(--brand-default,var(--accent))]'
                      : 'text-foreground-light hover:bg-surface-200/70',
                  )}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius)] border border-border-default bg-surface-100 text-foreground-lighter">
                    <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                    {item.hit.label}
                  </span>
                  <span className="max-w-[28%] shrink-0 text-right heading-meta text-[10px] text-foreground-lighter [overflow-wrap:anywhere]">
                    {item.hit.resourceLabel}
                  </span>
                  {isActive ? (
                    <CornerDownLeftIcon
                      aria-hidden="true"
                      className="hidden size-3.5 shrink-0 text-accent sm:block"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {items.length === 0 && !error ? (
            <p className="px-3 py-6 text-center text-xs text-foreground-lighter">
              {!canSearchRecords
                ? 'No matching pages or modules.'
                : loading
                  ? 'Searching all admin records…'
                  : normalizedQuery.length < MIN_RECORD_QUERY
                    ? `Type at least ${MIN_RECORD_QUERY} characters to search records.`
                    : 'No matching pages, modules, or records.'}
            </p>
          ) : null}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted bg-surface-75 px-3 py-2 text-[11px] text-foreground-lighter">
          <span className="tabular-nums">
            {normalizedQuery
              ? loading
                ? 'Searching…'
                : items.length
                  ? `${activeIndex + 1} of ${items.length}`
                  : error
                    ? 'Search interrupted'
                    : '0 results'
              : canSearchRecords
                ? 'Search pages, modules, and records'
                : 'Search available modules'}
          </span>
          <span className="hidden items-center gap-3 sm:flex" aria-hidden="true">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border-default bg-surface-100 px-1 py-px font-mono text-[10px] text-foreground-light">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border-default bg-surface-100 px-1 py-px font-mono text-[10px] text-foreground-light">
                ↵
              </kbd>
              Open
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border-default bg-surface-100 px-1 py-px font-mono text-[10px] text-foreground-light">
                Esc
              </kbd>
              Close
            </span>
          </span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
