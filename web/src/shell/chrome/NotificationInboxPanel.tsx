import type { RefObject } from 'react';
import { Loader2Icon } from 'lucide-react';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { SpotIllustration } from '@linearbits/design/ui/feedback';
import { Pager } from '@linearbits/design/ui/Pager';
import { cn } from '@/lib/utils/cn';
import type {
  NotificationSourceModule,
  UnifiedNotification,
} from '@/platform/api/notificationsApi';
import { NotificationItemRow } from './NotificationItemRow';
import { NotificationSourceTabs } from './NotificationSourceTabs';

const RECOVERY_BUTTON =
  'mt-2 min-h-11 rounded-lg border border-edge px-3 text-xs font-semibold text-ink transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent';

export function NotificationInboxPanel({
  activityId,
  activityRef,
  unreadToggleRef,
  panelRef,
  scope,
  inboxScope,
  moduleFilter,
  sourceLabel,
  moduleFilters,
  unreadOnly,
  loading,
  inboxFailed,
  items,
  readError,
  showPreviews,
  markingId,
  busyAll,
  page,
  pageCount,
  total,
  onModuleFilterChange,
  onToggleUnreadOnly,
  onRetry,
  onOpenItem,
  onPageChange,
}: {
  activityId: string;
  activityRef: RefObject<HTMLDivElement | null>;
  unreadToggleRef: RefObject<HTMLButtonElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  scope: string;
  inboxScope: string | undefined;
  moduleFilter: NotificationSourceModule | 'all';
  sourceLabel: string | undefined;
  moduleFilters: ReadonlyArray<{ key: NotificationSourceModule | 'all'; label: string }>;
  unreadOnly: boolean;
  loading: boolean;
  inboxFailed: boolean;
  items: readonly UnifiedNotification[];
  readError: { scope: string; message: string } | undefined;
  showPreviews: boolean;
  markingId: string | undefined;
  busyAll: boolean;
  page: number;
  pageCount: number;
  total: number | undefined;
  onModuleFilterChange: (source: NotificationSourceModule | 'all') => void;
  onToggleUnreadOnly: () => void;
  onRetry: () => void;
  onOpenItem: (notification: UnifiedNotification, button: HTMLButtonElement) => void;
  onPageChange: (next: number) => void;
}) {
  return (
    <>
      <div className="flex shrink-0 items-start justify-between gap-1.5 border-b border-edge/60 bg-panel2/40 px-2 py-1">
        <NotificationSourceTabs
          options={moduleFilters}
          value={moduleFilter}
          onChange={onModuleFilterChange}
          panelId={activityId}
        />
        <button
          tabIndex={0}
          ref={unreadToggleRef}
          type="button"
          aria-pressed={unreadOnly}
          className={cn(
            chromeText.tight,
            'shrink-0 rounded-md border px-2 py-0.5 font-medium transition hover:bg-panel focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11',
            unreadOnly
              ? 'border-accent/50 bg-accent/15 text-ink'
              : 'border-edge/70 bg-panel/60 text-ink3 hover:text-ink',
          )}
          onClick={onToggleUnreadOnly}
        >
          Unread only
        </button>
      </div>

      <div
        id={activityId}
        ref={activityRef}
        key={scope}
        role="tabpanel"
        aria-label={sourceLabel ?? moduleFilter}
        aria-busy={loading}
        tabIndex={0}
        className="max-h-96 min-h-24 divide-y divide-edge/60 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {readError?.scope === scope ? (
          <p role="alert" className="px-3 py-2 text-xs text-bad">
            {readError.message}
          </p>
        ) : null}
        {inboxFailed ? (
          <div className="px-4 py-3 text-center">
            <p role="alert" className="text-xs text-bad">
              {items.length
                ? 'Notifications couldn’t refresh. Showing the last loaded activity.'
                : 'Notifications couldn’t load.'}
            </p>
            <button
              tabIndex={0}
              type="button"
              className={RECOVERY_BUTTON}
              onClick={() => {
                panelRef.current?.focus();
                onRetry();
              }}
            >
              Retry notifications
            </button>
          </div>
        ) : null}
        {!inboxFailed && (loading || inboxScope !== scope) && items.length === 0 ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 py-8 text-xs text-ink3"
          >
            <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Loading activity…
          </div>
        ) : inboxFailed && items.length === 0 ? null : items.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-5 text-center">
            <SpotIllustration name="empty-inbox" size="sm" className="mb-1.5" />
            <p className="text-xs font-medium text-ink2">
              {unreadOnly
                ? 'No unread notifications'
                : moduleFilter === 'all'
                  ? 'You are all caught up'
                  : `No activity from ${sourceLabel ?? moduleFilter}`}
            </p>
            <p className={cn(chromeText.tight, 'mt-0.5 text-ink3')}>
              {unreadOnly
                ? 'Turn off the unread filter to see earlier activity.'
                : 'New activity for this view will appear here.'}
            </p>
          </div>
        ) : (
          items.map((item) => (
            <NotificationItemRow
              key={item.id}
              item={item}
              showPreviews={showPreviews}
              disabled={Boolean(markingId) || busyAll}
              source={
                moduleFilter === 'all'
                  ? (moduleFilters.find((entry) => entry.key === item.sourceModule)?.label ??
                    item.sourceModule)
                  : null
              }
              onOpen={onOpenItem}
            />
          ))
        )}
      </div>
      {pageCount > 1 && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-edge bg-panel2/40 px-2 py-1.5">
          <span className={cn(chromeText.tight, 'tabular-nums text-ink2')}>
            {total} notifications
          </span>
          <Pager
            label="Notification pages"
            previousLabel="Newer notifications"
            nextLabel="Older notifications"
            page={page}
            pageCount={pageCount}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </>
  );
}
