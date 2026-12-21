import type { ActiveProductMode } from '@/lib/navigation/productMode';
import { platformFetchResult, type PlatformResult } from './platformClient';

type BuiltInNotificationSource =
  'erp' | 'learn' | 'jobs' | 'bookings' | 'support' | 'billing' | 'collab' | 'system';

export type NotificationSourceModule = BuiltInNotificationSource | (string & {});

interface NotificationSourceEventSpec {
  event: string;
  label: string;
  description?: string;
  defaultEnabled?: boolean;
}

export interface NotificationSourceSpec {
  module: NotificationSourceModule;
  label: string;
  events?: NotificationSourceEventSpec[];
}

export interface UnifiedNotification {
  id: string;
  tenantId: string;
  companyId?: string;
  profileId: string;
  sourceModule: NotificationSourceModule;
  eventType: string;
  title: string;
  message: string;
  type?: string;
  priority?: string;
  isRead: boolean;
  readAt?: string | null;
  actionUrl?: string;
  entityType?: string;
  entityId?: string;
  entityName?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationListResponse {
  notifications: UnifiedNotification[];
  unreadCount: number;
  total: number;
}

export interface NotificationPreference {
  id?: string;
  workspace: 'candidate' | 'personal' | 'organization' | 'all';
  event: string;
  channel: 'in_app' | 'email' | 'web_push';
  cadence: 'immediate' | 'daily' | 'weekly' | 'off';
  enabled: boolean;
  timezone?: string;
  updatedAt?: string;
}

export async function fetchNotifications(
  opts: {
    sourceModule?: NotificationSourceModule | 'all';
    scope?: ActiveProductMode;
    unreadOnly?: boolean;
    /** Only `unreadCount` is wanted; the server then skips reading the list. */
    countOnly?: boolean;
    limit?: number;
    offset?: number;
  } = {},
  signal?: AbortSignal,
): Promise<PlatformResult<NotificationListResponse>> {
  const params = new URLSearchParams();
  if (opts.sourceModule && opts.sourceModule !== 'all') {
    params.set('source_module', opts.sourceModule);
  }
  if (opts.scope) {
    params.set('scope', opts.scope);
  }
  if (opts.unreadOnly) params.set('unread_only', 'true');
  if (opts.countOnly) params.set('count_only', 'true');
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.offset) params.set('offset', String(opts.offset));
  const qs = params.toString();
  const res = await platformFetchResult<NotificationListResponse>(
    `/api/notifications${qs ? `?${qs}` : ''}`,
    signal ? { signal } : {},
  );
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: {
      notifications: res.data?.notifications ?? [],
      unreadCount: typeof res.data?.unreadCount === 'number' ? res.data.unreadCount : 0,
      total: typeof res.data?.total === 'number' ? res.data.total : 0,
    },
  };
}

export async function markNotificationRead(
  id: string,
): Promise<PlatformResult<{ ok: boolean; unreadCount: number }>> {
  return platformFetchResult<{ ok: boolean; unreadCount: number }>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    { method: 'POST' },
  );
}

export async function markAllNotificationsRead(
  sourceModule?: NotificationSourceModule | 'all',
): Promise<PlatformResult<{ ok: boolean; updated: number; unreadCount: number }>> {
  return platformFetchResult<{ ok: boolean; updated: number; unreadCount: number }>(
    '/api/notifications/read-all',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sourceModule && sourceModule !== 'all' ? { sourceModule } : {}),
    },
  );
}

export async function fetchNotificationPreferences(
  signal?: AbortSignal,
): Promise<PlatformResult<NotificationPreference[]>> {
  const res = await platformFetchResult<{ preferences: NotificationPreference[] }>(
    '/api/notifications/preferences',
    signal ? { signal } : {},
  );
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: res.data?.preferences ?? [],
  };
}

export async function fetchNotificationSources(
  signal?: AbortSignal,
): Promise<PlatformResult<NotificationSourceSpec[]>> {
  const res = await platformFetchResult<{ sources: NotificationSourceSpec[] }>(
    '/api/notifications/sources',
    signal ? { signal } : {},
  );
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: res.data?.sources ?? [],
  };
}

export async function upsertNotificationPreference(
  pref: NotificationPreference,
): Promise<PlatformResult<NotificationPreference[]>> {
  const res = await platformFetchResult<{ preferences: NotificationPreference[] }>(
    '/api/notifications/preferences',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pref),
    },
  );
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: res.data?.preferences ?? [],
  };
}
