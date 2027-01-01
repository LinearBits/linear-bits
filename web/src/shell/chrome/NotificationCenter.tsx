import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { BellIcon } from 'lucide-react';
import { queryClient } from '@/platform/api/query/queryClient';
import { NotificationInboxHeader } from './NotificationInboxHeader';
import { NotificationInboxPanel } from './NotificationInboxPanel';
import { useAppHeaderExtraNotifications } from '@/shell/AppHeaderContext';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { currentAccountSession } from '@/lib/session/accountSession';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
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

function requestUnreadBadge(productMode: ReturnType<typeof productModeForPathname>) {
  const key = currentAccountSession().identity ?? 'anon';
  return queryClient.fetchQuery({
    queryKey: ['notifications', 'badge', key, productMode] as const,
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) =>
      fetchNotifications(
        { countOnly: true, limit: 1, ...(productMode !== 'learn' && { scope: productMode }) },
        signal,
      ),
  });
}

function startBadgePolling({
  productMode,
  readVersion,
  onUnreadCount,
}: {
  productMode: ReturnType<typeof productModeForPathname>;
  readVersion: { current: number };
  onUnreadCount: (count: number) => void;
}): () => void {
  let active = true;
  let latestRequest = 0;
  let refreshedAt = 0;
  const refreshBadge = () => {
    refreshedAt = Date.now();
    const request = ++latestRequest;
    const requestVersion = readVersion.current;
    void requestUnreadBadge(productMode)
      .then((res) => {
        if (
          active &&
          request === latestRequest &&
          requestVersion === readVersion.current &&
          res.ok &&
          res.data
        ) {
          onUnreadCount(res.data.unreadCount);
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
    active = false;
    window.removeEventListener('focus', onFocus);
  };
}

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
  const productModeRef = useRef(productMode);
  productModeRef.current = productMode;
  const markRequestRef = useRef(0);
  const extraNotifications = useAppHeaderExtraNotifications();
  const extraCount = productMode === 'jobs' ? extraNotifications.count : 0;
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

  const inboxEnabled = open && tab === 'inbox';
  const inboxQuery = useQuery(
    {
      queryKey: [
        'notifications',
        'inbox',
        productMode,
        moduleFilter,
        unreadOnly,
        page,
        inboxReload,
      ],
      queryFn: async ({ signal }) => {
        const requestVersion = readVersion.current;
        const res = await fetchNotifications(
          {
            sourceModule: moduleFilter,
            ...(productMode !== 'learn' ? { scope: productMode } : {}),
            unreadOnly,
            limit: PAGE_SIZE,
            ...(page > 0 ? { offset: page * PAGE_SIZE } : {}),
          },
          signal,
        );
        return {
          requestedScope: scope,
          filter: moduleFilter,
          onlyUnread: unreadOnly,
          index: page,
          requestVersion,
          res,
        };
      },
      enabled: inboxEnabled,
      staleTime: 0,
      gcTime: 0,
    },
    queryClient,
  );
  const loading = inboxEnabled && inboxQuery.isFetching;

  useEffect(() => {
    if (!inboxEnabled) return;
    setReadError(undefined);
    setFailedScope(undefined);
  }, [inboxEnabled, scope, inboxReload]);

  useEffect(() => {
    if (!inboxEnabled) return;
    if (inboxQuery.isError) {
      setFailedScope(scope);
      return;
    }
    const payload = inboxQuery.data;
    if (!payload || payload.requestedScope !== scope) return;
    if (payload.requestVersion !== readVersion.current) {
      setInboxReload((value) => value + 1);
      return;
    }
    const { res, filter, onlyUnread, index, requestedScope } = payload;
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
  }, [inboxEnabled, inboxQuery.data, inboxQuery.isError, productMode, scope]);

  useEffect(() => {
    if (!pollBadge) return;
    return startBadgePolling({
      productMode,
      readVersion,
      onUnreadCount: setUnreadCount,
    });
  }, [pollBadge, productMode]);

  // Dismiss on Escape or outside click.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || isImeComposing(event)) return;
      event.preventDefault();
      triggerRef.current?.focus({ preventScroll: true });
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
    if (item.actionUrl) {
      setOpen(false);
      onNavigate(item.actionUrl);
    }
    if (!item.isRead) {
      const startIdentity = currentAccountSession().identity;
      const startMode = productModeRef.current;
      const requestId = ++markRequestRef.current;
      setMarkingId(item.id);
      const res = await markNotificationRead(item.id).catch(() => null);
      if (requestId === markRequestRef.current) setMarkingId(undefined);
      if (
        currentAccountSession().identity !== startIdentity ||
        productModeRef.current !== startMode
      ) {
        return;
      }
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
  };

  const handleMarkAllRead = async () => {
    if (busyAll || markingId) return;
    const startIdentity = currentAccountSession().identity;
    const startMode = productModeRef.current;
    const requestId = ++markRequestRef.current;
    setBusyAll(true);
    setReadError(undefined);
    const res = await markAllNotificationsRead(
      moduleFilter === 'all' && productMode !== 'learn'
        ? productMode === 'jobs'
          ? 'jobs'
          : 'erp'
        : moduleFilter,
    ).catch(() => null);
    if (
      currentAccountSession().identity !== startIdentity ||
      productModeRef.current !== startMode
    ) {
      if (requestId === markRequestRef.current) setBusyAll(false);
      return;
    }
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
    if (requestId === markRequestRef.current) setBusyAll(false);
  };

  useEffect(() => {
    const registerClose = extraNotifications.registerClose;
    if (!registerClose) return undefined;
    registerClose(() => setOpen(false));
    return () => registerClose(null);
  }, [extraNotifications.registerClose]);

  const badgeCount = unreadCount + extraCount;

  return (
    <div ref={rootRef} className="relative">
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((was) => !was)}
        className={ICON_BTN}
        aria-label={badgeCount > 0 ? `Notifications (${badgeCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <BellIcon className="size-5" aria-hidden="true" />
        {badgeCount > 0 ? (
          <span
            aria-hidden="true"
            className={cn(
              chromeText.tight,
              'absolute -end-0.5 -top-0.5 inline-flex min-w-[1rem] items-center justify-center rounded-full bg-accent px-1 font-bold tabular-nums leading-4 text-accent-contrast shadow-xs',
            )}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        ) : null}
      </button>

      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-modal="false"
              aria-label="Notification center"
              tabIndex={-1}
              style={position}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.defaultPrevented || isImeComposing(event))
                  return;
                event.preventDefault();
                triggerRef.current?.focus({ preventScroll: true });
                setOpen(false);
              }}
              className="fixed z-[var(--z-popover,400)] flex max-w-[calc(100dvw-1.5rem)] flex-col overflow-y-auto overscroll-contain rounded-lg border border-edge bg-panel text-ink shadow-lg outline-none"
            >
              <NotificationInboxHeader
                unreadCount={
                  moduleFilter === 'all' || tab !== 'inbox' ? badgeCount : (group?.unread ?? 0)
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
                  {productMode === 'jobs' &&
                  (moduleFilter === 'all' || moduleFilter === 'jobs') &&
                  extraNotifications.setHost ? (
                    <div ref={extraNotifications.setHost} className="empty:hidden" />
                  ) : null}
                  <NotificationInboxPanel
                    activityId={activityId}
                    activityRef={activityRef}
                    unreadToggleRef={unreadToggleRef}
                    panelRef={panelRef}
                    scope={scope}
                    inboxScope={inbox?.scope}
                    moduleFilter={moduleFilter}
                    sourceLabel={sourceLabel}
                    moduleFilters={moduleFilters}
                    unreadOnly={unreadOnly}
                    loading={loading}
                    inboxFailed={inboxFailed}
                    items={items}
                    readError={readError}
                    showPreviews={showPreviews}
                    markingId={markingId}
                    busyAll={busyAll}
                    page={page}
                    pageCount={pageCount}
                    total={group?.total}
                    onModuleFilterChange={(source) => {
                      if (source !== moduleFilter) setPage(0);
                      setModuleFilter(source);
                    }}
                    onToggleUnreadOnly={() => {
                      setPage(0);
                      setUnreadOnly((previous) => !previous);
                    }}
                    onRetry={() => setInboxReload((value) => value + 1)}
                    onOpenItem={(notification, button) => void handleOpenItem(notification, button)}
                    onPageChange={(next) => {
                      focusPage.current = next !== page;
                      setPage(next);
                    }}
                  />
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
