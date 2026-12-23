import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryClient } from '@/platform/api/query/queryClient';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { canAccessExtension } from '@/lib/extensions/access';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import { getPlatformModuleBasePath, type OwnedNotification } from '@/lib/extensions/contributions';
import { productModeForPathname } from '@/lib/navigation/productMode';
import {
  fetchNotificationSources,
  type NotificationSourceModule,
  type NotificationSourceSpec,
} from '@/platform/api/notificationsApi';

const DEFAULT_MODULE_FILTERS: ReadonlyArray<{
  key: NotificationSourceModule | 'all';
  label: string;
}> = [
  { key: 'all', label: 'All' },
  { key: 'learn', label: 'Learn' },
  { key: 'erp', label: 'ERP' },
  { key: 'jobs', label: 'Jobs' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'support', label: 'Support' },
  { key: 'billing', label: 'Billing' },
];

const DEFAULT_PREFERENCE_EVENTS: ReadonlyArray<{
  event: string;
  label: string;
  description: string;
}> = [
  {
    event: 'course.completed',
    label: 'Course completions & credentials',
    description: 'Learn milestones and earned credentials',
  },
  {
    event: 'booking.changed',
    label: 'Scheduled meetings & interviews',
    description: 'Confirmations, reschedules, and cancellations',
  },
  {
    event: 'ticket.replied',
    label: 'Support & feedback replies',
    description: 'Operator responses to tickets you reported',
  },
  {
    event: 'erp.activity',
    label: 'ERP workspace activity',
    description: 'Approvals, hiring updates, and workspace alerts',
  },
  {
    event: 'jobs.activity',
    label: 'Jobs pipeline & interview alerts',
    description: 'Follow-up reminders, interviews, and application updates',
  },
];

type GatedNotification = OwnedNotification & {
  isEnabled: (flags: { isFlagEnabled(key: string): boolean }) => boolean;
};

const EMPTY_MODULE_NOTIFICATIONS: readonly GatedNotification[] = [];

/**
 * Merges baseline notification filters/events with dynamic backend sources
 * (`GET /api/notifications/sources`) and installed `@linearbits/sdk` modules.
 */
const ERP_NOTIFICATION_SOURCES = new Set(['erp', 'billing', 'support', 'system']);
const JOBS_NOTIFICATION_SOURCES = new Set(['jobs', 'system']);
const NON_LEARN_NOTIFICATION_SOURCES = new Set(['erp', 'jobs']);

/** True when `sourceModule` belongs in `mode`'s notification center tabs and inbox. */
export function isNotificationSourceAllowedInMode(
  sourceModule: string,
  mode: ActiveProductMode,
): boolean {
  const source = sourceModule.trim().toLowerCase();
  if (!source || source === 'all') return true;
  switch (mode) {
    case 'erp':
      return ERP_NOTIFICATION_SOURCES.has(source);
    case 'jobs':
      return JOBS_NOTIFICATION_SOURCES.has(source);
    case 'learn':
      return !NON_LEARN_NOTIFICATION_SOURCES.has(source);
  }
}

/** True when notification preference `event` belongs in `mode`'s preferences panel. */
function isNotificationEventAllowedInMode(event: string, mode: ActiveProductMode): boolean {
  const prefix = event.trim().toLowerCase().split('.', 1)[0] ?? '';
  switch (mode) {
    case 'erp':
      return (
        prefix === 'erp' || prefix === 'billing' || prefix === 'support' || prefix === 'ticket'
      );
    case 'jobs':
      return prefix === 'jobs';
    case 'learn':
      return prefix !== 'erp' && prefix !== 'jobs';
  }
}

function extensionOwnerMatchesMode(owner: string, mode: ActiveProductMode): boolean {
  const basePath = getPlatformModuleBasePath(owner);
  if (basePath) {
    return productModeForPathname(basePath) === mode;
  }
  return isNotificationSourceAllowedInMode(owner, mode);
}

export function useNotificationSources(open: boolean, mode: ActiveProductMode = 'learn') {
  const extensionAccess = useExtensionViewerAccess();

  const moduleNotificationsQuery = useQuery<readonly GatedNotification[]>(
    {
      queryKey: ['notifications', 'extension-sources'],
      queryFn: async () => {
        const m = await import('@/lib/extensions/contributions');
        return typeof m.getGatedExtensionNotifications === 'function'
          ? m.getGatedExtensionNotifications()
          : [];
      },
      enabled: open,
      staleTime: Infinity,
    },
    queryClient,
  );

  const serverSourcesQuery = useQuery<NotificationSourceSpec[]>(
    {
      queryKey: ['notifications', 'server-sources'],
      queryFn: async ({ signal }) => {
        const res = await fetchNotificationSources(signal);
        if (!res.ok || !res.data) throw new Error('notification-sources-failed');
        return res.data;
      },
      enabled: open && typeof fetchNotificationSources === 'function',
      staleTime: Infinity,
    },
    queryClient,
  );

  const moduleNotifications = moduleNotificationsQuery.data ?? EMPTY_MODULE_NOTIFICATIONS;
  const serverSources = serverSourcesQuery.data ?? null;

  const activeModuleNotifications = useMemo(() => {
    return moduleNotifications.filter(
      (entry) =>
        extensionOwnerMatchesMode(entry.owner, mode) &&
        entry.isEnabled(extensionAccess) &&
        canAccessExtension(entry.moduleAccess, extensionAccess.viewer),
    );
  }, [extensionAccess, mode, moduleNotifications]);

  const moduleFilters = useMemo(() => {
    const seen = new Set<string>(DEFAULT_MODULE_FILTERS.map((f) => f.key));
    const merged = [...DEFAULT_MODULE_FILTERS];
    for (const src of serverSources ?? []) {
      if (!src.module || seen.has(src.module)) continue;
      seen.add(src.module);
      merged.push({ key: src.module, label: src.label || src.module });
    }
    for (const entry of activeModuleNotifications) {
      if (seen.has(entry.owner)) continue;
      seen.add(entry.owner);
      merged.push({ key: entry.owner, label: entry.moduleTitle });
    }
    return merged.filter((item) => {
      if (item.key === 'all') return true;
      const basePath = getPlatformModuleBasePath(item.key);
      return basePath
        ? productModeForPathname(basePath) === mode
        : isNotificationSourceAllowedInMode(item.key, mode);
    });
  }, [activeModuleNotifications, mode, serverSources]);

  const preferenceEvents = useMemo(() => {
    const seen = new Set<string>(DEFAULT_PREFERENCE_EVENTS.map((e) => e.event));
    const merged = [...DEFAULT_PREFERENCE_EVENTS];
    for (const src of serverSources ?? []) {
      if (!isNotificationSourceAllowedInMode(src.module, mode)) continue;
      for (const ev of src.events ?? []) {
        if (!ev.event || seen.has(ev.event)) continue;
        seen.add(ev.event);
        merged.push({
          event: ev.event,
          label: ev.label,
          description: ev.description ?? '',
        });
      }
    }
    for (const entry of activeModuleNotifications) {
      const ev = entry.notification;
      if (!ev.event || seen.has(ev.event)) continue;
      seen.add(ev.event);
      merged.push({
        event: ev.event,
        label: ev.label,
        description: ev.description ?? '',
      });
    }
    return merged.filter((item) => {
      if (activeModuleNotifications.some((entry) => entry.notification.event === item.event)) {
        return true;
      }
      return isNotificationEventAllowedInMode(item.event, mode);
    });
  }, [activeModuleNotifications, mode, serverSources]);

  return { moduleFilters, preferenceEvents };
}

const NOTIF_PREVIEWS_KEY = 'lb:notif-previews';

export function readNotificationPreviews(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(NOTIF_PREVIEWS_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeNotificationPreviews(next: boolean): void {
  try {
    window.localStorage.setItem(NOTIF_PREVIEWS_KEY, next ? '1' : '0');
  } catch {
    // The preview control also works without storage.
  }
}
