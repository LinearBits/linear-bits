import { STORAGE_KEYS } from '@/store/storageKeys';

let pendingGuestMigrateCache: boolean | null = null;
let guestSignInsThisPage = 0;

/**
 * OAuth sign-in does a full-page redirect, which remounts the SPA and loses the
 * in-memory "was anonymous" flag both sync hooks rely on to tell a guest→account
 * migration apart from a cold signed-in load. An in-page sign-in loses it the
 * same way when it happens on a route that never mounts the sync hooks. Call
 * this on any sign-in made while the current session is still a guest.
 */
export function markPendingGuestMigration(): void {
  guestSignInsThisPage += 1;
  // An in-page sign-in can mark after an earlier consume already memoized false;
  // drop the memo so the fresh intent isn't short-circuited.
  pendingGuestMigrateCache = null;
  try {
    sessionStorage.setItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE, '1');
  } catch {
    // Storage may be unavailable (private mode) — the migration flag is best-effort.
  }
}

/**
 * Guest sign-ins made from this page since it loaded. Another tab's sign-in
 * reaches this one as a re-verify and never moves it, so a surface can tell
 * "the guest here signed in" from "someone signed in elsewhere on this browser".
 */
export function guestSignInsFromThisPage(): number {
  return guestSignInsThisPage;
}

/**
 * Reads and clears the pending-guest-migrate flag exactly once per page load —
 * memoized so every caller across the same load (both sync hooks) agrees on the
 * same answer regardless of which one asks first.
 */
export function consumePendingGuestMigration(): boolean {
  if (pendingGuestMigrateCache !== null) return pendingGuestMigrateCache;
  let value = false;
  try {
    value = sessionStorage.getItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE) === '1';
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE);
  } catch {
    value = false;
  }
  pendingGuestMigrateCache = value;
  return value;
}

/** Clears the memoized pending-guest-migrate read (used by the test reset). */
export function resetPendingGuestMigrationForTests(): void {
  pendingGuestMigrateCache = null;
  try {
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE);
  } catch {
    // ignore
  }
}
