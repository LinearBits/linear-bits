/**
 * Registration seam for guest data that lives in a sealed product module
 * (Jobs). Learn may not import those modules, so each product registers a
 * migrator when its code loads, and Learn's one app-wide sign-in hook runs it.
 *
 * The guest→account transition is detected once, by Learn, on any page — an
 * OAuth return or an in-page sign-in — and recorded as a durable claim for that
 * account. A product that loads later (Jobs opened in a later visit) migrates
 * only into the claimed account, never into whoever happens to be signed in, so
 * a shared browser cannot hand one guest's work to the next member.
 */
import type { FeatureKey } from '@/platform/api/billingApi';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export interface GuestProductMigrationContext {
  userId: string;
  can: (feature: FeatureKey) => boolean;
}

interface GuestProductMigrationResult {
  /** A one-line summary for the sign-in toast, or null when nothing moved. */
  message: string | null;
  /** True when something stayed on this device and the next pass should retry. */
  retry: boolean;
}

export interface GuestProductMigrator {
  /** Stable id, recorded in the claim once this product finished. */
  id: string;
  migrate: (context: GuestProductMigrationContext) => Promise<GuestProductMigrationResult>;
}

interface GuestProductClaim {
  userId: string;
  done: string[];
}

export interface GuestProductRun {
  messages: string[];
  retry: boolean;
}

interface ProductMigratorsState {
  readonly migrators: Map<string, GuestProductMigrator>;
  readonly listeners: Set<() => void>;
  version: number;
  inFlight: { userId: string; version: number; promise: Promise<GuestProductRun> } | null;
}

const PRODUCT_MIGRATORS_TOKEN = createRuntimeToken<ProductMigratorsState>(
  'store/guestPersistence/productMigrators',
);

function stateOf(runtime: AppRuntime): ProductMigratorsState {
  return runtime.get(PRODUCT_MIGRATORS_TOKEN, (rt) => {
    const state: ProductMigratorsState = {
      migrators: new Map(),
      listeners: new Set(),
      version: 0,
      inFlight: null,
    };
    rt.onAccountReset(() => {
      state.inFlight = null;
    });
    return state;
  });
}

function notify(state: ProductMigratorsState): void {
  state.version += 1;
  for (const listener of [...state.listeners]) listener();
}

/** Register (or replace) a product's migrator. Idempotent per id. */
export function registerGuestProductMigrator(
  migrator: GuestProductMigrator,
  runtime: AppRuntime,
): void {
  const state = stateOf(runtime);
  if (state.migrators.get(migrator.id) === migrator) return;
  state.migrators.set(migrator.id, migrator);
  notify(state);
}

export function subscribeGuestProductMigrators(
  runtime: AppRuntime,
  listener: () => void,
): () => void {
  const state = stateOf(runtime);
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export function guestProductMigratorsVersion(runtime: AppRuntime): number {
  return stateOf(runtime).version;
}

function isClaim(value: unknown): value is GuestProductClaim {
  if (!value || typeof value !== 'object') return false;
  const claim = value as Partial<GuestProductClaim>;
  return (
    typeof claim.userId === 'string' &&
    Array.isArray(claim.done) &&
    claim.done.every((id) => typeof id === 'string')
  );
}

function readClaim(): GuestProductClaim | null {
  return readStorageJson<GuestProductClaim | null>(STORAGE_KEYS.GUEST_PRODUCT_CLAIM, null, isClaim);
}

/** Record that `userId` just signed in from a guest session; every product owes it a pass. */
export function claimGuestProductData(userId: string): void {
  writeStorageJson(STORAGE_KEYS.GUEST_PRODUCT_CLAIM, { userId, done: [] });
}

export function isGuestProductDataClaimedBy(userId: string): boolean {
  return readClaim()?.userId === userId;
}

/** Drop a claim another account left behind (account switch without a guest session). */
export function releaseGuestProductClaimUnlessOwnedBy(userId: string): void {
  const claim = readClaim();
  if (claim && claim.userId !== userId) removeStorageValue(STORAGE_KEYS.GUEST_PRODUCT_CLAIM);
}

function markDone(userId: string, id: string): void {
  const claim = readClaim();
  if (!claim || claim.userId !== userId || claim.done.includes(id)) return;
  writeStorageJson(STORAGE_KEYS.GUEST_PRODUCT_CLAIM, { userId, done: [...claim.done, id] });
}

async function runPending(
  state: ProductMigratorsState,
  context: GuestProductMigrationContext,
): Promise<GuestProductRun> {
  const messages: string[] = [];
  const attempted = new Set<string>();
  let retry = false;
  // Re-read the registry each step: a product that registers mid-pass is still owed.
  for (;;) {
    const claim = readClaim();
    if (!claim || claim.userId !== context.userId) break;
    const migrator = [...state.migrators.values()].find(
      (candidate) => !attempted.has(candidate.id) && !claim.done.includes(candidate.id),
    );
    if (!migrator) break;
    attempted.add(migrator.id);
    try {
      const result = await migrator.migrate(context);
      if (result.message) messages.push(result.message);
      if (result.retry) retry = true;
      else markDone(context.userId, migrator.id);
    } catch {
      retry = true;
    }
  }
  return { messages, retry };
}

/**
 * Run every registered product migrator the claimed account still owes. A
 * concurrent call for the same account shares the in-flight pass, so a Strict
 * Mode remount cannot double-create server rows; a product that registers
 * mid-pass gets a follow-up pass.
 */
export function runGuestProductMigrators(
  context: GuestProductMigrationContext,
  runtime: AppRuntime,
): Promise<GuestProductRun> {
  if (!isGuestProductDataClaimedBy(context.userId)) {
    return Promise.resolve({ messages: [], retry: false });
  }
  const state = stateOf(runtime);
  const current = state.inFlight?.userId === context.userId ? state.inFlight : null;
  if (current && current.version === state.version) return current.promise;
  // A product registered since the running pass began: queue one more pass
  // behind it rather than racing it (finished products are skipped).
  const previous = current ? current.promise.catch(() => undefined) : Promise.resolve();
  const promise: Promise<GuestProductRun> = previous
    .then(() => runPending(state, context))
    .finally(() => {
      if (state.inFlight?.promise === promise) state.inFlight = null;
    });
  state.inFlight = { userId: context.userId, version: state.version, promise };
  return promise;
}

/** Test hook: clears the registry and in-flight pass on the given runtime. */
export function resetGuestProductMigratorsForTests(runtime: AppRuntime): void {
  const state = stateOf(runtime);
  state.migrators.clear();
  state.inFlight = null;
  state.version = 0;
  removeStorageValue(STORAGE_KEYS.GUEST_PRODUCT_CLAIM);
}
