/**
 * Supabase Studio page-split scaffold primitives:
 * `PageBreadcrumbs`, `PageNav`, width-tiered `PageContainer`, and
 * `PageSplitSection` (vertical or 1:2 horizontal split).
 */
import { type HTMLAttributes } from 'react';
import { cn } from './cn';
import { PageContainer, type PageContainerSize } from './PageContainer';

export { PageContainer, type PageContainerProps, type PageContainerSize } from './PageContainer';
// Their own file: the shared page-header chunk loads on every page, and few pages use these.
export {
  PageBreadcrumbs,
  PageBreadcrumbsActions,
  PageBreadcrumbsItem,
  PageBreadcrumbsSeparator,
  PageNav,
  PageNavItem,
  type PageBreadcrumbsActionsProps,
  type PageBreadcrumbsItemProps,
  type PageBreadcrumbsProps,
  type PageNavItemProps,
  type PageNavProps,
} from './PageNav';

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
