/**
 * Supabase Studio `InnerSideMenu` — compact secondary workspace sidebar with
 * 28px search/filter bar, mono collapsible section triggers, active accent-bar
 * rows, dividers, and compact empty panels.
 */
import { ChevronRightIcon, Loader2Icon, SearchIcon, XIcon } from 'lucide-react';
import {
  forwardRef,
  useId,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { focusRing } from './typography';

export interface InnerSideMenuProps extends HTMLAttributes<HTMLElement> {
  readonly label?: string | undefined;
}

export function InnerSideMenu({
  label = 'Section menu',
  className,
  children,
  ...props
}: InnerSideMenuProps) {
  return (
    <nav
      aria-label={label}
      data-slot="inner-side-menu"
      className={cn('flex min-h-0 min-w-0 flex-col gap-2 bg-surface-75 py-2 text-ink', className)}
      {...props}
    >
      {children}
    </nav>
  );
}

export function InnerSideBarTitle({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      data-slot="inner-sidebar-title"
      className={cn(
        'flex w-full items-center gap-1 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink3',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function InnerSideBarFilters({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="inner-sidebar-filters"
      className={cn('flex items-center gap-1.5 px-2', className)}
      {...props}
    />
  );
}

export interface InnerSideBarFilterSearchInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type'
> {
  readonly isLoading?: boolean | undefined;
  readonly onClear?: (() => void) | undefined;
  readonly label?: string | undefined;
}

export const InnerSideBarFilterSearchInput = forwardRef<
  HTMLInputElement,
  InnerSideBarFilterSearchInputProps
>(function InnerSideBarFilterSearchInput(
  { isLoading = false, onClear, label = 'Filter items', className, value, ...props },
  ref,
) {
  const inputId = useId();
  const hasValue = typeof value === 'string' && value.length > 0;
  return (
    <label htmlFor={props.id ?? inputId} className="relative block min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <input
        ref={ref}
        id={props.id ?? inputId}
        type="search"
        value={value}
        className={cn(
          focusRing,
          'h-7 w-full min-w-0 rounded-[var(--studio-control,6px)] border border-edge bg-panel ps-7 pe-6 text-xs text-ink placeholder:text-ink3 transition-colors hover:border-border-control focus:border-accent pointer-coarse:h-10',
          className,
        )}
        {...props}
      />
      {isLoading ? (
        <Loader2Icon
          aria-hidden="true"
          className="pointer-events-none absolute start-2 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-ink3 motion-reduce:animate-none"
        />
      ) : (
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-2 top-1/2 size-3.5 -translate-y-1/2 text-ink3"
          strokeWidth={1.75}
        />
      )}
      {hasValue && onClear ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onClear}
          aria-label="Clear filter"
          className={cn(
            focusRing,
            'absolute end-1 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink',
          )}
        >
          <XIcon className="size-3" aria-hidden="true" />
        </button>
      ) : null}
    </label>
  );
});

export interface InnerSideMenuCollapsibleProps extends HTMLAttributes<HTMLDivElement> {
  readonly title: string;
  readonly count?: number | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly open?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly actions?: ReactNode;
}

export function InnerSideMenuCollapsible({
  title,
  count,
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  actions,
  className,
  children,
  ...props
}: InnerSideMenuCollapsibleProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const contentId = useId();
  const toggle = () => {
    const next = !open;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <div
      data-slot="inner-side-menu-collapsible"
      className={cn('w-full px-1.5', className)}
      {...props}
    >
      <div className="flex items-center justify-between gap-1">
        <button
          tabIndex={0}
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={toggle}
          className={cn(
            focusRing,
            'group flex min-h-6 flex-1 items-center gap-1 rounded px-1.5 py-0.5 text-start font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink3 transition-colors hover:text-ink pointer-coarse:min-h-10',
          )}
        >
          <ChevronRightIcon
            aria-hidden="true"
            strokeWidth={1.75}
            className={cn(
              'size-3 shrink-0 text-ink3/80 transition-transform duration-150 motion-reduce:transition-none rtl:rotate-180',
              open && 'rotate-90 rtl:rotate-90',
            )}
          />
          <span className="truncate">{title}</span>
          {count !== undefined ? (
            <span className="ms-1 text-[10px] tabular-nums text-ink3/70">{count}</span>
          ) : null}
        </button>
        {actions ? <div className="flex shrink-0 items-center gap-0.5">{actions}</div> : null}
      </div>
      {open ? (
        <div id={contentId} className="mt-0.5 flex flex-col gap-0.5">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function InnerSideMenuSeparator({ className }: { readonly className?: string | undefined }) {
  return <div role="separator" className={cn('mx-2 my-1 h-px bg-border-muted', className)} />;
}

export interface InnerSideMenuItemProps {
  readonly active?: boolean | undefined;
  readonly icon?: ReactNode;
  readonly trailing?: ReactNode;
  readonly href?: string | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
  readonly ariaLabel?: string | undefined;
  readonly role?: ButtonHTMLAttributes<HTMLButtonElement>['role'];
  readonly ariaSelected?: boolean | undefined;
  readonly id?: string | undefined;
  readonly tabIndex?: number | undefined;
  readonly onKeyDown?: ButtonHTMLAttributes<HTMLButtonElement>['onKeyDown'];
  readonly linkProps?:
    | Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className'>
    | undefined;
}

/** 28px Studio sidebar row with active left accent rail (`w-0.5 bg-accent`) and hover/selected stepping. */
export function InnerSideMenuItem({
  active = false,
  icon,
  trailing,
  href,
  onClick,
  disabled = false,
  className,
  children,
  ariaLabel,
  role,
  ariaSelected,
  id,
  tabIndex,
  onKeyDown,
  linkProps,
}: InnerSideMenuItemProps) {
  const baseClass = cn(
    focusRing,
    'group relative flex min-h-7 w-full items-center justify-between gap-2 rounded-[var(--studio-control,6px)] ps-2.5 pe-2 text-start text-xs font-medium transition-colors pointer-coarse:min-h-11',
    active ? 'bg-selection text-ink' : 'text-ink2 hover:bg-surface-200 hover:text-ink',
    disabled && 'pointer-events-none opacity-50',
    className,
  );

  const inner = (
    <>
      {active ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 start-0 w-0.5 rounded-full bg-accent"
        />
      ) : null}
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {icon ? (
          <span
            aria-hidden="true"
            className={cn(
              'shrink-0 [&>svg]:size-3.5',
              active ? 'text-accent' : 'text-ink3 group-hover:text-ink2',
            )}
          >
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 truncate">{children}</span>
      </span>
      {trailing ? <span className="shrink-0 text-[11px] text-ink3">{trailing}</span> : null}
    </>
  );

  if (href) {
    return (
      <a
        id={id}
        href={href}
        aria-current={active ? 'page' : undefined}
        aria-label={ariaLabel}
        className={baseClass}
        onClick={onClick}
        {...linkProps}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      id={id}
      type="button"
      role={role}
      aria-current={role === 'tab' ? undefined : active ? 'page' : undefined}
      aria-selected={role === 'tab' ? (ariaSelected ?? active) : undefined}
      aria-label={ariaLabel}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={baseClass}
    >
      {inner}
    </button>
  );
}

export interface InnerSideBarEmptyPanelProps extends HTMLAttributes<HTMLDivElement> {
  readonly title: string;
  readonly description?: ReactNode;
  readonly illustration?: ReactNode;
  readonly actions?: ReactNode;
}

export function InnerSideBarEmptyPanel({
  title,
  description,
  illustration,
  actions,
  className,
  children,
  ...props
}: InnerSideBarEmptyPanelProps) {
  return (
    <div
      data-slot="inner-sidebar-empty"
      className={cn(
        'mx-2 flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius)] border border-dashed border-edge bg-panel px-3 py-4 text-center',
        className,
      )}
      {...props}
    >
      {illustration}
      <p className="m-0 text-xs font-medium text-ink2">{title}</p>
      {description ? <p className="m-0 text-xs leading-snug text-ink3">{description}</p> : null}
      {actions ? <div className="mt-1.5">{actions}</div> : null}
      {children}
    </div>
  );
}
