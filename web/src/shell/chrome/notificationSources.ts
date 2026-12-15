import { useEffect, useMemo, useState } from 'react';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { canAccessExtension } from '@/lib/extensions/access';
import type { OwnedNotification } from '@/lib/extensions/contributions';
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
    description: 'Learn milestones and HR certification sync updates',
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
];

type GatedNotification = OwnedNotification & {
  isEnabled: (flags: { isFlagEnabled(key: string): boolean }) => boolean;
};

/**
 * Merges baseline notification filters/events with dynamic backend sources
 * (`GET /api/notifications/sources`) and installed `@linearbits/sdk` modules.
 */
export function useNotificationSources(open: boolean) {
  const [serverSources, setServerSources] = useState<NotificationSourceSpec[] | null>(null);
  const [moduleNotifications, setModuleNotifications] = useState<readonly GatedNotification[]>([]);
  const extensionAccess = useExtensionViewerAccess();

  useEffect(() => {
    if (!open || moduleNotifications.length > 0) return;
    let active = true;
    void import('@/lib/extensions/contributions')
      .then((m) => {
        if (active && typeof m.getGatedExtensionNotifications === 'function') {
          setModuleNotifications(m.getGatedExtensionNotifications());
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, moduleNotifications.length]);

  useEffect(() => {
    if (!open || serverSources !== null || typeof fetchNotificationSources !== 'function') return;
    const controller = new AbortController();
    void fetchNotificationSources(controller.signal)
      .then((res) => {
        if (res.ok && res.data) {
          setServerSources(res.data);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [open, serverSources]);

  const activeModuleNotifications = useMemo(() => {
    return moduleNotifications.filter(
      (entry) =>
        entry.isEnabled(extensionAccess) &&
        canAccessExtension(entry.moduleAccess, extensionAccess.viewer),
    );
  }, [extensionAccess, moduleNotifications]);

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
    return merged;
  }, [activeModuleNotifications, serverSources]);

  const preferenceEvents = useMemo(() => {
    const seen = new Set<string>(DEFAULT_PREFERENCE_EVENTS.map((e) => e.event));
    const merged = [...DEFAULT_PREFERENCE_EVENTS];
    for (const src of serverSources ?? []) {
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
    return merged;
  }, [activeModuleNotifications, serverSources]);

  return { moduleFilters, preferenceEvents };
}
