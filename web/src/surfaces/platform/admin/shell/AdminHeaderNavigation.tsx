import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDownIcon, LogOutIcon, MoonIcon, SunIcon } from 'lucide-react';
import { AppLauncherSlot } from '@/shell/chrome/AppLauncherSlot';
import { cn } from '@linearbits/shared/ui/cn';
import { useGuardedAction } from './navigationGuard';
import { Popover } from './overlays';

export function AdminAppLauncher() {
  const guard = useGuardedAction();
  return <AppLauncherSlot onOpen={(href) => guard(() => window.location.assign(href))} />;
}

/**
 * Header account menu for the Admin Console: owns Theme toggle and Sign out,
 * matching the unified header/sidemenu split across ERP, Learn, and Jobs.
 */
export function AdminHeaderAccountMenu({
  email,
  role,
  dark,
  onToggleTheme,
  onSignOut,
}: {
  email: string;
  role: string;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const guardedAction = useGuardedAction();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const setMenuOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(openRef.current) : next;
    openRef.current = resolved;
    setOpen(resolved);
  }, []);
  useEffect(
    () => () => {
      openRef.current = false;
    },
    [],
  );
  const close = useCallback(() => setMenuOpen(false), [setMenuOpen]);
  const closeToTrigger = useCallback(() => {
    setMenuOpen(false);
    anchorRef.current?.focus();
  }, [setMenuOpen]);
  const roleLabel =
    role === 'owner' ? 'Platform owner' : role.charAt(0).toUpperCase() + role.slice(1);
  const initial = (email.trim().charAt(0) || 'A').toUpperCase();
  const itemCls =
    'flex min-h-(--studio-control-h) w-full items-center gap-2.5 rounded-[var(--radius)] px-2.5 text-start text-xs font-medium text-foreground-light outline-none transition hover:bg-surface-200 hover:text-ink focus-visible:bg-surface-200 focus-visible:text-ink';
  const run = (action: () => void) => () => {
    closeToTrigger();
    action();
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account and settings — ${email}`}
        onClick={() => setMenuOpen((current) => !current)}
        className={cn(
          'inline-flex h-(--studio-control-h) shrink-0 items-center gap-1.5 rounded-[var(--studio-control)] px-1.5 text-start transition hover:bg-surface-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center',
        )}
      >
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-[color:color-mix(in_srgb,var(--accent)_16%,transparent)] text-xs font-bold text-accent"
        >
          {initial}
        </span>
        <span className="hidden max-w-36 truncate text-xs font-medium text-ink lg:inline">
          {email}
        </span>
        <ChevronDownIcon
          className="hidden size-3.5 shrink-0 text-ink3 sm:block"
          aria-hidden="true"
        />
      </button>
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef}
        label="Account and settings"
        role="menu"
        align="end"
        className="w-56"
      >
        <div
          className="contents"
          onKeyDown={(event) => {
            if (event.key === 'Tab') anchorRef.current?.focus();
          }}
        >
          <div className="border-b border-border-muted px-2.5 py-2">
            <div className="truncate text-xs font-semibold text-ink">{email}</div>
            <div className="truncate text-xs text-ink3">{roleLabel}</div>
          </div>
          <div className="pt-1">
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
          </div>
          <div role="separator" className="my-1 border-t border-border-muted" />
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
