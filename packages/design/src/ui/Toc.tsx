/**
 * Supabase `Toc` right-rail Table of Contents (packages/ui-patterns/src/Toc):
 * Sticky heading outline with active item highlight and nested depth indentation.
 */
import type { HTMLAttributes } from 'react';
import { cn } from './cn';
import { focusRing } from './typography';

export interface TocItem {
  readonly id: string;
  readonly label: string;
  readonly level?: 2 | 3 | 4 | undefined;
}

export interface TocProps extends Omit<HTMLAttributes<HTMLElement>, 'onSelect'> {
  readonly items: readonly TocItem[];
  readonly activeId?: string | undefined;
  readonly title?: string | undefined;
  readonly onSelect?: ((id: string) => void) | undefined;
}

export function Toc({
  items,
  activeId,
  title = 'On this page',
  onSelect,
  className,
  ...props
}: TocProps) {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label={title}
      data-slot="toc"
      className={cn('min-w-0 text-xs', className)}
      {...props}
    >
      <p className="mb-2.5 mt-0 heading-meta text-foreground-lighter">{title}</p>
      <ul className="m-0 flex list-none flex-col border-s border-border-default p-0">
        {items.map((item) => {
          const isActive = item.id === activeId;
          const indent =
            item.level === 4 ? 'ps-6' : item.level === 3 ? 'ps-4' : 'ps-3';
          return (
            <li key={item.id} className="-ms-px">
              <a
                href={`#${item.id}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={(event) => {
                  if (onSelect) {
                    event.preventDefault();
                    onSelect(item.id);
                  }
                }}
                className={cn(
                  focusRing,
                  'block border-s-2 py-1 pe-2 leading-snug transition-colors',
                  indent,
                  isActive
                    ? 'border-brand font-medium text-ink'
                    : 'border-transparent text-foreground-lighter hover:border-border-stronger hover:text-ink',
                )}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
