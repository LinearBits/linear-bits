import { SearchIcon } from 'lucide-react';
import type { MouseEventHandler } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { shortcutHint } from '@/lib/utils/keyboard';
import { warmGlobalSearch } from './globalSearchChunk';

export function SearchTrigger({
  onOpen,
  className,
  placeholder = 'Search…',
}: {
  onOpen: MouseEventHandler<HTMLButtonElement>;
  className?: string;
  placeholder?: string;
}) {
  const shortcut = shortcutHint('K');
  return (
    <Tooltip label={`Search workspace (${shortcut})`}>
      <button
        tabIndex={0}
        type="button"
        onClick={onOpen}
        onPointerEnter={warmGlobalSearch}
        onFocus={warmGlobalSearch}
        className={cn(
          'inline-flex items-center gap-2 rounded-[var(--studio-control,6px)] border border-border-control bg-field px-2.5 py-1 text-[length:max(12px,var(--fs-xs,0.75rem))] font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-100 hover:text-ink',
          className,
        )}
        aria-label="Search workspace"
        aria-keyshortcuts="Meta+K Control+K"
      >
        <SearchIcon className="size-3.5 shrink-0 text-foreground-lighter" aria-hidden="true" />
        <span dir="auto" className="hidden min-w-0 truncate sm:inline">
          {placeholder}
        </span>
        <kbd
          dir="ltr"
          aria-hidden="true"
          className="ms-auto hidden items-center rounded border border-border-default bg-surface-100 px-1.5 py-0.5 font-mono text-[length:max(12px,var(--fs-xs,0.75rem))] leading-none text-foreground-lighter md:inline-flex"
        >
          {shortcut}
        </kbd>
      </button>
    </Tooltip>
  );
}
