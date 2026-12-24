import { ChevronRightIcon } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { PageContainer, type PageContainerSize } from './PageContainer';
import { focusRing } from './typography';

export interface PageBreadcrumbsProps extends HTMLAttributes<HTMLDivElement> {
  readonly actions?: ReactNode;
  readonly label?: string | undefined;
  readonly containerClassName?: string | undefined;
}

/** Full-width compact bordered breadcrumb strip positioned above `PageNav` and page content. */
export function PageBreadcrumbs({
  actions,
  label = 'Breadcrumb',
  children,
  className,
  containerClassName,
  ...props
}: PageBreadcrumbsProps) {
  return (
    <div
      data-slot="page-breadcrumbs"
      className={cn('w-full shrink-0 border-b border-edge bg-panel', className)}
      {...props}
    >
      <div
        className={cn(
          'flex min-h-10 w-full min-w-0 items-center justify-between gap-3 px-4 py-1.5',
          containerClassName,
        )}
      >
        <nav aria-label={label} className="min-w-0 flex-1">
          <ol className="m-0 flex min-w-0 flex-wrap items-center gap-1 list-none p-0 text-xs text-ink3">
            {children}
          </ol>
        </nav>
        {actions ? (
          <div
            data-slot="page-breadcrumbs-actions"
            className="ms-auto flex shrink-0 items-center gap-1.5"
          >
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface PageBreadcrumbsItemProps extends HTMLAttributes<HTMLLIElement> {
  readonly current?: boolean | undefined;
}

export function PageBreadcrumbsItem({
  current = false,
  className,
  children,
  ...props
}: PageBreadcrumbsItemProps) {
  return (
    <li
      aria-current={current ? 'page' : undefined}
      className={cn(
        'inline-flex min-w-0 items-center gap-1 truncate',
        current ? 'font-medium text-ink' : 'text-ink3',
        className,
      )}
      {...props}
    >
      {children}
    </li>
  );
}

export function PageBreadcrumbsSeparator({
  className,
}: {
  readonly className?: string | undefined;
}) {
  return (
    <li
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center text-ink3/60', className)}
    >
      <ChevronRightIcon className="size-3 rtl:rotate-180" strokeWidth={1.75} />
    </li>
  );
}

export interface PageBreadcrumbsActionsProps extends HTMLAttributes<HTMLDivElement> {}

export function PageBreadcrumbsActions({ className, ...props }: PageBreadcrumbsActionsProps) {
  return (
    <div
      data-slot="page-breadcrumbs-actions"
      className={cn('ms-auto flex shrink-0 items-center gap-1.5', className)}
      {...props}
    />
  );
}

export interface PageNavProps extends HTMLAttributes<HTMLDivElement> {
  /** Width matching the sibling `PageContainer` so tabs align with page content. */
  readonly size?: PageContainerSize | undefined;
  readonly label?: string | undefined;
}

/** Flush underline sub-navigation row sitting directly under `PageBreadcrumbs`. */
export function PageNav({
  size = 'full',
  label = 'Section navigation',
  className,
  children,
  ...props
}: PageNavProps) {
  const navRef = useRef<HTMLElement>(null);
  const [scrollEdge, setScrollEdge] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const syncScrollEdge = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 2;
    const right = maxScroll > 2 && el.scrollLeft < maxScroll - 2;
    setScrollEdge((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    syncScrollEdge();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncScrollEdge);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [children, syncScrollEdge]);

  const maskImage =
    scrollEdge.left && scrollEdge.right
      ? 'linear-gradient(to right, transparent, #000 18px, #000 calc(100% - 24px), transparent)'
      : scrollEdge.right
        ? 'linear-gradient(to right, #000 calc(100% - 24px), transparent)'
        : scrollEdge.left
          ? 'linear-gradient(to right, transparent, #000 18px)'
          : undefined;

  return (
    <div
      data-slot="page-nav"
      className={cn('w-full shrink-0 border-b border-edge bg-panel', className)}
      {...props}
    >
      <PageContainer
        size={size}
        className={cn('flex min-h-9 items-stretch', size === 'full' && 'px-4 sm:px-4')}
      >
        <nav
          ref={navRef}
          aria-label={label}
          onScroll={syncScrollEdge}
          style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
          className="-mx-4 flex min-w-0 flex-1 items-stretch overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          <div
            className={cn(
              'flex items-stretch gap-0.5 sm:gap-1',
              scrollEdge.right && 'pr-6 sm:pr-0',
            )}
          >
            {children}
          </div>
        </nav>
      </PageContainer>
    </div>
  );
}

export interface PageNavItemProps extends ComponentPropsWithoutRef<'button'> {
  readonly active?: boolean | undefined;
  readonly href?: string | undefined;
  readonly count?: number | undefined;
  readonly icon?: ReactNode;
}

export function PageNavItem({
  active = false,
  href,
  count,
  icon,
  className,
  children,
  onClick,
  ...rest
}: PageNavItemProps) {
  const itemClass = cn(
    focusRing,
    'relative -mb-px inline-flex min-h-9 shrink-0 items-center gap-1 border-b-2 px-2 text-xs font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11 sm:gap-1.5 sm:px-2.5',
    active
      ? 'border-accent text-ink'
      : 'border-transparent text-ink3 hover:border-edge2/40 hover:text-ink',
    className,
  );

  const inner = (
    <>
      {icon ? <span className="[&>svg]:size-3.5 shrink-0">{icon}</span> : null}
      <span>{children}</span>
      {count !== undefined ? (
        <span className="rounded-full bg-panel2 px-1.5 py-px font-mono text-[10px] leading-tight tabular-nums text-ink3">
          {count}
        </span>
      ) : null}
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        aria-current={active ? 'page' : undefined}
        className={itemClass}
        onClick={onClick as unknown as ComponentPropsWithoutRef<'a'>['onClick']}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={itemClass}
      tabIndex={0}
      {...rest}
    >
      {inner}
    </button>
  );
}
