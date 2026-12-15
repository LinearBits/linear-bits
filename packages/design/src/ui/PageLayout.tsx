/**
 * Supabase Studio page-split scaffold primitives:
 * `PageBreadcrumbs`, `PageNav`, width-tiered `PageContainer`, and
 * `PageSplitSection` (vertical or 1:2 horizontal split).
 */
import { ChevronRight } from 'lucide-react';
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { focusRing } from './typography';

export type PageContainerSize = 'small' | 'default' | 'large' | 'full';

const PAGE_CONTAINER_SIZE: Record<PageContainerSize, string> = {
  small: 'max-w-[48rem]',
  default: 'max-w-[75rem]',
  large: 'max-w-[100rem]',
  full: 'max-w-none',
};

export interface PageContainerProps extends HTMLAttributes<HTMLDivElement> {
  readonly size?: PageContainerSize | undefined;
}

/** Content-width container (`small` settings/forms, `default` lists/details, `full` dense tables/logs). */
export const PageContainer = forwardRef<HTMLDivElement, PageContainerProps>(
  function PageContainer({ size = 'default', className, ...props }, ref) {
    return (
      <div
        ref={ref}
        data-slot="page-container"
        data-size={size}
        className={cn(
          '@container mx-auto w-full min-w-0 px-4 sm:px-6',
          PAGE_CONTAINER_SIZE[size],
          className,
        )}
        {...props}
      />
    );
  },
);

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

export function PageBreadcrumbsSeparator({ className }: { readonly className?: string | undefined }) {
  return (
    <li aria-hidden="true" className={cn('inline-flex shrink-0 items-center text-ink3/60', className)}>
      <ChevronRight className="size-3 rtl:rotate-180" strokeWidth={1.75} />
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
        <nav aria-label={label} className="flex min-w-0 flex-1 items-stretch overflow-x-auto">
          <div className="flex items-stretch gap-1">{children}</div>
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
    'relative -mb-px inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-xs font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11',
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
      {...rest}
    >
      {inner}
    </button>
  );
}

export interface PageSplitSectionProps extends HTMLAttributes<HTMLElement> {
  /** `horizontal` renders Supabase's 1fr summary / 2fr content split at `@3xl`. */
  readonly orientation?: 'vertical' | 'horizontal' | undefined;
  /** Compact spacing for dense workspaces/settings panels. */
  readonly compact?: boolean | undefined;
}

/** Studio content section supporting vertical stacking or 1:2 horizontal split layout. */
export function PageSplitSection({
  orientation = 'vertical',
  compact = false,
  className,
  children,
  ...props
}: PageSplitSectionProps) {
  return (
    <section
      data-slot="page-section"
      data-orientation={orientation}
      className={cn(
        'min-w-0',
        compact ? 'py-4 first:pt-2 last:pb-4' : 'py-6 first:pt-4 last:pb-8',
        orientation === 'horizontal'
          ? 'grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @3xl:items-start @3xl:gap-8'
          : 'flex flex-col gap-3',
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function PageSectionMeta({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-section-meta"
      className={cn(
        '@container flex min-w-0 flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between',
        className,
      )}
      {...props}
    />
  );
}

export function PageSectionSummary({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-section-summary"
      className={cn('flex min-w-0 flex-1 flex-col gap-0.5', className)}
      {...props}
    />
  );
}

export function PageSectionTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      data-slot="page-section-title"
      className={cn('m-0 text-sm font-semibold leading-snug tracking-tight text-ink', className)}
      {...props}
    />
  );
}

export function PageSectionDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="page-section-description"
      className={cn('m-0 text-xs leading-relaxed text-ink3', className)}
      {...props}
    />
  );
}

export function PageSectionAside({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-section-aside"
      className={cn('flex shrink-0 flex-wrap items-center gap-1.5', className)}
      {...props}
    />
  );
}

export function PageSectionContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="page-section-content" className={cn('min-w-0', className)} {...props} />;
}
