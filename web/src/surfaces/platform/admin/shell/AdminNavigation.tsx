import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { NavLink } from 'react-router-dom';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowLeftIcon,
  CircleHelpIcon,
  ClockIcon,
  GaugeIcon,
  HouseIcon,
  KeyboardIcon,
  PinIcon,
  SearchIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { altShortcutHint } from '@/lib/utils/keyboard';
import {
  SidebarControlMenu,
  SidebarTooltip,
  type SidebarBehavior,
} from '@linearbits/design/ui/SidebarControl';
import {
  SidebarFrame,
  SidebarGroup,
  sidebarRowClass,
  SidebarRowIcon,
  SidebarRowLabel,
} from '@linearbits/design/ui/SidebarFrame';
import { cn } from '@linearbits/shared/ui/cn';
import { ADMIN_MODULE_GROUPS, ADMIN_OVERVIEW_TITLE, adminModules } from './adminRegistry';
import { type AdminEnvironment } from './adminEnvironment';
import { EnvironmentChip } from './AdminHeaderControls';
import { hasAdminUnsavedChanges } from './forms/adminFormUi';
import { openAdminKeyboardShortcuts } from './KeyboardShortcutsDialog';
import { moduleShortcutKey } from './moduleShortcuts';
import { useGuardedNavigate } from './navigationGuard';
import { Popover } from './overlays';

/** Expanded rows already name themselves, so the shortcut hint waits for a resting pointer. */
const SHORTCUT_HINT_DELAY_MS = 1000;

export type AdminNavigationProps = {
  role: string;
  visibleModules: typeof adminModules;
  pinnedModules: typeof adminModules;
  recentModules?: typeof adminModules;
  environment: AdminEnvironment;
  headerSlot?: React.ReactNode;
  onNavigate?: () => void;
  onClose?: () => void;
  onOpenShortcuts?: () => void;
  /** Both copies of the nav are mounted at once, so their headings need distinct ids. */
  idPrefix: string;
  /** Icon-only rail (desktop sidebar collapsed). */
  rail?: boolean;
  /** Show instant right-side tooltips only when locked collapsed (avoid 120ms hover-expand flicker). */
  showTooltips?: boolean;
  /** Persisted 3-mode desktop sidebar behavior (only passed to the persistent desktop rail). */
  sidebarBehavior?: SidebarBehavior | undefined;
  onChangeSidebarBehavior?: ((next: SidebarBehavior) => void) | undefined;
  onPopoverOpenChange?: ((open: boolean) => void) | undefined;
  controlTriggerRef?: React.RefObject<HTMLButtonElement | null> | undefined;
};

function AdminHelpPopover({
  rail,
  showTooltips,
  onOpenShortcuts,
  onOpenChange,
}: {
  rail: boolean;
  showTooltips: boolean;
  onOpenShortcuts?: (() => void) | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const [container, setContainer] = useState<Element | null>(null);
  const setMenuOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(openRef.current) : next;
    if (resolved === openRef.current) return;
    openRef.current = resolved;
    setOpen(resolved);
    onOpenChangeRef.current?.(resolved);
  }, []);
  useEffect(
    () => () => {
      if (openRef.current) {
        openRef.current = false;
        onOpenChangeRef.current?.(false);
      }
    },
    [],
  );
  const close = useCallback(() => setMenuOpen(false), [setMenuOpen]);
  const closeToTrigger = useCallback(() => {
    setMenuOpen(false);
    anchorRef.current?.focus();
  }, [setMenuOpen]);
  const itemCls =
    'flex min-h-(--studio-control-h) w-full items-center gap-2.5 rounded-[var(--radius)] px-2.5 text-start text-xs font-medium text-foreground-light outline-none transition hover:bg-surface-200 hover:text-ink focus-visible:bg-surface-200 focus-visible:text-ink';
  const run = (action: () => void) => () => {
    closeToTrigger();
    action();
  };
  return (
    <>
      <SidebarTooltip label="Help & support" enabled={showTooltips && !open}>
        <button
          tabIndex={0}
          ref={anchorRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Help & support"
          onClick={(event) => {
            setContainer(event.currentTarget.closest('[aria-modal="true"]'));
            setMenuOpen((current) => !current);
          }}
          className={cn(
            'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius)] text-ink3 transition hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] pointer-coarse:h-11',
            rail ? 'w-8 px-0 pointer-coarse:w-11' : 'px-2',
            open && 'bg-surface-200 text-ink',
          )}
        >
          <CircleHelpIcon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.65} />
          {rail ? null : <span className="text-xs font-medium">Help</span>}
        </button>
      </SidebarTooltip>
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef}
        label="Help & support"
        role="menu"
        align="start"
        className="w-56"
        container={container}
      >
        <div
          className="contents"
          onKeyDown={(event) => {
            if (event.key === 'Tab') anchorRef.current?.focus();
          }}
        >
          <div className="heading-meta px-2.5 py-1.5 text-foreground-lighter">
            Help &amp; support
          </div>
          <div role="separator" className="my-1 border-t border-border-muted" />
          <button
            tabIndex={0}
            type="button"
            role="menuitem"
            aria-label="Keyboard shortcuts"
            className={itemCls}
            onClick={run(onOpenShortcuts ?? openAdminKeyboardShortcuts)}
          >
            <KeyboardIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">Keyboard shortcuts</span>
            <kbd className="rounded border border-border-default bg-surface-100 px-1.5 py-0.5 font-mono text-xs text-foreground-lighter">
              ?
            </kbd>
          </button>
          <a href="/" role="menuitem" className={itemCls}>
            <ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            Back to LinearBits
          </a>
        </div>
      </Popover>
    </>
  );
}

export function AdminNavigation({
  role,
  visibleModules,
  pinnedModules,
  recentModules = [],
  environment,
  headerSlot,
  onNavigate,
  onClose,
  onOpenShortcuts,
  idPrefix,
  rail = false,
  showTooltips = false,
  sidebarBehavior,
  onChangeSidebarBehavior,
  onPopoverOpenChange,
  controlTriggerRef,
}: AdminNavigationProps) {
  const runtime = useAppRuntime();
  const guardedNavigate = useGuardedNavigate();
  const [filterQuery, setFilterQuery] = useState('');
  const needle = rail ? '' : filterQuery.trim().toLowerCase();
  const matchesFilter = (module: (typeof adminModules)[number]) =>
    !needle || module.title.toLowerCase().includes(needle);
  const filteredPinned = pinnedModules.filter(matchesFilter);
  const filteredRecent = needle ? [] : recentModules.filter(matchesFilter);
  const matchCount = visibleModules.filter(matchesFilter).length;
  const roleLabel =
    role === 'owner' ? 'Platform owner' : role.charAt(0).toUpperCase() + role.slice(1);
  // Only intercepts when there is something to lose: a clean click keeps
  // `NavLink`'s own navigation, and a modified click keeps the browser's.
  const guardLink = (to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (hasAdminUnsavedChanges(runtime)) {
      // The drawer stays put until something actually navigates: dismissing it
      // first left a cancelled discard with no navigation on screen at all.
      event.preventDefault();
      guardedNavigate(to);
      return;
    }
    onNavigate?.();
  };
  const navLink = (
    to: string,
    label: string,
    icon: LucideIcon,
    { end = false, shortcut }: { end?: boolean; shortcut?: string | undefined } = {},
  ) => (
    <SidebarTooltip
      label={label}
      shortcut={shortcut}
      enabled={showTooltips}
      expandedDelayMs={shortcut ? SHORTCUT_HINT_DELAY_MS : undefined}
    >
      <NavLink
        to={to}
        end={end}
        onClick={guardLink(to)}
        className={sidebarRowClass({ collapsed: rail })}
      >
        <SidebarRowIcon icon={icon} />
        <SidebarRowLabel collapsed={rail}>{label}</SidebarRowLabel>
      </NavLink>
    </SidebarTooltip>
  );

  const moduleList = (modules: typeof adminModules) => (
    <ul className="flex flex-col gap-0.5">
      {modules.map((module) => {
        const key = moduleShortcutKey(visibleModules, module);
        return (
          <li key={module.id}>
            {navLink(`/admin/${module.path}`, module.title, module.icon, {
              shortcut: key ? altShortcutHint(key) : undefined,
            })}
          </li>
        );
      })}
    </ul>
  );

  return (
    <SidebarFrame
      collapsed={rail}
      label="Admin modules"
      footerClassName="admin-sidebar__account"
      header={
        onClose ? (
          <div className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border-default px-3 py-2">
            {headerSlot}
            <h2 className="min-w-0 flex-1 heading-subSection text-ink">Admin navigation</h2>
            <EnvironmentChip environment={environment} short />
            <button
              tabIndex={0}
              type="button"
              aria-label="Dismiss navigation"
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center rounded-[var(--radius)] text-foreground-lighter transition hover:bg-surface-200 hover:text-ink"
            >
              <XIcon className="size-5" aria-hidden="true" />
            </button>
          </div>
        ) : null
      }
      tools={
        !rail ? (
          <label className="relative flex items-center">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute start-2.5 size-3.5 text-foreground-lighter"
            />
            <input
              type="search"
              value={filterQuery}
              onChange={(event) => setFilterQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && filterQuery) {
                  event.preventDefault();
                  event.stopPropagation();
                  setFilterQuery('');
                }
              }}
              placeholder="Filter modules…"
              aria-label="Filter admin modules"
              className="h-8 w-full rounded-[var(--radius)] border border-border-control bg-field ps-8 pe-9 text-xs text-ink outline-none placeholder:text-foreground-lighter focus-visible:border-border-control-hover focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
            />
            {needle ? (
              <span
                role="status"
                aria-label={`${matchCount} matching ${matchCount === 1 ? 'module' : 'modules'}`}
                className="pointer-events-none absolute end-2 rounded bg-surface-200 px-1 font-mono text-xs tabular-nums text-foreground-light"
              >
                {matchCount}
              </span>
            ) : null}
          </label>
        ) : null
      }
      belowNav={
        !rail && !needle ? (
          <div className="flex items-center justify-between gap-2 text-xs text-ink3">
            <span
              className="min-w-0 truncate font-medium text-foreground-light"
              title={`${roleLabel} · ${environment.label} · ${visibleModules.length}`}
            >
              {roleLabel} · {environment.label} · {visibleModules.length}
            </span>
            <button
              type="button"
              tabIndex={0}
              onClick={onOpenShortcuts ?? openAdminKeyboardShortcuts}
              aria-label="Open keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius)] border border-border-muted bg-surface-100 px-1.5 py-0.5 text-xs font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-200 hover:text-ink pointer-coarse:hidden"
            >
              <KeyboardIcon aria-hidden="true" className="size-3 shrink-0" />
              <kbd className="font-mono text-xs leading-none">?</kbd>
            </button>
          </div>
        ) : undefined
      }
      footer={
        <>
          {sidebarBehavior && onChangeSidebarBehavior ? (
            <SidebarControlMenu
              value={sidebarBehavior}
              onChange={onChangeSidebarBehavior}
              onOpenChange={onPopoverOpenChange}
              triggerRef={controlTriggerRef}
            />
          ) : null}
          <AdminHelpPopover
            rail={rail}
            showTooltips={showTooltips}
            onOpenShortcuts={onOpenShortcuts}
            onOpenChange={onPopoverOpenChange}
          />
        </>
      }
    >
      {!needle ? (
        <ul className="flex flex-col gap-0.5">
          <li>{navLink('/admin', 'Home', HouseIcon, { end: true })}</li>
          {role === 'owner' ? (
            <li>{navLink('/admin/overview', ADMIN_OVERVIEW_TITLE, GaugeIcon)}</li>
          ) : null}
        </ul>
      ) : null}
      {filteredPinned.length ? (
        <SidebarGroup
          label="Pinned"
          icon={PinIcon}
          headingId={`${idPrefix}-group-pinned`}
          collapsed={rail}
        >
          {moduleList(filteredPinned)}
        </SidebarGroup>
      ) : null}
      {filteredRecent.length ? (
        <SidebarGroup
          label="Recent"
          icon={ClockIcon}
          headingId={`${idPrefix}-group-recent`}
          collapsed={rail}
        >
          {moduleList(filteredRecent)}
        </SidebarGroup>
      ) : null}
      {ADMIN_MODULE_GROUPS.map((group) => {
        const modules = visibleModules.filter(
          (module) => group.moduleIds.includes(module.id) && matchesFilter(module),
        );
        if (!modules.length) return null;
        return (
          <SidebarGroup
            key={group.label}
            label={group.label}
            headingId={`${idPrefix}-group-${group.label.toLowerCase()}`}
            collapsed={rail}
          >
            {moduleList(modules)}
          </SidebarGroup>
        );
      })}
      {needle &&
      !filteredPinned.length &&
      !visibleModules.some((module) => matchesFilter(module)) ? (
        <p role="status" className="break-words px-2 py-3 text-xs text-ink3">
          No module matches “{filterQuery.trim()}”.
        </p>
      ) : null}
    </SidebarFrame>
  );
}
