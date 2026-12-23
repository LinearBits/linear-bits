import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';

interface PendingGuestMigrationState {
  pendingGuestMigrateCache: boolean | null;
  guestSignInsThisPage: number;
}

const PENDING_GUEST_MIGRATION_TOKEN = createRuntimeToken<PendingGuestMigrationState>(
  'hooks/pendingGuestMigration',
);

function pendingMigrationState(runtime: AppRuntime): PendingGuestMigrationState {
  return runtime.get(PENDING_GUEST_MIGRATION_TOKEN, (rt) => {
    const state: PendingGuestMigrationState = {
      pendingGuestMigrateCache: null,
      guestSignInsThisPage: 0,
    };
    rt.onAccountReset(() => {
      state.pendingGuestMigrateCache = null;
    });
    return state;
  });
}

/**
 * OAuth sign-in does a full-page redirect, which remounts the SPA and loses the
 * in-memory "was anonymous" flag both sync hooks rely on to tell a guest→account
 * migration apart from a cold signed-in load. An in-page sign-in loses it the
 * same way when it happens on a route that never mounts the sync hooks. Call
 * this on any sign-in made while the current session is still a guest.
 */
export function markPendingGuestMigration(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) {
    const state = pendingMigrationState(runtime);
    state.guestSignInsThisPage += 1;
    // An in-page sign-in can mark after an earlier consume already memoized false;
    // drop the memo so the fresh intent isn't short-circuited.
    state.pendingGuestMigrateCache = null;
  }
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
export function guestSignInsFromThisPage(runtime: AppRuntime = currentAppRuntime()): number {
  return pendingMigrationState(runtime).guestSignInsThisPage;
}

/**
 * Reads and clears the pending-guest-migrate flag exactly once per page load —
 * memoized on the runtime so every caller across the same load (both sync hooks)
 * agrees on the same answer regardless of which one asks first.
 */
export function consumePendingGuestMigration(runtime: AppRuntime = currentAppRuntime()): boolean {
  const state = pendingMigrationState(runtime);
  if (state && state.pendingGuestMigrateCache !== null) return state.pendingGuestMigrateCache;
  let value = false;
  try {
    value = sessionStorage.getItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE) === '1';
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE);
  } catch {
    value = false;
  }
  if (state) state.pendingGuestMigrateCache = value;
  return value;
}

/** Clears the memoized pending-guest-migrate read (used by the test reset). */
export function resetPendingGuestMigrationForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (runtime) {
    const state = pendingMigrationState(runtime);
    state.pendingGuestMigrateCache = null;
    state.guestSignInsThisPage = 0;
  }
  try {
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_GUEST_MIGRATE);
  } catch {
    // ignore
  }
}
