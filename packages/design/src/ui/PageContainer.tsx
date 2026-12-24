import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from './cn';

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
