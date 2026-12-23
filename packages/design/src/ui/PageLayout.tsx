/**
 * Supabase Studio page-split scaffold primitives:
 * `PageBreadcrumbs`, `PageNav`, width-tiered `PageContainer`, and
 * `PageSplitSection` (vertical or 1:2 horizontal split).
 */
import { ChevronRightIcon } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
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
export const PageContainer = forwardRef<HTMLDivElement, PageContainerProps>(function PageContainer(
  { size = 'default', className, ...props },
  ref,
) {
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
});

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

export function PageSectionDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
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

/** Canonical Supabase alias for `PageSplitSection` (vertical or 1:2 horizontal split). */
export const PageSection = PageSplitSection;
export type PageSectionProps = PageSplitSectionProps;

/* ========================================================================== */
/* Supabase Composable StudioPageHeader (packages/ui-patterns/PageHeader)     */
/* ========================================================================== */

export interface StudioPageHeaderProps extends HTMLAttributes<HTMLDivElement> {
  readonly size?: PageContainerSize | undefined;
}

export function StudioPageHeader({
  size = 'default',
  className,
  children,
  ...props
}: StudioPageHeaderProps) {
  return (
    <div
      data-slot="studio-page-header"
      data-size={size}
      className={cn(
        'flex w-full min-w-0 flex-col gap-4',
        size === 'full' ? 'pt-6' : 'pt-8 sm:pt-10',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PageHeaderMeta({
  size = 'default',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { readonly size?: PageContainerSize | undefined }) {
  return (
    <PageContainer size={size}>
      <div
        data-slot="page-header-meta"
        className={cn(
          'flex min-w-0 flex-col gap-4 @xl:flex-row @xl:items-center @xl:justify-between',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </PageContainer>
  );
}

export function PageHeaderIcon({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-header-icon"
      className={cn('shrink-0 text-foreground-light', className)}
      {...props}
    />
  );
}

export function PageHeaderSummary({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-header-summary"
      className={cn('flex min-w-0 flex-1 flex-col gap-1', className)}
      {...props}
    />
  );
}

export function PageHeaderTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h1
      data-slot="page-header-title"
      className={cn('m-0 heading-title text-ink', className)}
      {...props}
    />
  );
}

export function PageHeaderDescription({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-header-description"
      className={cn('heading-subSection text-foreground-light', className)}
      {...props}
    />
  );
}

export function PageHeaderAside({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="page-header-aside"
      className={cn('flex shrink-0 items-center gap-2', className)}
      {...props}
    />
  );
}

/* ========================================================================== */
/* Supabase Studio Scaffold (apps/studio/components/layouts/Scaffold.tsx)     */
/* ========================================================================== */

export interface ScaffoldContainerProps extends HTMLAttributes<HTMLDivElement> {
  readonly size?: PageContainerSize | undefined;
  readonly bottomPadding?: boolean | undefined;
}

export function ScaffoldContainer({
  size = 'default',
  bottomPadding = false,
  className,
  ...props
}: ScaffoldContainerProps) {
  return (
    <PageContainer
      size={size}
      data-slot="scaffold-container"
      className={cn(bottomPadding && 'pb-16', className)}
      {...props}
    />
  );
}

export function ScaffoldHeader({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <header
      data-slot="scaffold-header"
      className={cn('flex w-full flex-col gap-1.5 py-6', className)}
      {...props}
    />
  );
}

export function ScaffoldSection({
  isFullWidth = false,
  className,
  ...props
}: HTMLAttributes<HTMLElement> & { readonly isFullWidth?: boolean | undefined }) {
  return (
    <section
      data-slot="scaffold-section"
      className={cn(
        'min-w-0 py-8 first:pt-6',
        isFullWidth ? 'flex flex-col gap-4' : 'grid gap-4 @3xl:grid-cols-12 @3xl:gap-8',
        className,
      )}
      {...props}
    />
  );
}

export function ScaffoldSectionTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      data-slot="scaffold-section-title"
      className={cn('m-0 heading-section text-ink', className)}
      {...props}
    />
  );
}

export function ScaffoldSectionDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="scaffold-section-description"
      className={cn('m-0 text-sm leading-relaxed text-foreground-light', className)}
      {...props}
    />
  );
}

export function ScaffoldSectionContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="scaffold-section-content"
      className={cn('min-w-0 @3xl:col-span-8', className)}
      {...props}
    />
  );
}
