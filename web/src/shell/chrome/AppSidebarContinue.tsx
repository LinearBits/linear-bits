import { HistoryIcon } from 'lucide-react';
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
      className="app-sidebar__continue flex w-full items-center text-start"
      aria-label={`Continue ${item.title}${lock.ariaSuffix}`}
      // One element in both presentations (the rail only hides the text), so
      // focus survives the flyout opening and closing around it.
      title={rail ? `Continue · ${item.title}` : undefined}
    >
      <span className="app-sidebar__continue-icon-wrap flex shrink-0 items-center justify-center">
        <HistoryIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
      </span>
      <span className="app-sidebar__continue-text min-w-0 flex-1 truncate font-semibold text-ink">
        Continue {item.title}
      </span>
      {lock.locked ? (
        <ContentLockChip
          data-testid="sidebar-continue-lock"
          unlock={lock.unlock}
          itemKind={item.kind}
          className="shrink-0"
        />
      ) : null}
    </button>
  );
}
