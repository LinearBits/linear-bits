import { ChevronRightIcon, HistoryIcon } from 'lucide-react';
import { ContentLockChip } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useContinueItem } from './useContinueItem';

/** "Where you left off" jump-back hero row; hidden while that item is already open. */
export function ContinueRow({ rail = false }: { rail?: boolean }) {
  const resume = useContinueItem();
  if (!resume) return null;
  const { item, lock, open } = resume;
  return (
    <button
      tabIndex={0}
      type="button"
      data-sidebar-destination
      onClick={open}
      className="app-sidebar__continue group flex w-full items-center text-left transition-[color,background-color,border-color,opacity,transform] duration-150"
      aria-label={`Continue ${item.title}${lock.ariaSuffix}`}
      // One element in both presentations (the rail only hides the text), so
      // focus survives the flyout opening and closing around it.
      title={rail ? `Continue · ${item.title}` : undefined}
    >
      <span className="app-sidebar__continue-icon-wrap flex shrink-0 items-center justify-center">
        <HistoryIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
      </span>
      <span className="app-sidebar__continue-text min-w-0 flex-1 leading-tight">
        <span className="flex items-center gap-1.5">
          <span className="app-sidebar__continue-dot" aria-hidden />
          <span className="block text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.08em] text-ink3">
            Continue
          </span>
        </span>
        <span className="mt-0.5 flex min-w-0 items-center justify-between gap-1.5">
          <span className="block truncate text-[length:var(--fs-sm)] font-semibold text-ink">
            {item.title}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {lock.locked ? (
              <ContentLockChip
                data-testid="sidebar-continue-lock"
                unlock={lock.unlock}
                itemKind={item.kind}
                className="shrink-0"
              />
            ) : null}
            <ChevronRightIcon
              className="app-sidebar__continue-arrow h-3.5 w-3.5 shrink-0 opacity-40 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
              strokeWidth={2}
              aria-hidden
            />
          </span>
        </span>
      </span>
    </button>
  );
}
