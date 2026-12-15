import { useCallback, useSyncExternalStore } from 'react';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { createKeyedStore } from '@/store/createKeyedStore';
import { STORAGE_KEYS } from '@/store/storageKeys';

const snapshots = createKeyedStore<boolean>({ notify: 'sync', maxEntries: 16 });
const memoryOverrides = new Map<string, boolean>();
let subscriptions = 0;

function readStored(accountId: string): boolean {
  if (!accountId) return false;
  const override = memoryOverrides.get(accountId);
  if (override !== undefined) return override;
  const store = safeLocalStorage();
  if (!store) return false;
  try {
    const scoped = store.getItem(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT(accountId));
    if (scoped === '0') return false;
    return true;
  } catch {
    return false;
  }
}

function snapshot(accountId: string): boolean {
  const cached = snapshots.get(accountId);
  if (cached !== null) return cached;
  const value = readStored(accountId);
  if (accountId) snapshots.seed(accountId, value);
  return value;
}

function onStorage(event: StorageEvent): void {
  const key = event.key;
  if (key !== null && !key.startsWith(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT(''))) return;
  if (key?.startsWith(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT(''))) {
    memoryOverrides.delete(key.slice(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT('').length));
  }
  snapshots.clear();
}

function subscribe(accountId: string, listener: () => void): () => void {
  if (!accountId) return () => {};
  if (subscriptions++ === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  const unsubscribe = snapshots.subscribe(accountId, listener);
  return () => {
    unsubscribe();
    subscriptions -= 1;
    if (subscriptions === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function readAiCoachOptIn(accountId: string | null): boolean {
  return snapshot(accountId ?? '');
}

export function setAiCoachOptIn(accountId: string | null, enabled: boolean): void {
  if (!accountId) return;
  const store = safeLocalStorage();
  if (store) {
    try {
      const key = STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT(accountId);
      store.setItem(key, enabled ? '1' : '0');
      if (store.getItem(key) === (enabled ? '1' : '0')) memoryOverrides.delete(accountId);
      else memoryOverrides.set(accountId, enabled);
    } catch {
      memoryOverrides.set(accountId, enabled);
    }
  } else {
    memoryOverrides.set(accountId, enabled);
  }
  snapshots.set(accountId, enabled);
}

export function useAiCoachOptIn(accountId: string | null): boolean {
  const subscribeAccount = useCallback(
    (listener: () => void) => subscribe(accountId ?? '', listener),
    [accountId],
  );
  const getSnapshot = useCallback(() => readAiCoachOptIn(accountId), [accountId]);
  return useSyncExternalStore(subscribeAccount, getSnapshot, () => false);
}

export function resetAiCoachPreferencesForTests(): void {
  memoryOverrides.clear();
  snapshots.clear();
}
