/**
 * Binds the submission-history contract (platform/api/submissions) to the platform
 * REST client. Kept apart from the contract itself because `lib` may not import
 * `platform`, and because a signed-out or offline learner has to fall through to
 * the local run-history tier rather than see an error.
 */
import { createSubmissionsApi, type SubmissionsApi } from '@/platform/api/submissions';
import { platformFetchResult, platformSyncRequest } from '@/platform';
import { getPlatformFetchAudience } from '@/platform/api/platformClient';

const listenersByItem = new Map<string, Set<() => void>>();

export function subscribeSubmissionHistory(itemId: string, listener: () => void): () => void {
  const listeners = listenersByItem.get(itemId) ?? new Set<() => void>();
  listenersByItem.set(itemId, listeners);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && listenersByItem.get(itemId) === listeners)
      listenersByItem.delete(itemId);
  };
}

const api = createSubmissionsApi({
  async get(path, signal) {
    const result = await platformFetchResult<unknown>(path, signal ? { signal } : {});
    // A 401 is the ordinary anonymous read, not an outage: both mean "no server
    // tier for this learner", and the caller shows the local history instead.
    return result.ok ? (result.data ?? null) : null;
  },
  async post(path, body) {
    const result = await platformSyncRequest<{ ok?: boolean }>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return result.ok;
  },
});

export const submissionsApi: SubmissionsApi = {
  ...api,
  async record(input) {
    const audience = getPlatformFetchAudience();
    const saved = await api.record(input).catch(() => false);
    if (saved && getPlatformFetchAudience() === audience) {
      for (const listener of listenersByItem.get(input.itemId) ?? []) listener();
    }
    return saved;
  },
};
