import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckIcon } from 'lucide-react';
import { queryClient } from '@/platform/api/query/queryClient';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { cn } from '@/lib/utils/cn';
import {
  fetchNotificationPreferences,
  upsertNotificationPreference,
  type NotificationPreference,
} from '@/platform/api/notificationsApi';

export function useNotificationPreferences(active: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<string>();
  const [saveError, setSaveError] = useState<string>();

  const queryKey = ['notifications', 'preferences', attempt];
  const prefsQuery = useQuery<NotificationPreference[]>(
    {
      queryKey,
      queryFn: async ({ signal }) => {
        const res = await fetchNotificationPreferences(signal);
        if (!res.ok || !res.data) throw new Error('preferences-load-failed');
        return res.data;
      },
      enabled: active,
      staleTime: Infinity,
      gcTime: Infinity,
    },
    queryClient,
  );

  const prefs = prefsQuery.data ?? [];
  const loaded = prefsQuery.isSuccess;
  const failed = !loaded && prefsQuery.isError;

  const isEnabled = (eventName: string) =>
    prefs.find((p) => p.workspace === 'all' && p.event === eventName && p.channel === 'in_app')
      ?.enabled ?? true;

  const toggle = async (eventName: string) => {
    if (saving) return;
    const enabled = !isEnabled(eventName);
    const updated: NotificationPreference = {
      workspace: 'all',
      event: eventName,
      channel: 'in_app',
      cadence: enabled ? 'immediate' : 'off',
      enabled,
    };
    setSaving(eventName);
    setSaveError(undefined);
    const res = await upsertNotificationPreference(updated).catch(() => null);
    if (res?.ok) {
      const isUpdatedPreference = (pref: NotificationPreference) =>
        pref.workspace === 'all' && pref.event === eventName && pref.channel === 'in_app';
      queryClient.setQueryData<NotificationPreference[]>(queryKey, (current = []) => {
        return res.data?.some(isUpdatedPreference)
          ? res.data
          : [...current.filter((pref) => !isUpdatedPreference(pref)), updated];
      });
    } else {
      setSaveError('Your preference couldn’t be saved. Try changing it again.');
    }
    setSaving(undefined);
  };

  return {
    loaded,
    failed,
    saving,
    saveError,
    isEnabled,
    toggle,
    retry: () => setAttempt((n) => n + 1),
  };
}

export function NotificationPreferences({
  events,
  preferences,
  onRetryFocus,
}: {
  events: readonly { event: string; label: string; description: string }[];
  preferences: ReturnType<typeof useNotificationPreferences>;
  onRetryFocus: () => void;
}) {
  const idPrefix = useId();
  return (
    <div className="min-h-24 divide-y divide-edge/60 overflow-y-auto overscroll-contain p-2">
      {preferences.failed ? (
        <div className="px-3 py-4 text-center">
          <p role="alert" className="text-xs text-bad">
            Notification preferences couldn’t load.
          </p>
          <button
            tabIndex={0}
            type="button"
            className="mt-2 min-h-11 rounded-lg border border-edge px-3 text-xs font-semibold text-ink transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => {
              onRetryFocus();
              preferences.retry();
            }}
          >
            Retry preferences
          </button>
        </div>
      ) : !preferences.loaded ? (
        <p role="status" className="px-3 py-4 text-center text-xs text-ink3">
          Loading preferences…
        </p>
      ) : null}
      {preferences.saveError ? (
        <p role="alert" className="px-3 py-2 text-xs text-bad">
          {preferences.saveError}
        </p>
      ) : null}
      {preferences.loaded &&
        events.map((entry) => {
          const enabled = preferences.isEnabled(entry.event);
          const labelId = `${idPrefix}-${entry.event}-label`;
          const descId = `${idPrefix}-${entry.event}-desc`;
          return (
            <div
              key={entry.event}
              className="flex items-start justify-between gap-3 rounded-lg px-2 py-2.5 transition hover:bg-panel2/50"
            >
              <span className="min-w-0 break-words">
                <span id={labelId} className="block text-xs font-medium text-ink">
                  {entry.label}
                </span>
                <span id={descId} className={cn(chromeText.tight, 'mt-0.5 block text-ink3')}>
                  {entry.description}
                </span>
              </span>
              <button
                tabIndex={preferences.saving ? -1 : 0}
                type="button"
                role="switch"
                aria-labelledby={labelId}
                aria-describedby={descId}
                aria-checked={enabled}
                aria-busy={preferences.saving === entry.event}
                disabled={Boolean(preferences.saving)}
                onClick={() => void preferences.toggle(entry.event)}
                className={cn(
                  'mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60',
                  enabled
                    ? 'border-accent bg-accent justify-end pr-0.5'
                    : 'border-edge bg-panel2 justify-start pl-0.5',
                )}
              >
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-panel text-accent shadow-xs">
                  {enabled ? <CheckIcon className="size-2.5" aria-hidden="true" /> : null}
                </span>
              </button>
            </div>
          );
        })}
    </div>
  );
}
