import type { RefObject } from 'react';
import { ArrowLeftIcon, CheckCheckIcon, EyeIcon, EyeOffIcon, Settings2Icon } from 'lucide-react';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { cn } from '@/lib/utils/cn';

export function NotificationInboxHeader({
  unreadCount,
  inbox,
  markAllRef,
  markAllDisabled,
  source,
  marking,
  onMarkAll,
  showPreviews,
  onTogglePreviews,
  onToggleTab,
}: {
  unreadCount: number;
  inbox: boolean;
  markAllRef: RefObject<HTMLButtonElement | null>;
  markAllDisabled: boolean;
  source: string;
  marking: boolean;
  onMarkAll: () => void;
  showPreviews: boolean;
  onTogglePreviews: () => void;
  onToggleTab: () => void;
}) {
  const markAllLabel = marking ? 'Marking…' : `Mark ${source} read`;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-edge px-3 py-2">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-semibold text-ink">
          {inbox ? 'Notifications' : 'Preferences'}
        </h2>
        {unreadCount > 0 ? (
          <span
            className={cn(
              chromeText.tight,
              'rounded border border-edge bg-panel2 px-1.5 py-0.5 font-semibold tabular-nums text-ink2',
            )}
          >
            {unreadCount} unread
          </span>
        ) : null}
      </div>
      <div className="ms-auto inline-flex min-w-0 max-w-full items-center gap-0.5 rounded-md border border-edge bg-panel2/60 p-0.5">
        {inbox && unreadCount > 0 ? (
          <button
            tabIndex={0}
            ref={markAllRef}
            type="button"
            onClick={onMarkAll}
            aria-disabled={markAllDisabled}
            title={markAllLabel}
            aria-label={markAllLabel}
            className={cn(
              chromeText.tight,
              'inline-flex h-7 min-w-0 items-center gap-1 rounded px-2 font-medium text-ink2 transition hover:bg-panel hover:text-ink aria-disabled:opacity-50 pointer-coarse:h-11',
            )}
          >
            <CheckCheckIcon className="size-3.5 shrink-0" aria-hidden="true" />
            {marking ? (
              markAllLabel
            ) : (
              <>
                Mark <span className="truncate">{source}</span> read
              </>
            )}
          </button>
        ) : null}
        {inbox ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onTogglePreviews}
            aria-pressed={showPreviews}
            aria-label="Notification previews"
            title={showPreviews ? 'Hide message previews' : 'Show message previews'}
            className={cn(
              'inline-flex size-7 shrink-0 items-center justify-center rounded text-ink2 transition hover:bg-panel hover:text-ink pointer-coarse:size-11',
              showPreviews && 'bg-panel text-accent',
            )}
          >
            {showPreviews ? (
              <EyeIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <EyeOffIcon className="size-3.5" aria-hidden="true" />
            )}
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={onToggleTab}
          className={cn(
            'inline-flex size-7 shrink-0 items-center justify-center rounded text-ink2 transition hover:bg-panel hover:text-ink pointer-coarse:size-11',
            !inbox && 'bg-panel text-accent',
          )}
          aria-label={inbox ? 'Notification preferences' : 'Back to notifications'}
          title={inbox ? 'Preferences' : 'Inbox'}
        >
          {!inbox ? (
            <ArrowLeftIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
          ) : (
            <Settings2Icon className="size-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
