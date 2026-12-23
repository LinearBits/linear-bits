import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { BellIcon, Loader2Icon } from 'lucide-react';
import { NotificationInboxHeader } from './NotificationInboxHeader';
import { NotificationItemRow } from './NotificationItemRow';
import { NotificationSourceTabs } from './NotificationSourceTabs';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { SpotIllustration } from '@linearbits/design/ui/feedback';
import { Pager } from '@linearbits/design/ui/Pager';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { cn } from '@/lib/utils/cn';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationSourceModule,
  type UnifiedNotification,
} from '@/platform/api/notificationsApi';
import { NotificationPreferences, useNotificationPreferences } from './NotificationPreferences';
import {
  isNotificationSourceAllowedInMode,
  readNotificationPreviews,
  useNotificationSources,
  writeNotificationPreviews,
} from './notificationSources';

const ICON_BTN =
  'app-header__icon-btn relative inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent text-ink2 transition hover:border-edge hover:bg-panel2 hover:text-ink';

const PANEL_MARGIN = 12;
const PANEL_GAP = 8;
const PANEL_WIDTH_REM = 25;
const PAGE_SIZE = 25;
const BADGE_REFRESH_GAP_MS = 30_000; // between refreshes on window focus
const EMPTY_INBOX: readonly UnifiedNotification[] = [];
const RECOVERY_BUTTON =
  'mt-2 min-h-11 rounded-lg border border-edge px-3 text-xs font-semibold text-ink transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent';

export function NotificationCenter({
  onNavigate,
  pollBadge = import.meta.env.MODE !== 'test',
}: {
  onNavigate: (url: string) => void;
  pollBadge?: boolean;
}) {
  const panelId = useId();
  const pathname = useAppPathname();
  const search = useAppSearch();
  const productMode = productModeForPathname(pathname, search);
  const activityId = useId();
  const activityRef = useRef<HTMLDivElement>(null);
  const focusPage = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const unreadToggleRef = useRef<HTMLButtonElement>(null);
  const markAllRef = useRef<HTMLButtonElement>(null);
  const readVersion = useRef(0);
  const [position, setPosition] = useState<CSSProperties>();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'inbox' | 'preferences'>('inbox');
  const [moduleFilter, setModuleFilter] = useState<NotificationSourceModule | 'all'>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [showPreviews, setShowPreviews] = useState<boolean>(readNotificationPreviews);
  const togglePreviews = () => {
    const next = !showPreviews;
    setShowPreviews(next);
    writeNotificationPreviews(next);
  };
  const [page, setPage] = useState(0);
  const scope = `${moduleFilter}:${unreadOnly}:${page}`;
  const [inbox, setInbox] = useState<{
    scope: string;
    source: NotificationSourceModule;
    total: number;
    unread: number;
    unreadOnly: boolean;
    items: UnifiedNotification[];
  }>();
  const [failedScope, setFailedScope] = useState<string>();
  const [inboxReload, setInboxReload] = useState(0);
  const items = inbox?.scope === scope ? inbox.items : EMPTY_INBOX;
  const group =
    inbox?.source === moduleFilter && inbox.unreadOnly === unreadOnly ? inbox : undefined;
  const pageCount = Math.ceil((group?.total ?? 0) / PAGE_SIZE);
  const inboxFailed = failedScope === scope;
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  const [markingId, setMarkingId] = useState<string>();
  const [readError, setReadError] = useState<{ scope: string; message: string }>();
  const preferences = useNotificationPreferences(open && tab === 'preferences');
  const { moduleFilters, preferenceEvents } = useNotificationSources(open, productMode);
  const sourceLabel = moduleFilters.find((entry) => entry.key === moduleFilter)?.label;

  useEffect(() => {
    setModuleFilter('all');
    setPage(0);
  }, [productMode]);

  useLayoutEffect(() => {
    if (focusPage.current) {
      focusPage.current = false;
      activityRef.current?.focus({ preventScroll: true });
    }
  }, [scope]);

  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!open || !trigger || !panel) return;
    const viewport = window.visualViewport;
    const update = () => {
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportRight = Math.min(
        window.innerWidth,
        viewportLeft + (viewport?.width ?? window.innerWidth),
      );
      const viewportBottom = Math.min(
        window.innerHeight,
        viewportTop + (viewport?.height ?? window.innerHeight),
      );
      const button = trigger.getBoundingClientRect();
      const maxWidth = Math.max(0, viewportRight - viewportLeft - PANEL_MARGIN * 2);
      const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const panelWidth = Math.min(rootSize * PANEL_WIDTH_REM, maxWidth);
      const left = Math.max(
        viewportLeft + PANEL_MARGIN,
        Math.min(button.right - panelWidth, viewportRight - panelWidth - PANEL_MARGIN),
      );
      const top = Math.max(viewportTop + PANEL_MARGIN, button.bottom + PANEL_GAP);
      const next = {
        left,
        top,
        width: panelWidth,
        maxHeight: Math.max(0, viewportBottom - top - PANEL_MARGIN),
      };
      setPosition((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.maxHeight === next.maxHeight
          ? prev
          : next,
      );
    };
    update();
    panel.focus({ preventScroll: true });
    const frame = createAnimationFrameScheduler(update);
    window.addEventListener('resize', frame.schedule, { passive: true });
    viewport?.addEventListener('resize', frame.schedule, { passive: true });
    viewport?.addEventListener('scroll', frame.schedule, { passive: true });
    return () => {
      frame.cancel();
      window.removeEventListener('resize', frame.schedule);
      viewport?.removeEventListener('resize', frame.schedule);
      viewport?.removeEventListener('scroll', frame.schedule);
    };
  }, [open]);

  const loadInbox = useCallback(
    async (
      filter: NotificationSourceModule,
      onlyUnread: boolean,
      index: number,
      signal: AbortSignal,
    ) => {
      const requestedScope = `${filter}:${onlyUnread}:${index}`;
      const requestVersion = readVersion.current;
      setLoading(true);
      setFailedScope(undefined);
      try {
        const res = await fetchNotifications(
          {
            sourceModule: filter,
            ...(productMode !== 'learn' ? { scope: productMode } : {}),
            unreadOnly: onlyUnread,
            limit: PAGE_SIZE,
            ...(index > 0 ? { offset: index * PAGE_SIZE } : {}),
          },
          signal,
        );
        if (signal.aborted) return;
        if (requestVersion !== readVersion.current) {
          setInboxReload((value) => value + 1);
          return;
        }
        if (res.ok && res.data) {
          const modeItems = res.data.notifications.filter((n) =>
            isNotificationSourceAllowedInMode(n.sourceModule, productMode),
          );
          const lastPage = Math.max(0, Math.ceil(res.data.total / PAGE_SIZE) - 1);
          if (index > lastPage) {
            focusPage.current = activityRef.current === document.activeElement;
            setPage(lastPage);
            return;
          }
          setInbox({
            scope: requestedScope,
            source: filter,
            total: res.data.total,
            unread: res.data.unreadCount,
            unreadOnly: onlyUnread,
            items: modeItems,
          });
          if (filter === 'all') {
            setUnreadCount(res.data.unreadCount);
          }
        } else {
          setFailedScope(requestedScope);
        }
      } catch {
        if (!signal.aborted) setFailedScope(requestedScope);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [productMode],
  );

  useEffect(() => {
    if (!pollBadge) return;
    const controller = new AbortController();
    let latestRequest = 0,
      refreshedAt = 0;
    const refreshBadge = () => {
      refreshedAt = Date.now();
      const request = ++latestRequest;
      const requestVersion = readVersion.current;
      void fetchNotifications(
        { countOnly: true, limit: 1, ...(productMode !== 'learn' && { scope: productMode }) },
        controller.signal,
      )
        .then((res) => {
          if (
            !controller.signal.aborted &&
            request === latestRequest &&
            requestVersion === readVersion.current &&
            res.ok &&
            res.data
          ) {
            setUnreadCount(res.data.unreadCount);
          }
        })
        .catch(() => undefined);
    };
    refreshBadge();
    const onFocus = () => {
      if (Date.now() - refreshedAt >= BADGE_REFRESH_GAP_MS) refreshBadge();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      controller.abort();
      window.removeEventListener('focus', onFocus);
    };
  }, [pollBadge, productMode]);

  // Load full list whenever opened or filter changes.
  useEffect(() => {
    if (!open || tab !== 'inbox') return;
    const controller = new AbortController();
    setReadError(undefined);
    void loadInbox(moduleFilter, unreadOnly, page, controller.signal);
    return () => controller.abort();
  }, [open, tab, moduleFilter, unreadOnly, page, inboxReload, loadInbox]);

  // Dismiss on Escape or outside click.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const handleOpenItem = async (item: UnifiedNotification, button: HTMLButtonElement) => {
    if (markingId || busyAll) return;
    setReadError(undefined);
    if (!item.isRead) {
      setMarkingId(item.id);
      const res = await markNotificationRead(item.id).catch(() => null);
      setMarkingId(undefined);
      if (res?.ok && res.data?.ok) {
        readVersion.current += 1;
        if (
          button === document.activeElement &&
          unreadToggleRef.current?.getAttribute('aria-pressed') === 'true'
        ) {
          unreadToggleRef.current.focus();
        }
        setInbox((previous) => {
          if (!previous || (previous.source !== 'all' && previous.source !== item.sourceModule))
            return previous;
          return {
            ...previous,
            unread: Math.max(0, previous.unread - 1),
            total: previous.unreadOnly ? Math.max(0, previous.total - 1) : previous.total,
            items: previous.unreadOnly
              ? previous.items.filter((notification) => notification.id !== item.id)
              : previous.items.map((notification) =>
                  notification.id === item.id ? { ...notification, isRead: true } : notification,
                ),
          };
        });
        if (unreadOnly && pageCount > 1) setInboxReload((value) => value + 1);
        setUnreadCount(res.data.unreadCount);
      } else if (!item.actionUrl) {
        setReadError({
          scope,
          message: 'This notification couldn’t be marked as read. Try again.',
        });
      }
    }
    if (item.actionUrl) {
      setOpen(false);
      onNavigate(item.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    if (busyAll || markingId) return;
    setBusyAll(true);
    setReadError(undefined);
    const res = await markAllNotificationsRead(
      moduleFilter === 'all' && productMode !== 'learn'
        ? productMode === 'jobs'
          ? 'jobs'
          : 'erp'
        : moduleFilter,
    ).catch(() => null);
    if (res?.ok && res.data?.ok) {
      const remaining = res.data.unreadCount;
      readVersion.current += 1;
      const focused = document.activeElement;
      const focusedSource =
        focused instanceof HTMLElement && panelRef.current?.contains(focused)
          ? focused.dataset.notificationSource
          : undefined;
      if (
        (markAllRef.current === focused && !!focused) ||
        (focusedSource &&
          (moduleFilter === 'all' || focusedSource === moduleFilter) &&
          unreadToggleRef.current?.getAttribute('aria-pressed') === 'true')
      ) {
        unreadToggleRef.current?.focus();
      }
      const affected = (item: UnifiedNotification) =>
        moduleFilter === 'all' || item.sourceModule === moduleFilter;
      setInbox((previous) => {
        if (!previous) return previous;
        const cleared = moduleFilter === 'all' || previous.source === moduleFilter;
        return {
          ...previous,
          unread: cleared ? 0 : previous.source === 'all' ? remaining : previous.unread,
          total: previous.unreadOnly && cleared ? 0 : previous.total,
          items: previous.unreadOnly
            ? previous.items.filter((item) => !affected(item))
            : previous.items.map((item) => (affected(item) ? { ...item, isRead: true } : item)),
        };
      });
      if (unreadOnly && page > 0) setPage(0);
      setUnreadCount(remaining);
    } else {
      setReadError({ scope, message: 'Notifications couldn’t be marked as read. Try again.' });
    }
    setBusyAll(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((was) => !was)}
        className={ICON_BTN}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <BellIcon className="size-5" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className={cn(
              chromeText.tight,
              'absolute -right-0.5 -top-0.5 inline-flex min-w-[1rem] items-center justify-center rounded-full bg-accent px-1 font-bold tabular-nums leading-4 text-accent-contrast shadow-xs',
            )}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Notification center"
              tabIndex={-1}
              style={position}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.defaultPrevented) return;
                event.preventDefault();
                triggerRef.current?.focus({ preventScroll: true });
                setOpen(false);
              }}
              className="fixed z-50 flex max-w-[calc(100dvw-1.5rem)] flex-col overflow-y-auto overscroll-contain rounded-lg border border-edge bg-panel text-ink shadow-lg outline-none"
            >
              <NotificationInboxHeader
                unreadCount={
                  moduleFilter === 'all' || tab !== 'inbox' ? unreadCount : (group?.unread ?? 0)
                }
                inbox={tab === 'inbox'}
                markAllRef={markAllRef}
                markAllDisabled={busyAll || Boolean(markingId)}
                marking={busyAll}
                source={moduleFilter === 'all' ? 'all' : (sourceLabel ?? moduleFilter)}
                onMarkAll={() => void handleMarkAllRead()}
                showPreviews={showPreviews}
                onTogglePreviews={togglePreviews}
                onToggleTab={() =>
                  setTab((current) => (current === 'inbox' ? 'preferences' : 'inbox'))
                }
              />

              {tab === 'inbox' ? (
                <>
                  <div className="flex shrink-0 items-start justify-between gap-1.5 border-b border-edge/60 bg-panel2/40 px-2 py-1">
                    <NotificationSourceTabs
                      options={moduleFilters}
                      value={moduleFilter}
                      onChange={(source) => {
                        if (source !== moduleFilter) setPage(0);
                        setModuleFilter(source);
                      }}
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
                      onClick={() => {
                        setPage(0);
                        setUnreadOnly((previous) => !previous);
                      }}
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
                            setInboxReload((value) => value + 1);
                          }}
                        >
                          Retry notifications
                        </button>
                      </div>
                    ) : null}
                    {!inboxFailed && (loading || inbox?.scope !== scope) && items.length === 0 ? (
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
                              ? (moduleFilters.find((entry) => entry.key === item.sourceModule)
                                  ?.label ?? item.sourceModule)
                              : null
                          }
                          onOpen={(notification, button) =>
                            void handleOpenItem(notification, button)
                          }
                        />
                      ))
                    )}
                  </div>
                  {pageCount > 1 && (
                    <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-edge bg-panel2/40 px-2 py-1.5">
                      <span className={cn(chromeText.tight, 'tabular-nums text-ink2')}>
                        {group?.total} notifications
                      </span>
                      <Pager
                        label="Notification pages"
                        previousLabel="Newer notifications"
                        nextLabel="Older notifications"
                        page={page}
                        pageCount={pageCount}
                        onPageChange={(next) => {
                          focusPage.current = next !== page;
                          setPage(next);
                        }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <NotificationPreferences
                  events={preferenceEvents}
                  preferences={preferences}
                  onRetryFocus={() => panelRef.current?.focus()}
                />
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
