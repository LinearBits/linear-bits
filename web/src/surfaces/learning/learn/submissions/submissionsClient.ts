/**
 * Binds the submission-history contract (platform/api/submissions) to the platform
 * REST client. Kept apart from the contract itself because `lib` may not import
 * `platform`, and because a signed-out or offline learner has to fall through to
 * the local run-history tier rather than see an error.
 */
import { createSubmissionsApi, type SubmissionsApi } from '@/platform/api/submissions';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { platformFetchResult, platformSyncRequest } from '@/platform';
import { getPlatformFetchAudience } from '@/platform/api/platformClient';

const SUBMISSION_LISTENERS_TOKEN = createRuntimeToken<Map<string, Set<() => void>>>(
  'learning/submissionHistoryListeners',
);

function listenersMap(runtime: AppRuntime): Map<string, Set<() => void>> {
  return runtime.get(SUBMISSION_LISTENERS_TOKEN, (rt) => {
    const map = new Map<string, Set<() => void>>();
    rt.onAccountReset(() => map.clear());
    return map;
  });
}

export function subscribeSubmissionHistory(
  runtime: AppRuntime,
  itemId: string,
  listener: () => void,
): () => void {
  const listenersByItem = listenersMap(runtime);
  const listeners = listenersByItem.get(itemId) ?? new Set<() => void>();
  listenersByItem.set(itemId, listeners);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && listenersByItem.get(itemId) === listeners)
      listenersByItem.delete(itemId);
  };
}

export function notifySubmissionHistory(runtime: AppRuntime, itemId: string): void {
  for (const listener of listenersMap(runtime).get(itemId) ?? []) listener();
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

export function recordSubmission(
  input: Parameters<SubmissionsApi['record']>[0],
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  const audience = getPlatformFetchAudience();
  return api
    .record(input)
    .catch(() => false)
    .then((saved) => {
      if (saved && runtime && getPlatformFetchAudience() === audience) {
        notifySubmissionHistory(runtime, input.itemId);
      }
      return saved;
    });
}

export const submissionsApi: SubmissionsApi = {
  ...api,
  record: (input) => recordSubmission(input),
};
