import { safeSession } from '@/lib/persistence/safeStorage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const MAX_AGE_MS = 60 * 60 * 1000;

/** What a buyer typed, kept while they sign in or step out to Stripe. */
export interface OrderDraft {
  interval: string;
  seats: string;
  name: string;
}

export function saveOrderDraft(draft: OrderDraft): void {
  safeSession.setItem(
    STORAGE_KEYS.PENDING_COMPANY_ORDER,
    JSON.stringify({ ...draft, storedAt: Date.now() }),
  );
}

export function readOrderDraft(): OrderDraft | null {
  const raw = safeSession.getItem(STORAGE_KEYS.PENDING_COMPANY_ORDER);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<OrderDraft & { storedAt: number }> | null;
    if (
      typeof value?.interval !== 'string' ||
      typeof value.seats !== 'string' ||
      typeof value.name !== 'string' ||
      typeof value.storedAt !== 'number' ||
      Date.now() - value.storedAt > MAX_AGE_MS
    ) {
      return null;
    }
    return { interval: value.interval, seats: value.seats, name: value.name };
  } catch {
    return null;
  }
}
