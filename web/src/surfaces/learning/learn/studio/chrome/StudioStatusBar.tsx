import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

export function StudioStatusBar({ trailing }: { trailing?: ReactNode }) {
  return (
    <footer
      aria-label="Studio status"
      className={cn(
        'flex h-6 shrink-0 items-center gap-2 border-t border-border-default bg-surface-100 px-2.5 text-ink3',
        chromeText['2xs'],
      )}
    >
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-1.5 rounded-full bg-good" aria-hidden="true" />
        Library
      </span>
      <span className="flex-1" />
      {trailing}
    </footer>
  );
}
