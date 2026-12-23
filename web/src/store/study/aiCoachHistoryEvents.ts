import { STORAGE_KEYS } from '@/store/storageKeys';

export interface AiCoachHistoryDeletion {
  accountId: string;
  historyId?: string;
}

const DELETION_EVENT = 'linear-pad:ai-coach-history-deletion';

function isValidDeletion(value: unknown): value is AiCoachHistoryDeletion {
  if (!value || typeof value !== 'object') return false;
  const { accountId, historyId } = value as Partial<AiCoachHistoryDeletion>;
  if (typeof accountId !== 'string' || !accountId || accountId.length > 160) return false;
  if (historyId !== undefined && (typeof historyId !== 'string' || historyId.length > 160)) {
    return false;
  }
  return true;
}

export function subscribeAiCoachHistoryDeletion(
  listener: (event: AiCoachHistoryDeletion) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocal = (event: Event) => {
    const detail: unknown = (event as CustomEvent<unknown>).detail;
    if (!isValidDeletion(detail)) return;
    listener(
      detail.historyId
        ? { accountId: detail.accountId, historyId: detail.historyId }
        : { accountId: detail.accountId },
    );
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEYS.AI_COACH_HISTORY_INVALIDATION || !event.newValue) return;
    try {
      const deletion: unknown = JSON.parse(event.newValue);
      if (!isValidDeletion(deletion)) return;
      listener(
        deletion.historyId
          ? { accountId: deletion.accountId, historyId: deletion.historyId }
          : { accountId: deletion.accountId },
      );
    } catch {
      return;
    }
  };
  window.addEventListener(DELETION_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DELETION_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export function publishAiCoachHistoryDeletion(event: AiCoachHistoryDeletion): void {
  if (typeof window === 'undefined') return;
  if (typeof CustomEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<AiCoachHistoryDeletion>(DELETION_EVENT, { detail: event }),
    );
  }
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
