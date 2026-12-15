import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

/** Centered message used by the error state and "no matches". */
export function Notice({
  icon,
  title,
  body,
  children,
  tone = 'neutral',
}: {
  icon: ReactNode;
  title: string;
  body?: string | undefined;
  children?: ReactNode;
  tone?: 'neutral' | 'bad';
}) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-2.5 py-14 text-center">
      <span
        className={cn(
          'grid h-10 w-10 place-items-center rounded-full [&>svg]:h-4 [&>svg]:w-4',
          tone === 'bad' ? 'bg-badbg text-bad' : 'bg-panel2 text-ink3',
        )}
      >
        {icon}
      </span>
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        {body ? (
          <p
            className="mt-0.5 text-xs leading-relaxed text-ink3"
            role={tone === 'bad' ? 'alert' : undefined}
          >
            {body}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
