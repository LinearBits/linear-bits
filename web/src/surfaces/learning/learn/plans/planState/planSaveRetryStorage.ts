import { eachStorageKey } from '@/lib/persistence/safeStorage';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import type { PlanCompletionDelta } from './planCompletionDelta';

export type PlanSaveSnapshot = {
  id: string;
  items: { itemId: string; completed: boolean }[];
};

type StoredRetry = {
  plan: PlanSaveSnapshot;
  completed: string[];
  delta: PlanCompletionDelta;
};

export type PlanSaveRetry = {
  plan: PlanSaveSnapshot;
  completed: Set<string>;
  delta: PlanCompletionDelta;
};

const PREFIX = 'linear-pad:plan-save-retry:';
const ownerPrefix = (owner: string) => `${PREFIX}${encodeURIComponent(owner)}:`;
const storageKey = (owner: string, planId: string) =>
  `${ownerPrefix(owner)}${encodeURIComponent(planId)}`;

function stringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.length <= 2000 && value.every((id) => typeof id === 'string')
  );
}

function isStoredRetry(value: unknown): value is StoredRetry {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Partial<StoredRetry>;
  return (
    typeof row.plan?.id === 'string' &&
    row.plan.id.length > 0 &&
    Array.isArray(row.plan.items) &&
    row.plan.items.length <= 2000 &&
    row.plan.items.every(
      (item) => typeof item?.itemId === 'string' && typeof item.completed === 'boolean',
    ) &&
    stringArray(row.completed) &&
    stringArray(row.delta?.completedAdd) &&
    stringArray(row.delta?.completedRemove)
  );
}

function readStoredRetry(key: string): StoredRetry | null {
  return readStorageJson<StoredRetry | null>(
    key,
    null,
    (value): value is StoredRetry | null => value === null || isStoredRetry(value),
  );
}

function unpack(row: StoredRetry): PlanSaveRetry {
  return { plan: row.plan, completed: new Set(row.completed), delta: row.delta };
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function readPlanSaveRetry(owner: string, planId: string): PlanSaveRetry | null {
  const row = readStoredRetry(storageKey(owner, planId));
  return row?.plan.id === planId ? unpack(row) : null;
}

export function listPlanSaveRetries(owner: string): PlanSaveRetry[] {
  const rows: PlanSaveRetry[] = [];
  eachStorageKey(ownerPrefix(owner), (key) => {
    const row = readStoredRetry(key);
    if (row && storageKey(owner, row.plan.id) === key) rows.push(unpack(row));
  });
  return rows;
}

export function writePlanSaveRetry(
  owner: string,
  plan: PlanSaveSnapshot,
  completed: ReadonlySet<string>,
  delta: PlanCompletionDelta,
): void {
  const key = storageKey(owner, plan.id);
  if (!delta.completedAdd.length && !delta.completedRemove.length) {
    removeStorageValue(key);
    return;
  }
  writeStorageJson(key, {
    plan: {
      id: plan.id,
      items: plan.items.map((item) => ({ itemId: item.itemId, completed: item.completed })),
    },
    completed: [...completed],
    delta,
  } satisfies StoredRetry);
}

export function clearPlanSaveRetryIfMatched(
  owner: string,
  planId: string,
  delta: PlanCompletionDelta,
): void {
  const key = storageKey(owner, planId);
  const row = readStoredRetry(key);
  if (
    row?.plan.id === planId &&
    sameIds(row.delta.completedAdd, delta.completedAdd) &&
    sameIds(row.delta.completedRemove, delta.completedRemove)
  ) {
    removeStorageValue(key);
  }
}
