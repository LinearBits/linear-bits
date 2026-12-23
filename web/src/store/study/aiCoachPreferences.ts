import { useCallback, useSyncExternalStore } from 'react';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createKeyedStore, type KeyedStore } from '@/store/createKeyedStore';
import { STORAGE_KEYS } from '@/store/storageKeys';

const AI_COACH_OPT_IN_EVENT = 'linear-pad:ai-coach-opt-in-changed';

interface AiCoachPreferencesState {
  readonly snapshots: KeyedStore<boolean>;
  readonly memoryOverrides: Map<string, boolean>;
  subscriptions: number;
  onStorage: (event: StorageEvent) => void;
  onLocalChange: (event: Event) => void;
}

const AI_COACH_PREFS_TOKEN = createRuntimeToken<AiCoachPreferencesState>(
  'store/study/aiCoachPreferences',
);

function stateOf(runtime: AppRuntime): AiCoachPreferencesState {
  return runtime.get(AI_COACH_PREFS_TOKEN, (rt) => {
    const state: AiCoachPreferencesState = {
      snapshots: createKeyedStore<boolean>({ notify: 'sync', maxEntries: 16 }),
      memoryOverrides: new Map(),
      subscriptions: 0,
      onStorage(event: StorageEvent) {
        const key = event.key;
        const prefix = STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT('');
        if (key !== null && !key.startsWith(prefix)) return;
        if (key?.startsWith(prefix)) {
          state.memoryOverrides.delete(key.slice(prefix.length));
        }
        state.snapshots.clear();
      },
      onLocalChange(event: Event) {
        const detail = (event as CustomEvent<{ accountId: string; enabled: boolean }>).detail;
        if (!detail || typeof detail.accountId !== 'string') return;
        state.snapshots.set(detail.accountId, detail.enabled);
      },
    };
    rt.onAccountReset(() => {
      state.memoryOverrides.clear();
      state.snapshots.clear();
    });
    return state;
  });
}

function readStored(accountId: string, state?: AiCoachPreferencesState): boolean {
  if (!accountId) return false;
  const override = state?.memoryOverrides.get(accountId);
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

function snapshot(accountId: string, runtime: AppRuntime = currentAppRuntime()): boolean {
  const state = stateOf(runtime);
  const cached = state.snapshots.get(accountId);
  if (cached !== null) return cached;
  const value = readStored(accountId, state);
  if (accountId) state.snapshots.seed(accountId, value);
  return value;
}

function subscribe(runtime: AppRuntime, accountId: string, listener: () => void): () => void {
  if (!accountId) return () => {};
  const state = stateOf(runtime);
  if (state.subscriptions++ === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', state.onStorage);
    window.addEventListener(AI_COACH_OPT_IN_EVENT, state.onLocalChange);
  }
  const unsubscribe = state.snapshots.subscribe(accountId, listener);
  return () => {
    unsubscribe();
    state.subscriptions -= 1;
    if (state.subscriptions === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', state.onStorage);
      window.removeEventListener(AI_COACH_OPT_IN_EVENT, state.onLocalChange);
    }
  };
}

export function readAiCoachOptIn(
  accountId: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return snapshot(accountId ?? '', runtime);
}

export function setAiCoachOptIn(
  accountId: string | null,
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!accountId) return;
  const state = stateOf(runtime);
  const store = safeLocalStorage();
  if (store) {
    try {
      const key = STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT(accountId);
      store.setItem(key, enabled ? '1' : '0');
      if (store.getItem(key) === (enabled ? '1' : '0')) state?.memoryOverrides.delete(accountId);
      else state?.memoryOverrides.set(accountId, enabled);
    } catch {
      state?.memoryOverrides.set(accountId, enabled);
    }
  } else {
    state?.memoryOverrides.set(accountId, enabled);
  }
  if (state) state.snapshots.set(accountId, enabled);
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<{ accountId: string; enabled: boolean }>(AI_COACH_OPT_IN_EVENT, {
        detail: { accountId, enabled },
      }),
    );
  }
}

export function useAiCoachOptIn(accountId: string | null): boolean {
  const runtime = useAppRuntime();
  const subscribeAccount = useCallback(
    (listener: () => void) => subscribe(runtime, accountId ?? '', listener),
    [accountId, runtime],
  );
  const getSnapshot = useCallback(() => readAiCoachOptIn(accountId, runtime), [accountId, runtime]);
  return useSyncExternalStore(subscribeAccount, getSnapshot, () => false);
}

export function resetAiCoachPreferencesForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.memoryOverrides.clear();
  state.snapshots.clear();
}
