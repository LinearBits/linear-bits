import { safeSession } from '@/lib/persistence/safeStorage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  normalizePremiumActionIntent,
  type PremiumActionIntent,
} from '@/store/billing/premiumActionIntent';

const VERSION = 2;
const MAX_AGE_MS = 30 * 60 * 1000;

export type PendingPremiumAction = Readonly<{
  v: typeof VERSION;
  planId: string;
  returnPath: string;
  intent: PremiumActionIntent | null;
  storedAt: number;
}>;

function cleanReturnPath(value: string | undefined): string | null {
  if (typeof window === 'undefined' || !value?.trim()) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    url.searchParams.delete('auth');
    url.searchParams.delete('auth_error');
    url.searchParams.delete('billing');
    url.searchParams.delete('credits');
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function currentPremiumReturnPath(): string | null {
  return typeof window === 'undefined' ? null : cleanReturnPath(window.location.href);
}

export function premiumActionReturnUrls(
  returnPath: string | undefined,
): { success_url: string; cancel_url: string } | undefined {
  const clean = cleanReturnPath(returnPath);
  if (!clean || typeof window === 'undefined') return undefined;
  const cancel = new URL(clean, window.location.origin);
  cancel.searchParams.set('billing', 'cancel');
  return {
    success_url: `${window.location.origin}/subscribed?billing=success`,
    cancel_url: cancel.href,
  };
}

export function storePendingPremiumAction(
  planId: string | undefined,
  returnPath: string,
  intent?: PremiumActionIntent,
): void {
  const clean = cleanReturnPath(returnPath);
  if (!clean || typeof window === 'undefined') return;
  const pending: PendingPremiumAction = {
    v: VERSION,
    planId: planId?.trim() || 'pro',
    returnPath: clean,
    intent: normalizePremiumActionIntent(intent),
    storedAt: Date.now(),
  };
  safeSession.setItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION, JSON.stringify(pending));
}

export function clearPendingPremiumAction(): void {
  safeSession.removeItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION);
}

export function hasPendingPremiumAction(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(safeSession.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION))
  );
}

export function readPendingPremiumAction(): PendingPremiumAction | null {
  if (typeof window === 'undefined') return null;
  const raw = safeSession.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingPremiumAction>;
    const returnPath = cleanReturnPath(value.returnPath);
    const intent = value.intent === null ? null : normalizePremiumActionIntent(value.intent);
    if (
      value.v !== VERSION ||
      typeof value.planId !== 'string' ||
      !value.planId.trim() ||
      typeof value.storedAt !== 'number' ||
      !Number.isFinite(value.storedAt) ||
      Date.now() - value.storedAt > MAX_AGE_MS ||
      value.storedAt > Date.now() + 60_000 ||
      !returnPath ||
      (value.intent !== null && !intent)
    ) {
      clearPendingPremiumAction();
      return null;
    }
    return {
      v: VERSION,
      planId: value.planId.trim(),
      returnPath,
      // Older checkouts saved a start command. Restore the plan and let the learner start the clock.
      intent: intent?.kind === 'start-timed-assessment' ? null : intent,
      storedAt: value.storedAt,
    };
  } catch {
    clearPendingPremiumAction();
    return null;
  }
}
