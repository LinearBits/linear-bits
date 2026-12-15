import { useSyncExternalStore } from 'react';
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
const listeners = new Set<() => void>();
let memoryLatch = false;

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function readLatch(): boolean {
  if (memoryLatch) return true;
  try {
    return globalThis.sessionStorage?.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME) === '1';
  } catch {
    // Private mode: the in-memory latch still covers the in-place sign-up.
    return false;
  }
}

/** Called by the auth layer when the SERVER reports a brand-new account. */
export function markWalletWelcomePending(): void {
  memoryLatch = true;
  try {
    globalThis.sessionStorage?.setItem(STORAGE_KEYS.PENDING_WALLET_WELCOME, '1');
  } catch {
    // Best-effort; see readLatch.
  }
  emit();
}

/** The welcome was shown and answered, or the session it belonged to ended. */
export function clearWalletWelcome(): void {
  const was = readLatch();
  memoryLatch = false;
  try {
    globalThis.sessionStorage?.removeItem(STORAGE_KEYS.PENDING_WALLET_WELCOME);
  } catch {
    // Nothing to clear.
  }
  if (was) emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWalletWelcomePending(): boolean {
  return useSyncExternalStore(subscribe, readLatch, () => false);
}

/** @internal */
export function resetWalletWelcomeForTests(): void {
  memoryLatch = false;
  listeners.clear();
  try {
    globalThis.sessionStorage?.removeItem(STORAGE_KEYS.PENDING_WALLET_WELCOME);
  } catch {
    // Nothing to clear.
  }
}
