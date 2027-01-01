/**
 * The one sidebar anatomy every product shares (Learn, Jobs, ERP, Admin),
 * adapted from Supabase Studio's navigation bar (Apache-2.0, see ATTRIBUTIONS.md):
 * identity on top, optional tools, a scrolling `nav` of groups and rows, and a
 * footer that starts with the Sidebar Control. Width, hover-expand, and overlay
 * belong to the host (`useHoverExpandSidebar`).
 */
import type { LucideIcon } from 'lucide-react';
import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { KeyboardShortcut } from './ChromePolish';
import { cn } from './cn';
import { SidebarTooltip } from './SidebarControl';
import { focusRing } from './typography';

export interface SidebarFrameProps {
  readonly collapsed: boolean;
  /** Accessible name of the navigation landmark. */
  readonly label: string;
  readonly navRef?: Ref<HTMLElement> | undefined;
  /** Product, workspace, or drawer identity pinned above the list. */
  readonly header?: ReactNode;
  /** Command button and filters pinned under the identity. */
  readonly tools?: ReactNode;
  /** Quiet status or shortcut dock anchored above the footer when expanded. */
  readonly belowNav?: ReactNode;
  /** Sidebar Control first, then the product's own footer controls. */
  readonly footer?: ReactNode;
  readonly footerLabel?: string | undefined;
  readonly footerClassName?: string | undefined;
  readonly children: ReactNode;
}

export function SidebarFrame({
  collapsed,
  label,
  navRef,
  header,
  tools,
  belowNav,
  footer,
  footerLabel = 'Sidebar controls',
  footerClassName,
  children,
}: SidebarFrameProps) {
  return (
    <div data-slot="sidebar-frame" className="flex h-full min-h-0 flex-col">
      {header}
      {tools ? (
        <div
          data-slot="sidebar-tools"
          className={cn(
            'flex shrink-0 flex-col gap-1.5 pt-2',
            collapsed ? 'items-center px-1 pointer-coarse:px-0' : 'px-2',
          )}
        >
          {tools}
        </div>
      ) : null}
      <nav
        ref={navRef}
        aria-label={label}
        data-slot="sidebar-nav"
        className={cn(
          'mt-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain py-2',
          collapsed
            ? 'px-1 pointer-coarse:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'px-2 [scrollbar-width:thin]',
        )}
      >
        {children}
      </nav>
      {!collapsed && belowNav ? (
        <div
          data-slot="sidebar-below-nav"
          className="shrink-0 border-t border-border-muted bg-dash-sidebar px-2 py-2 has-[>:empty]:hidden"
        >
          {belowNav}
        </div>
      ) : null}
      {footer ? (
        <footer
          aria-label={footerLabel}
          data-slot="sidebar-footer"
          className={cn(
            'flex shrink-0 items-center border-t border-border-default bg-dash-sidebar py-1.5',
            collapsed
              ? 'flex-col gap-1 px-1 pointer-coarse:px-0'
              : 'justify-between gap-1.5 px-1.5',
            footerClassName,
          )}
        >
          {footer}
        </footer>
      ) : null}
    </div>
  );
}

export interface SidebarRowStyle {
  readonly collapsed?: boolean | undefined;
  /** A nested row under an open parent. */
  readonly nested?: boolean | undefined;
}

/**
 * Row look for links and buttons. `aria-current="page"` draws the selected row
 * and its accent bar; `data-context` marks the open parent of a selected child.
 */
export function sidebarRowClass({ collapsed = false, nested = false }: SidebarRowStyle = {}) {
  return cn(
    focusRing,
    'relative flex min-w-0 items-center gap-2 rounded-[var(--radius)] px-2 text-[length:var(--studio-nav-font,0.8125rem)] font-[450] text-foreground-light no-underline transition-colors hover:bg-surface-200 hover:text-ink motion-reduce:transition-none',
    'data-context:bg-surface-100 data-context:text-ink',
    'aria-[current=page]:bg-surface-200 aria-[current=page]:font-medium aria-[current=page]:text-ink',
    'before:pointer-events-none before:absolute before:inset-y-[0.45rem] before:start-0 before:w-0.5 before:rounded-full aria-[current=page]:before:bg-accent',
    nested ? 'min-h-[var(--studio-subrow-h,1.75rem)]' : 'min-h-[var(--studio-row-h,1.875rem)]',
    collapsed &&
      'mx-auto w-[var(--studio-control-h,2rem)] justify-center px-0 data-context:before:bg-accent',
  );
}

/** Bare line icon at the shared navigation size. */
export function SidebarRowIcon({ icon: Icon }: { readonly icon: LucideIcon }) {
  return (
    <Icon
      aria-hidden="true"
      className="size-[var(--studio-nav-icon,1rem)] shrink-0"
      strokeWidth={1.65}
    />
  );
}

/** The row's name: visible when expanded, screen-reader only on the icon strip. */
export function SidebarRowLabel({
  collapsed,
  children,
}: {
  readonly collapsed: boolean;
  readonly children: ReactNode;
}) {
  return <span className={collapsed ? 'sr-only' : 'min-w-0 truncate'}>{children}</span>;
}

export interface SidebarGroupProps extends HTMLAttributes<HTMLElement> {
  readonly label: string;
  readonly collapsed: boolean;
  /** Lets `aria-labelledby` name the group; omit when the list names itself. */
  readonly headingId?: string | undefined;
  /** Separates the group with a hairline only, as Supabase does for short rails. */
  readonly hideLabel?: boolean | undefined;
  readonly icon?: LucideIcon | undefined;
  readonly folded?: boolean | undefined;
  /** Makes the label a fold toggle. */
  readonly onToggle?: (() => void) | undefined;
}

export function SidebarGroup({
  label,
  collapsed,
  headingId,
  hideLabel = false,
  icon: Icon,
  folded = false,
  onToggle,
  className,
  children,
  ...rest
}: SidebarGroupProps) {
  const labelClass =
    'flex min-h-6 w-full items-center gap-1.5 rounded px-2 font-mono text-[12px] font-medium uppercase tracking-[0.055em] text-foreground-lighter';
  const ruled = collapsed || hideLabel;
  return (
    <section
      data-slot="sidebar-group"
      aria-labelledby={hideLabel ? undefined : headingId}
      className={cn(
        'mt-2 first:mt-0',
        ruled && 'border-t border-border-default pt-2 first:border-t-0 first:pt-0',
        className,
      )}
      {...rest}
    >
      {hideLabel ? null : onToggle && !collapsed ? (
        <button
          type="button"
          tabIndex={0}
          id={headingId}
          aria-expanded={!folded}
          onClick={onToggle}
          className={cn(labelClass, focusRing, 'pointer-coarse:min-h-11 hover:text-ink')}
        >
          {Icon ? <Icon aria-hidden="true" className="size-3" /> : null}
          <span className="min-w-0 flex-1 truncate text-start">{label}</span>
          <ChevronDownIcon
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0 transition-transform motion-reduce:transition-none',
              folded && '-rotate-90 rtl:rotate-90',
            )}
          />
        </button>
      ) : (
        <h2 id={headingId} className={collapsed ? 'sr-only' : cn('m-0', labelClass)}>
          {Icon && !collapsed ? <Icon aria-hidden="true" className="size-3" /> : null}
          {label}
        </h2>
      )}
      {collapsed || !folded ? children : null}
    </section>
  );
}

export interface SidebarCommandButtonProps {
  readonly collapsed: boolean;
  readonly showTooltip?: boolean | undefined;
  readonly onOpen: () => void;
  /** Platform text for the shortcut, such as "⌘K". */
  readonly shortcut: string;
}

/** Opens the command palette from the sidebar, for hosts whose header has no search. */
export function SidebarCommandButton({
  collapsed,
  showTooltip = collapsed,
  onOpen,
  shortcut,
}: SidebarCommandButtonProps) {
  return (
    <SidebarTooltip label="Search & Jump to…" shortcut={shortcut} enabled={showTooltip}>
      <button
        type="button"
        tabIndex={0}
        onClick={onOpen}
        aria-label={collapsed ? `Jump to (${shortcut})` : undefined}
        aria-keyshortcuts="Meta+K Control+K"
        className={cn(
          focusRing,
          'flex min-h-[var(--studio-control-h,2rem)] min-w-0 items-center gap-2 rounded-[var(--radius)] border border-border-control bg-field text-[12px] text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-100 hover:text-ink',
          collapsed ? 'w-[var(--studio-control-h,2rem)] justify-center' : 'w-full px-2',
        )}
      >
        <SearchIcon aria-hidden="true" className="size-3.5 shrink-0" />
        {collapsed ? null : (
          <>
            <span className="min-w-0 flex-1 truncate text-start">Jump to…</span>
            <KeyboardShortcut keys={['Meta', 'K']} variant="pill" />
          </>
        )}
      </button>
    </SidebarTooltip>
  );
}
