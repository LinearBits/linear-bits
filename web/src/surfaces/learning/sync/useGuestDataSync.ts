import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAuth } from '@/platform/session/authContext';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useHydrateRetry } from '@/hooks/useHydrateRetry';
import { useToast } from '@linearbits/shared/ui/toast';
import {
  buildMigrationMessage,
  clearAllGuestData,
  migrateGuestData,
} from '@/shell/auth/migrateGuestData';
import { dispatchGuestDataMigrated, hasClaimedGuestPrepPlans } from '@/store/guestPersistence';
import { useLearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';
import {
  claimGuestProductData,
  guestProductMigratorsVersion,
  isGuestProductDataClaimedBy,
  releaseGuestProductClaimUnlessOwnedBy,
  runGuestProductMigrators,
  subscribeGuestProductMigrators,
} from '@/store/guestPersistence/productMigrators';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  clearGuestMigrationDone,
  clearGuestMigrationEntitlementsWait,
  consumePendingGuestMigration,
  isGuestMigrationDone,
  isGuestMigrationPendingEntitlements,
  clearGuestMigrationRetry,
  markGuestMigrationEntitlementsWait,
  markGuestMigrationRetry,
  runGuestMigrationOnce,
  type GuestMigrationOutcome,
} from '@/hooks/guestMigrationGate';

/**
 * Guest data owned by product modules (Jobs) that register a migrator. Unlike
 * prep plans it migrates for every signed-in account, not only Pro ones: a Free
 * member's guest pipeline is theirs too. The guest→account transition is seen
 * here, app-wide, and recorded as a claim, so a product whose code loads later
 * still migrates into the right account (and only that one).
 */
function useGuestProductMigration(enabled: boolean): void {
  const runtime = useAppRuntime();
  const { userId, isAnonymous, loading } = useAuth();
  const { can } = useEntitlements();
  const { push } = useToast();
  const subscribeMigrators = useCallback(
    (listener: () => void) => subscribeGuestProductMigrators(runtime, listener),
    [runtime],
  );
  const readMigratorsVersion = useCallback(() => guestProductMigratorsVersion(runtime), [runtime]);
  const registry = useSyncExternalStore(subscribeMigrators, readMigratorsVersion, () => 0);
  const canRef = useRef(can);
  canRef.current = can;
  // Tri-state like the plan migration: null until the first resolved session.
  const sawGuestRef = useRef<boolean | null>(null);
  const activeUserRef = useRef<string | null>(null);
  activeUserRef.current = userId && !isAnonymous ? userId : null;

  useEffect(() => {
    if (!enabled || loading) return;
    if (!userId || isAnonymous) {
      sawGuestRef.current = true;
      clearGuestMigrationRetry('products', runtime);
      return;
    }
    // A cold signed-in load may be the return leg of an OAuth sign-in a guest started.
    if (sawGuestRef.current === null) sawGuestRef.current = consumePendingGuestMigration(runtime);
    if (sawGuestRef.current) {
      claimGuestProductData(userId);
      sawGuestRef.current = false;
    } else {
      releaseGuestProductClaimUnlessOwnedBy(userId);
    }
    if (!isGuestProductDataClaimedBy(userId)) return;
    void runGuestProductMigrators({ userId, can: canRef.current }, runtime).then(
      ({ messages, retry }) => {
        if (activeUserRef.current !== userId) return;
        if (messages.length > 0) {
          dispatchGuestDataMigrated({ prepPlans: 0, failedPlans: 0, skippedPlans: false });
          push(messages.join(' '), retry ? 'bad' : 'good');
        }
        if (retry) markGuestMigrationRetry('products', runtime);
        else clearGuestMigrationRetry('products', runtime);
      },
    );
  }, [enabled, loading, userId, isAnonymous, registry, push, runtime]);
}

/**
 * On guest → account sign-in, migrates local guest prep plans — and every
 * registered product's guest data — to the server and shows a one-time toast.
 *
 * Must be called inside <AuthProvider> and <ToastProvider>.
 */
export function useGuestDataSync(opts?: { enabled?: boolean }): void {
  const runtime = useAppRuntime();
  const enabled = opts?.enabled !== false;
  useGuestProductMigration(enabled);
  const { userId, isAnonymous, loading } = useAuth();
  const { can, catalog, loading: entitlementsLoading, ensureCatalog } = useEntitlements();
  const sharedEntitlements = useOptionalEntitlements();
  // A Pro learner keeping learning on this device keeps their plans here too.
  const keepOnDevice = useLearningStorageMode(userId && !isAnonymous ? userId : null) === 'device';
  const canPersonalize = can('personalization') && !keepOnDevice;
  // EntitlementsProvider mounts with loading=false and me=null, so can() is
  // false for a paying account until /api/billing/me lands. Provider-less
  // callers (tests, embeds) have no `me` and are settled once catalog loading ends.
  const billingResolved = sharedEntitlements
    ? isAnonymous || sharedEntitlements.me !== null || sharedEntitlements.meError
    : !entitlementsLoading;
  const { push } = useToast();
  const migratedForRef = useRef<string | null>(null);
  const { hydrateRetryTick, scheduleHydrateRetry, resetHydrateRetryAttempts } = useHydrateRetry();
  const canRef = useRef(can);
  canRef.current = can;
  // Tri-state: null until first resolved session (mirrors useLearningSync).
  const prevAnonRef = useRef<boolean | null>(null);
  // Migration is async, so the session can change (sign-out, account switch)
  // before it settles. The callback compares against this to avoid attributing
  // the result — refs, event, toast — to whoever is signed in by then.
  const activeUser = !userId || isAnonymous || !canPersonalize ? null : userId;
  const activeUserRef = useRef(activeUser);
  useEffect(() => {
    activeUserRef.current = activeUser;
    resetHydrateRetryAttempts();
    return () => {
      activeUserRef.current = null;
    };
  }, [activeUser, resetHydrateRetryAttempts]);

  useEffect(() => {
    if (!enabled) return;
    if (loading) return;
    // A signed-in account whose plan is still unknown must not be recorded as a
    // guest. Doing so made the later billing grant look like a guest→account
    // transition and uploaded leftover prep plans. useLearningSync already waits
    // for the same signal before it touches prevAnonRef.
    if (userId && !isAnonymous && !canPersonalize && !billingResolved) return;
    const signedIn = !!userId && !isAnonymous && canPersonalize;
    if (!signedIn) {
      migratedForRef.current = null;
      // A signed-in Free account is not a guest. Clearing "done" and forcing
      // prevAnonRef true on every such render forgot a finished migration and
      // replayed it the moment personalization appeared (upgrade or late me);
      // likewise, global clearGuestMigrationRetry() here wiped active 'products'
      // and 'learning' retry banners for Free accounts.
      if (!userId || isAnonymous) {
        clearGuestMigrationRetry(undefined, runtime);
        if (userId) clearGuestMigrationDone(userId, runtime);
        else clearGuestMigrationDone(undefined, runtime);
        prevAnonRef.current = true;
      } else {
        clearGuestMigrationRetry('plans', runtime);
      }
      return;
    }

    // First resolved session is already signed-in: normally record anon state
    // without migrating — unless this load is continuing an OAuth redirect that
    // started from a guest session (see markPendingGuestMigration).
    if (prevAnonRef.current === null) {
      prevAnonRef.current = consumePendingGuestMigration(runtime);
    }

    const pendingEntitlements = isGuestMigrationPendingEntitlements(userId, runtime);
    // Plans this account built on this device while it did not save to the
    // account (Free, or Pro keeping them here) go up the first time it does,
    // even on a cold signed-in load that never came from a guest session.
    const ownDevicePlans = hasClaimedGuestPrepPlans(userId);
    const shouldMigrate = prevAnonRef.current === true || pendingEntitlements || ownDevicePlans;
    const previousUser = migratedForRef.current;

    // Account switch while already signed in: drop leftover guest drafts, no migrate.
    if (!shouldMigrate && previousUser && previousUser !== userId) {
      clearAllGuestData();
      clearGuestMigrationDone(previousUser, runtime);
      migratedForRef.current = userId;
      return;
    }

    // Already-signed-in refresh (never came from anon this mount cycle).
    if (!shouldMigrate) {
      clearGuestMigrationEntitlementsWait(userId, runtime);
      migratedForRef.current = userId;
      return;
    }

    if (isGuestMigrationDone(userId, runtime) && !pendingEntitlements && !ownDevicePlans) {
      clearGuestMigrationEntitlementsWait(userId, runtime);
      migratedForRef.current = userId;
      prevAnonRef.current = false;
      return;
    }

    // Wait for billing catalog/entitlements before can('plans') checks.
    // Empty catalog makes every plan feature look denied and skips guest plans.
    ensureCatalog();
    if (entitlementsLoading) {
      // `useLearningSync`'s effect (which runs strictly before this one, same
      // component) has already armed the migration gate and is racing a flat
      // short timeout against it. Marking here is what lets that wait extend
      // instead of expiring before the catalog fetch this line just kicked off
      // even gets a chance to resolve. See Learn infra flaw audit item 9.
      markGuestMigrationEntitlementsWait(userId, runtime);
      return;
    }
    clearGuestMigrationEntitlementsWait(userId, runtime);

    const catalogReady = catalog.length > 0;
    // After an empty-catalog skip, wait while a fetch is in flight. If the settled
    // load is still empty (billing off / fetch failed), fall through for a final attempt.
    if (pendingEntitlements && !catalogReady && entitlementsLoading) return;

    const retryPlans = () => {
      markGuestMigrationRetry('plans', runtime);
      scheduleHydrateRetry({
        notify: () => push('Some practice plans haven’t synced. Retrying…', 'warn'),
      });
    };

    void runGuestMigrationOnce(
      userId,
      async () => {
        const result = await migrateGuestData({
          canPlans: canRef.current('plans'),
          userId,
          runtime,
        });
        // First pass with empty catalog: defer permanently marking done so a later
        // catalog load can retry plans. Once catalog is ready, can()=false is real.
        if (result.skippedPlans && !catalogReady && !pendingEntitlements) {
          return 'retry';
        }

        // A plan that never uploaded exists only on this device, and marking the
        // migration done would let the next account switch clear the guest store
        // and destroy it. Retry until nothing is left behind.
        const outcome: GuestMigrationOutcome = result.failedPlans > 0 ? 'retry' : 'done';

        // The server rows landed under `userId`, so the module-level gate is still
        // marked done; only the session-scoped effects are skipped when the user
        // signed out or switched accounts while this was running.
        if (activeUserRef.current !== userId) return outcome;

        migratedForRef.current = userId;
        prevAnonRef.current = false;
        // Always notify — Strict Mode may cancel the first mount after success; remount
        // sees isGuestMigrationDone and skips, so this is the only toast opportunity.
        dispatchGuestDataMigrated(result);
        if (outcome === 'retry') {
          retryPlans();
        } else {
          resetHydrateRetryAttempts();
          clearGuestMigrationRetry('plans', runtime);
          const msg = buildMigrationMessage(result);
          if (msg) push(msg, 'good');
        }
        return outcome;
      },
      runtime,
    ).catch((err) => {
      if (import.meta.env.DEV) {
        console.warn('[guest-migrate] migration failed; will retry on next opportunity', err);
      }
      reportCrash(err, {
        where: 'guest-plan-migration',
        extra: { catalogReady, pendingEntitlements },
      });
      if (activeUserRef.current !== userId) return;
      retryPlans();
    });
  }, [
    enabled,
    loading,
    isAnonymous,
    userId,
    push,
    catalog,
    entitlementsLoading,
    ensureCatalog,
    canPersonalize,
    billingResolved,
    hydrateRetryTick,
    scheduleHydrateRetry,
    resetHydrateRetryAttempts,
    runtime,
  ]);
}
