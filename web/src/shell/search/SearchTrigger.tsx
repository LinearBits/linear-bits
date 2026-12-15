import { Search } from 'lucide-react';
import type { MouseEventHandler } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { shortcutHint } from '@/lib/utils/keyboard';

export function SearchTrigger({
  onOpen,
  className,
}: {
  onOpen: MouseEventHandler<HTMLButtonElement>;
  className?: string;
}) {
  const shortcut = shortcutHint('K');
  return (
    <Tooltip label={`Search workspace (${shortcut})`}>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'inline-flex items-center gap-2 rounded-[var(--studio-control,6px)] border border-edge bg-panel px-2 py-1 text-xs font-medium text-ink2 transition-colors hover:border-border-control hover:bg-panel2 hover:text-ink',
          className,
        )}
        aria-label="Search workspace"
        aria-keyshortcuts="Meta+K Control+K"
      >
        <Search className="size-3.5 shrink-0 text-ink3" aria-hidden="true" />
        <span className="hidden sm:inline">Search…</span>
        <kbd
          aria-hidden="true"
          className="ms-auto hidden items-center rounded border border-edge bg-surface-75 px-1.5 py-0.5 font-mono text-2xs leading-none text-ink3 md:inline-flex"
        >
          {shortcut}
        </kbd>
      </button>
    </Tooltip>
  );
}
