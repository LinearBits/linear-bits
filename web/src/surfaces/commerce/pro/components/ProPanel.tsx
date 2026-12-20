import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

/** One bordered block with a heading; the only elevation the Pro pages use. */
export function ProPanel({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn('min-w-0 rounded-lg border border-border-default bg-surface-100', className)}
    >
      <h2 id={id} className="border-b border-border-muted px-4 py-3 text-sm font-medium text-ink">
        {title}
      </h2>
      <div className="p-4">{children}</div>
    </section>
  );
}
