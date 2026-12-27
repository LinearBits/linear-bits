import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { cn } from '@/lib/utils/cn';
import type { UnifiedNotification } from '@/platform/api/notificationsApi';

function formatCompactTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d`;
  const date = new Date(ts);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
}

export function NotificationItemRow({
  item,
  source,
  showPreviews,
  disabled,
  onOpen,
}: {
  item: UnifiedNotification;
  source: string | null;
  showPreviews: boolean;
  disabled: boolean;
  onOpen: (item: UnifiedNotification, button: HTMLButtonElement) => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      data-notification-source={item.sourceModule}
      onClick={(event) => {
        if (item.isRead && !item.actionUrl) return;
        onOpen(item, event.currentTarget);
      }}
      aria-disabled={disabled || (item.isRead && !item.actionUrl)}
      className={cn(
        'flex w-full items-start gap-2.5 px-3 py-2.5 text-start transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11',
        (!item.isRead || item.actionUrl) && 'hover:bg-panel2/60',
        !item.isRead && 'bg-accent/[0.04]',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
          item.isRead ? 'bg-transparent' : 'bg-accent',
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-1.5">
          <span
            title={item.title}
            className="line-clamp-2 min-w-0 text-xs font-semibold wrap-anywhere text-ink"
          >
            {!item.isRead ? <span className="sr-only">Unread. </span> : null}
            {item.title}
          </span>
          <span className="flex max-w-[46%] shrink-0 items-center gap-1">
            {source && (
              <span
                className={cn(
                  chromeText.tight,
                  'truncate rounded border border-edge bg-panel px-1 py-px font-medium text-ink2',
                )}
              >
                {source}
              </span>
            )}
            <span className={cn(chromeText.tight, 'shrink-0 tabular-nums text-ink3')}>
              {formatCompactTime(item.createdAt)}
            </span>
          </span>
        </span>
        {showPreviews && item.message ? (
          <span className={cn(chromeText.tight, 'mt-0.5 line-clamp-2 break-words text-ink2')}>
            {item.message}
          </span>
        ) : null}
      </span>
    </button>
  );
}
