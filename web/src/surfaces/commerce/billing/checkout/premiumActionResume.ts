import { useEffect } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { memoryRoomsHashBody } from '@/lib/navigation/memoryRoomsRoute';
import { pagePath } from '@/lib/navigation/appRoute';
import {
  normalizePremiumActionIntent,
  type PremiumActionIntent,
} from '@/store/billing/premiumActionIntent';
import {
  clearPendingPremiumAction,
  currentPremiumReturnPath,
  readPendingPremiumAction,
  storePendingPremiumAction,
} from './pendingPremiumAction';

export type PremiumActionIntentHandler = (intent: PremiumActionIntent) => boolean;

type QueuedIntent = Readonly<{ intent: PremiumActionIntent; returnPath: string }>;

interface PremiumActionResumeStore {
  queued: QueuedIntent | null;
  handlers: Set<PremiumActionIntentHandler>;
}

const PREMIUM_ACTION_RESUME_TOKEN = createRuntimeToken<PremiumActionResumeStore>(
  'commerce/premiumActionResume',
);

function resumeStore(runtime: AppRuntime): PremiumActionResumeStore {
  return runtime.get(PREMIUM_ACTION_RESUME_TOKEN, (rt) => {
    const store: PremiumActionResumeStore = { queued: null, handlers: new Set() };
    onAccountDeparture(rt, () => {
      store.queued = null;
    });
    return store;
  });
}

function flush(store: PremiumActionResumeStore): void {
  const current = store.queued;
  if (!current) return;
  if (currentPremiumReturnPath() !== current.returnPath) {
    store.queued = null;
    return;
  }
  for (const handler of [...store.handlers]) {
    store.queued = null;
    try {
      if (handler(current.intent)) return;
    } catch {
      // A remounted handler may retry; checkout restoration must not crash the route.
    }
    store.queued = current;
  }
}

export function queuePremiumActionIntent(
  intent: unknown,
  returnPath: string,
  runtime: AppRuntime,
): boolean {
  const normalized = normalizePremiumActionIntent(intent);
  if (!normalized || currentPremiumReturnPath() !== returnPath) return false;
  const store = resumeStore(runtime);
  store.queued = { intent: normalized, returnPath };
  flush(store);
  return true;
}

export function registerPremiumActionIntentHandler(
  handler: PremiumActionIntentHandler,
  runtime: AppRuntime,
): () => void {
  const store = resumeStore(runtime);
  store.handlers.add(handler);
  flush(store);
  return () => store.handlers.delete(handler);
}

export function usePremiumActionIntentHandler(handler: PremiumActionIntentHandler): void {
  const runtime = useAppRuntime();
  useEffect(() => registerPremiumActionIntentHandler(handler, runtime), [handler, runtime]);
}

/**
 * Leave `/subscribed` for the route that was locked. In-page actions (a debug
 * trace, for example) queue only after the URL matches, so a handler on the
 * destination can run them. Content and room intents navigate to their own URL.
 */
export function resumePendingPremiumAction(
  navigate: (url: string) => void,
  runtime: AppRuntime,
): boolean {
  const pending = readPendingPremiumAction();
  if (!pending) return false;
  const destination = pending.intent ? premiumActionIntentDestination(pending.intent) : null;
  const target = destination ?? pending.returnPath;
  clearPendingPremiumAction();
  navigate(target);
  if (currentPremiumReturnPath() !== target) {
    storePendingPremiumAction(pending.planId, pending.returnPath, pending.intent ?? undefined);
    return false;
  }
  if (!destination && pending.intent) {
    queuePremiumActionIntent(pending.intent, pending.returnPath, runtime);
  }
  return true;
}

/** Actions whose complete target is representable as a safe first-party URL. */
export function premiumActionIntentDestination(intent: PremiumActionIntent): string | null {
  switch (intent.kind) {
    case 'open-problem': {
      const params = new URLSearchParams({ item: intent.itemId, focus: 'problem' });
      return `${pagePath('workspace')}?${params.toString()}`;
    }
    case 'open-memory-room':
      return `${memoryHubPath('rooms')}#${memoryRoomsHashBody({
        problemId: intent.itemId,
        view: 'room',
      })}`;
    case 'compare-memory-room':
      return `${memoryHubPath('rooms')}#${memoryRoomsHashBody({
        problemId: intent.itemId,
        compareId: intent.compareItemId,
        view: intent.view,
      })}`;
    default:
      return null;
  }
}

/** @internal */
export function resetPremiumActionResumeForTests(runtime: AppRuntime): void {
  const store = resumeStore(runtime);
  store.queued = null;
  store.handlers.clear();
}
