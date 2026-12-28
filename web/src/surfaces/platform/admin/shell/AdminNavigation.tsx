import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { NavLink } from 'react-router-dom';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowLeftIcon,
  ChevronsUpDownIcon,
  GaugeIcon,
  HouseIcon,
  KeyboardIcon,
  LogOutIcon,
  MoonIcon,
  PinIcon,
  SunIcon,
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
import { AdminSearchButton, EnvironmentChip } from './AdminHeaderControls';
import { hasAdminUnsavedChanges } from './forms/adminFormUi';
import { openAdminKeyboardShortcuts } from './KeyboardShortcutsDialog';
import { moduleShortcutKey } from './moduleShortcuts';
import { useGuardedAction, useGuardedNavigate } from './navigationGuard';
import { Popover } from './overlays';

/** Expanded rows already name themselves, so the shortcut hint waits for a resting pointer. */
const SHORTCUT_HINT_DELAY_MS = 1000;

export type AdminNavigationProps = {
  email: string;
  role: string;
  visibleModules: typeof adminModules;
  pinnedModules: typeof adminModules;
  environment: AdminEnvironment;
  onNavigate?: () => void;
  onClose?: () => void;
  onSearch?: () => void;
  onOpenShortcuts?: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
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

function AccountMenu({
  email,
  role,
  rail,
  showTooltips,
  dark,
  onToggleTheme,
  onSignOut,
  onOpenShortcuts,
  onOpenChange,
}: {
  email: string;
  role: string;
  rail: boolean;
  showTooltips: boolean;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
  onOpenShortcuts?: (() => void) | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}) {
  const guardedAction = useGuardedAction();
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
  // An outside click leaves focus where the click put it. Choosing an item or
  // tabbing out puts it back on the trigger, so Tab carries on from the account
  // button and a dialog an item opens returns focus there (Escape is the
  // Popover's own and refocuses the trigger too).
  const close = useCallback(() => setMenuOpen(false), [setMenuOpen]);
  const closeToTrigger = useCallback(() => {
    setMenuOpen(false);
    anchorRef.current?.focus();
  }, [setMenuOpen]);
  const roleLabel =
    role === 'owner' ? 'Platform admin' : role.charAt(0).toUpperCase() + role.slice(1);
  const initial = (email.trim().charAt(0) || 'A').toUpperCase();
  const itemCls =
    'flex min-h-(--studio-control-h) w-full items-center gap-2.5 rounded-[var(--radius)] px-2.5 text-start text-xs font-medium text-foreground-light outline-none transition hover:bg-surface-200 hover:text-ink focus-visible:bg-surface-200 focus-visible:text-ink';
  // Each item closes the menu first, so the dialog or page it opens owns focus.
  const run = (action: () => void) => () => {
    closeToTrigger();
    action();
  };
  return (
    <>
      <SidebarTooltip label={`${email} · ${roleLabel}`} enabled={showTooltips && !open}>
        <button
          tabIndex={0}
          ref={anchorRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account and settings — ${email}`}
          onClick={(event) => {
            // Inside the mobile drawer (`aria-modal`) the menu must render in the
            // drawer, or screen readers treat it as outside the dialog.
            setContainer(event.currentTarget.closest('[aria-modal="true"]'));
            setMenuOpen((current) => !current);
          }}
          className={cn(
            'flex items-center rounded-[var(--radius)] text-start transition hover:bg-surface-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
            rail
              ? 'mx-auto size-(--studio-control-h) justify-center'
              : 'min-h-[max(2.25rem,var(--studio-control-h))] min-w-0 flex-1 gap-2 px-1.5',
          )}
        >
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-full bg-[color:color-mix(in_srgb,var(--accent)_16%,transparent)] text-xs font-bold text-accent"
          >
            {initial}
          </span>
          {rail ? null : (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-ink">{email}</span>
                <span className="block truncate text-[10px] text-ink3">{roleLabel}</span>
              </span>
              <ChevronsUpDownIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
            </>
          )}
        </button>
      </SidebarTooltip>
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef}
        label="Account and settings"
        role="menu"
        align="start"
        className="w-56"
        container={container}
      >
        {/* Runs before the Popover's own Tab handler closes the menu, so the
            browser's Tab moves on from the trigger instead of leaving the page. */}
        <div
          className="contents"
          onKeyDown={(event) => {
            if (event.key === 'Tab') anchorRef.current?.focus();
          }}
        >
          <button
            tabIndex={0}
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={run(onToggleTheme)}
          >
            {dark ? (
              <SunIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <MoonIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {dark ? 'Light mode' : 'Dark mode'}
          </button>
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
            <kbd className="rounded border border-border-default bg-surface-100 px-1.5 py-0.5 font-mono text-[10px] text-foreground-lighter">
              ?
            </kbd>
          </button>
          {/* Leaves the console's nested router for the app that hosts it, so it is a
            plain document navigation rather than a `NavLink`. */}
          <a href="/" role="menuitem" className={itemCls}>
            <ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            Back to LinearBits
          </a>
          <div role="separator" className="my-1 border-t border-border-muted" />
          {/* Guarded like a module switch, not like a link: signing out clears the
            session in place, so the dirty editor unmounts with no route change
            and no document unload for `beforeunload` to catch. */}
          <button
            tabIndex={0}
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={run(() => guardedAction(onSignOut))}
          >
            <LogOutIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </Popover>
    </>
  );
}

export function AdminNavigation({
  email,
  role,
  visibleModules,
  pinnedModules,
  environment,
  onNavigate,
  onClose,
  onSearch,
  onOpenShortcuts,
  dark,
  onToggleTheme,
  onSignOut,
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
          <div className="grid shrink-0 gap-2 border-b border-border-default px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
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
            <AdminSearchButton onClick={onSearch} inDrawer />
          </div>
        ) : null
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
          <AccountMenu
            email={email}
            role={role}
            rail={rail}
            showTooltips={showTooltips}
            dark={dark}
            onToggleTheme={onToggleTheme}
            onSignOut={onSignOut}
            onOpenShortcuts={onOpenShortcuts}
            onOpenChange={onPopoverOpenChange}
          />
        </>
      }
    >
      <ul className="flex flex-col gap-0.5">
        <li>{navLink('/admin', 'Home', HouseIcon, { end: true })}</li>
        {role === 'owner' ? (
          <li>{navLink('/admin/overview', ADMIN_OVERVIEW_TITLE, GaugeIcon)}</li>
        ) : null}
      </ul>
      {pinnedModules.length ? (
        <SidebarGroup
          label="Pinned"
          icon={PinIcon}
          headingId={`${idPrefix}-group-pinned`}
          collapsed={rail}
        >
          {moduleList(pinnedModules)}
        </SidebarGroup>
      ) : null}
      {ADMIN_MODULE_GROUPS.map((group) => {
        const modules = visibleModules.filter((module) => group.moduleIds.includes(module.id));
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
    </SidebarFrame>
  );
}
