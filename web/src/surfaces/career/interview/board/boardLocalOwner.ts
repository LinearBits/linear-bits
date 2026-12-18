/**
 * Whose board data this browser shows. The solo board, the private and
 * host-only layers (interviewer notes included) and the scorecard draft are
 * saved in this browser, not in the account, so on a shared browser they are
 * kept per account: an account's copy is stored under a key tagged with its id
 * (`ownedStorageKey`), a guest's under the plain key. Another account, or a
 * guest after an account, starts empty while the first account's copy stays
 * where it is: hidden, never deleted, and back when that account signs in.
 *
 * A copy no account wrote (a guest's, or one saved before keys were tagged)
 * belongs to the first account that loads it without one of its own.
 *
 * The owner is the last verified signed-in account (`readSignedInOwner`, kept
 * by AuthProvider), read live: every key is resolved for whoever that is now,
 * and a document loaded for someone else is never handed out again. When the
 * owner changes, every module that holds board data in memory saves what is
 * pending under the old owner's key and drops it (`onBoardLocalOwnerChange`),
 * and mounted boards re-render (`useBoardLocalOwner`), so nothing loaded for
 * one account is shown to, or saved again under, the next.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { useAuthOptional } from '@/platform/session/authContext';
import { readSignedInOwner, subscribeSignedInHintCleared } from '@/store/auth/signedInHint';

const GUEST = '';
/** Separates a key from the account it belongs to. */
const OWNER_SEPARATOR = '@';

let generation = 0;
const releases = new Set<() => boolean | void>();
const listeners = new Set<() => void>();
/** Keys resolved per owner and base (an adoption runs once per key). */
const resolved = new Map<string, string>();

/** The account the board's local data belongs to now: its id, or '' for a guest. */
export function boardLocalOwner(): string {
  return readSignedInOwner()?.trim() || GUEST;
}

/** The owner the last `syncBoardLocalOwner` saw. */
let seen = boardLocalOwner();

/**
 * Where `base` is stored for the current owner. An account without its own
 * copy first adopts the unowned one (moved under its key, so a guest after it
 * no longer sees it).
 */
export function ownedStorageKey(base: string): string {
  const current = boardLocalOwner();
  if (!current) return base;
  const known = resolved.get(`${current}\n${base}`);
  if (known) return known;
  const key = `${base}${OWNER_SEPARATOR}${current}`;
  // Never adopt anonymous room-scoped private layers into a signed-in account.
  if (!base.includes(':room:')) {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(key) === null) {
        const unowned = localStorage.getItem(base);
        if (unowned !== null) {
          localStorage.setItem(key, unowned);
          localStorage.removeItem(base);
        }
      }
    } catch {
      // Storage blocked or full: the account starts empty; the unowned copy stays.
    }
  }
  resolved.set(`${current}\n${base}`, key);
  return key;
}

/**
 * `release` runs on every sync: when what it holds in memory is not the
 * current owner's (`boardLocalOwner` already names the new one), it saves what
 * is pending under the old owner's keys, drops it, and returns true.
 */
export function onBoardLocalOwnerChange(release: () => boolean | void): () => void {
  releases.add(release);
  return () => releases.delete(release);
}

/**
 * Re-read who is signed in and drop what memory holds for anyone else. Mounted
 * boards re-render when the owner changed or something was dropped (data can
 * load for the new owner before a sync runs: the keys are read live).
 */
export function syncBoardLocalOwner(): void {
  const next = boardLocalOwner();
  let changed = next !== seen;
  seen = next;
  for (const release of [...releases]) {
    try {
      if (release() === true) changed = true;
    } catch (err) {
      console.warn('Failed to put away board data for the last account:', err);
    }
  }
  if (!changed) return;
  generation += 1;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readGeneration = () => generation;

/**
 * Follow the signed-in account: re-renders when the board data's owner
 * changes, so the caller reads that owner's documents again. Returns a counter
 * that moves with each change.
 */
export function useBoardLocalOwner(): number {
  const auth = useAuthOptional();
  const settled = !!auth && !auth.loading;
  const account = settled && !auth.isAnonymous ? (auth.profile?.id ?? null) : null;
  useEffect(() => {
    if (settled) syncBoardLocalOwner();
  }, [settled, account]);
  return useSyncExternalStore(subscribe, readGeneration, readGeneration);
}

// Sign-out (every route) and a cleared session hint both end the account's view.
onAccountStateCleared(syncBoardLocalOwner);
subscribeSignedInHintCleared(syncBoardLocalOwner);

/** Tests: forget the synced owner and every resolved key (registrations stay). */
export function resetBoardLocalOwnerForTests(): void {
  seen = boardLocalOwner();
  resolved.clear();
}
