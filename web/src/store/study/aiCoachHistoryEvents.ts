import { STORAGE_KEYS } from '@/store/storageKeys';

export interface AiCoachHistoryDeletion {
  accountId: string;
  historyId?: string;
}

const listeners = new Set<(event: AiCoachHistoryDeletion) => void>();

function deliver(event: AiCoachHistoryDeletion): void {
  for (const listener of listeners) listener(event);
}

function onStorage(event: StorageEvent): void {
  if (event.key !== STORAGE_KEYS.AI_COACH_HISTORY_INVALIDATION || !event.newValue) return;
  try {
    const deletion: unknown = JSON.parse(event.newValue);
    if (!deletion || typeof deletion !== 'object') return;
    const { accountId, historyId } = deletion as Partial<AiCoachHistoryDeletion>;
    if (typeof accountId !== 'string' || !accountId || accountId.length > 160) return;
    if (historyId !== undefined && (typeof historyId !== 'string' || historyId.length > 160)) {
      return;
    }
    deliver(historyId ? { accountId, historyId } : { accountId });
  } catch {
    return;
  }
}

export function subscribeAiCoachHistoryDeletion(
  listener: (event: AiCoachHistoryDeletion) => void,
): () => void {
  if (listeners.size === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function publishAiCoachHistoryDeletion(event: AiCoachHistoryDeletion): void {
  deliver(event);
  if (typeof window === 'undefined') return;
  try {
    const key = STORAGE_KEYS.AI_COACH_HISTORY_INVALIDATION;
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...event, nonce: `${Date.now()}:${Math.random()}` }),
    );
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}
