import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageJson,
} from '@/store/persistence/storage';
import type { ActivePlanPointer, ActivePlanState } from '@/domain/learn/ports';

interface PersistedActive {
  planId: string;
  running: boolean;
  index?: number;
}

function isPersistedActive(v: unknown): v is PersistedActive {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as PersistedActive).planId === 'string' &&
    typeof (v as PersistedActive).running === 'boolean' &&
    ((v as PersistedActive).index === undefined || typeof (v as PersistedActive).index === 'number')
  );
}

function readPointer(key: string): ActivePlanState | null {
  const stored = readStorageJson<PersistedActive | null>(
    key,
    null,
    (v): v is PersistedActive | null => v === null || isPersistedActive(v),
  );
  if (!stored) return null;
  return { planId: stored.planId, running: stored.running, index: stored.index ?? 0 };
}

/** Legacy unscoped pointer, retained for recovery during account-key migration. */
export const planActivePointer: ActivePlanPointer = {
  read: () => readPointer(STORAGE_KEYS.PREP_PLAN_ACTIVE),
  write(state: ActivePlanState) {
    writeStorageJson(STORAGE_KEYS.PREP_PLAN_ACTIVE, state);
  },
  clear() {
    removeStorageValue(STORAGE_KEYS.PREP_PLAN_ACTIVE);
  },
};

const accountPointers = new Map<string, ActivePlanPointer>();

export function createAccountPlanActivePointer(accountId: string): ActivePlanPointer {
  const existing = accountPointers.get(accountId);
  if (existing) return existing;
  const key = STORAGE_KEYS.PREP_PLAN_ACTIVE_FOR_ACCOUNT(accountId);
  const pointer: ActivePlanPointer = {
    read: () => (readStorageText(key) === null ? planActivePointer.read() : readPointer(key)),
    write: (state) => writeStorageJson(key, state),
    // A null value remembers that this account has no active plan, so a stale
    // legacy pointer belonging to another account is not retried on reload.
    clear: () => writeStorageJson(key, null),
  };
  accountPointers.set(accountId, pointer);
  return pointer;
}

export function claimLegacyPlanActivePointer(accountId: string, planId: string): void {
  const key = STORAGE_KEYS.PREP_PLAN_ACTIVE_FOR_ACCOUNT(accountId);
  if (readStorageText(key) !== null) return;
  const legacy = planActivePointer.read();
  if (!legacy || legacy.planId !== planId) return;
  writeStorageJson(key, legacy);
  const saved = readPointer(key);
  if (
    saved?.planId === legacy.planId &&
    saved.running === legacy.running &&
    saved.index === legacy.index
  ) {
    planActivePointer.clear();
  }
}

export function clampPlanRunnerIndex(index: number, count: number): number {
  return Math.min(Math.max(index, 0), Math.max(count - 1, 0));
}

/**
 * Index `count` is the finish-ritual sentinel: the run ended, so resume starts
 * over. Stopping on the last problem stores `count - 1` and must reopen it.
 */
export function restorePlanRunnerIndex(index: number, count: number, running: boolean): number {
  if (count <= 0) return 0;
  if (!running && index >= count) return count;
  return clampPlanRunnerIndex(index, count);
}
