/**
 * Stacked disclosures on native `<details>`: find-in-page opens a closed item, and
 * `exclusive` lets the browser keep one open at a time.
 *
 * Adapted from Supabase `packages/ui/src/components/shadcn/ui/accordion.tsx` (Apache-2.0).
 */
import { ChevronDownIcon } from 'lucide-react';
import { createContext, useContext, useId, type ReactNode } from 'react';
import { cn } from './cn';
import { focusRing } from './typography';

const AccordionGroup = createContext<string | undefined>(undefined);

export interface AccordionProps {
  readonly children: ReactNode;
  readonly exclusive?: boolean | undefined;
  readonly className?: string | undefined;
}

export function Accordion({ children, exclusive = false, className }: AccordionProps) {
  const name = useId();
  return (
    <AccordionGroup.Provider value={exclusive ? name : undefined}>
      <div
        data-slot="accordion"
        className={cn(
          'divide-y divide-border-default rounded-[var(--radius)] border border-border-default bg-surface-100',
          className,
        )}
      >
        {children}
      </div>
    </AccordionGroup.Provider>
  );
}

export interface AccordionItemProps {
  readonly title: ReactNode;
  /** Short status at the end of the row, such as a count. */
  readonly meta?: ReactNode;
  readonly defaultOpen?: boolean | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

export function AccordionItem({
  title,
  meta,
  defaultOpen = false,
  children,
  className,
}: AccordionItemProps) {
  const name = useContext(AccordionGroup);
  return (
    <details name={name} open={defaultOpen} className={cn('group/accordion min-w-0', className)}>
      <summary
        className={cn(
          focusRing,
          'flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-[var(--radius)] px-3 py-2 text-xs font-medium text-ink2 transition-colors hover:text-ink group-open/accordion:text-ink motion-reduce:transition-none pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden',
        )}
      >
        <span className="min-w-0 flex-1">{title}</span>
        {meta ? <span className="shrink-0 tabular-nums text-ink3">{meta}</span> : null}
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-ink3 transition-transform group-open/accordion:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="px-3 pb-3 text-xs leading-relaxed text-ink2">{children}</div>
    </details>
  );
}
