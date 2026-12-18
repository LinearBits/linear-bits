import { useEffect } from 'react';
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

let queued: QueuedIntent | null = null;
const handlers = new Set<PremiumActionIntentHandler>();

function flush(): void {
  const current = queued;
  if (!current) return;
  if (currentPremiumReturnPath() !== current.returnPath) {
    queued = null;
    return;
  }
  for (const handler of [...handlers]) {
    queued = null;
    try {
      if (handler(current.intent)) return;
    } catch {
      // A remounted handler may retry; checkout restoration must not crash the route.
    }
    queued = current;
  }
}

export function queuePremiumActionIntent(intent: unknown, returnPath: string): boolean {
  const normalized = normalizePremiumActionIntent(intent);
  if (!normalized || currentPremiumReturnPath() !== returnPath) return false;
  queued = { intent: normalized, returnPath };
  flush();
  return true;
}

export function registerPremiumActionIntentHandler(
  handler: PremiumActionIntentHandler,
): () => void {
  handlers.add(handler);
  flush();
  return () => handlers.delete(handler);
}

export function usePremiumActionIntentHandler(handler: PremiumActionIntentHandler): void {
  useEffect(() => registerPremiumActionIntentHandler(handler), [handler]);
}

/**
 * Leave `/subscribed` for the route that was locked. In-page actions (a debug
 * trace, for example) queue only after the URL matches, so a handler on the
 * destination can run them. Content and room intents navigate to their own URL.
 */
export function resumePendingPremiumAction(navigate: (url: string) => void): boolean {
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
  if (!destination && pending.intent) queuePremiumActionIntent(pending.intent, pending.returnPath);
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
export function resetPremiumActionResumeForTests(): void {
  queued = null;
  handlers.clear();
}
