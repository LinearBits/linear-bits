import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * "An account was just created here" — held until the app chrome has said what
 * that account now holds.
 *
 * The allowance is quoted BEFORE sign-up (the wall, the sign-up panel) and was
 * never mentioned after it: the panel closed, a number appeared in the header,
 * and the one moment a new member is actually looking for what they got passed
 * in silence. This latch is the hand-off between the auth layer, which is the
 * only place that knows the server said "created", and the wallet notice, which
 * is the only place that knows the balance.
 *
 * sessionStorage, not memory: an OAuth sign-up leaves the SPA and comes back to
 * the same tab, and the latch has to survive that reload. Not localStorage: the
 * welcome belongs to the tab that signed up, not to every tab this browser ever
 * opens afterwards.
 */
const WALLET_WELCOME_EVENT = 'linear-pad:wallet-welcome-changed';

interface WalletWelcomeState {
  memoryLatch: boolean;
}

const WALLET_WELCOME_TOKEN = createRuntimeToken<WalletWelcomeState>(
  'store/acquisition/walletWelcome',
);

function stateOf(runtime: AppRuntime): WalletWelcomeState {
  return runtime.get(WALLET_WELCOME_TOKEN, (rt) => {
    const state: WalletWelcomeState = { memoryLatch: false };
    rt.onAccountReset(() => {
      state.memoryLatch = false;
    });
    return state;
  });
}

function emit(): void {
  if (typeof window !== 'undefined' && typeof Event === 'function') {
    window.dispatchEvent(new Event(WALLET_WELCOME_EVENT));
  }
}

function readLatch(runtime: AppRuntime = currentAppRuntime()): boolean {
  if (stateOf(runtime).memoryLatch) return true;
  try {
    return globalThis.sessionStorage?.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME) === '1';
  } catch {
    // Private mode: the per-runtime latch still covers the in-place sign-up.
    return false;
  }
}

/** Called by the auth layer when the SERVER reports a brand-new account. */
export function markWalletWelcomePending(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) stateOf(runtime).memoryLatch = true;
  try {
    globalThis.sessionStorage?.setItem(STORAGE_KEYS.PENDING_WALLET_WELCOME, '1');
  } catch {
    // Best-effort; see readLatch.
  }
  emit();
}

/** The welcome was shown and answered, or the session it belonged to ended. */
export function clearWalletWelcome(runtime: AppRuntime = currentAppRuntime()): void {
  const was = readLatch(runtime);
  if (runtime) stateOf(runtime).memoryLatch = false;
  try {
    globalThis.sessionStorage?.removeItem(STORAGE_KEYS.PENDING_WALLET_WELCOME);
  } catch {
    // Nothing to clear.
  }
  if (was) emit();
}

function subscribe(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(WALLET_WELCOME_EVENT, handler);
  return () => {
    window.removeEventListener(WALLET_WELCOME_EVENT, handler);
  };
}

export function useWalletWelcomePending(): boolean {
  const runtime = useAppRuntime();
  const getSnapshot = useCallback(() => readLatch(runtime), [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** @internal */
export function resetWalletWelcomeForTests(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) stateOf(runtime).memoryLatch = false;
  try {
    globalThis.sessionStorage?.removeItem(STORAGE_KEYS.PENDING_WALLET_WELCOME);
  } catch {
    // Nothing to clear.
  }
}
