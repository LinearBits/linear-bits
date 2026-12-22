import type {
  GuestPrepPlanApi,
  GuestPrepPlanItem,
  GuestPrepPlanSummary,
  LocalPrepPlanGenerationParams,
  LocalPrepPlanOrigin,
} from './types';
import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createLocalId } from './localId';
import type { LocalPrepPlan } from './types';
import { isRecord } from '@/lib/utils/isRecord';
import { readStoredMultiWeekParams } from '@/domain/learn/multiWeekParams';
import { canonicalItemId } from '@/lib/content/itemAliases';

type PlansData = LocalPrepPlan[];

function nowIso(): string {
  return new Date().toISOString();
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeItems(value: unknown): GuestPrepPlanItem[] {
  if (!Array.isArray(value)) return [];
  const items: GuestPrepPlanItem[] = [];
  const byId = new Map<string, GuestPrepPlanItem>();
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const itemId = canonicalItemId(str(raw.itemId).trim());
    if (!itemId) continue;
    const seen = byId.get(itemId);
    if (seen) {
      seen.completed ||= raw.completed === true;
      continue;
    }
    const item = { itemId, position: items.length, completed: raw.completed === true };
    byId.set(itemId, item);
    items.push(item);
  }
  return items;
}

function normalizeOrigin(value: unknown): LocalPrepPlanOrigin | undefined {
  return value === 'template' || value === 'generated' ? value : undefined;
}

function normalizeGenerationParams(value: unknown): LocalPrepPlanGenerationParams | undefined {
  if (!isRecord(value)) return undefined;
  const budgetMinutes = value.budgetMinutes;
  const seed = str(value.seed).trim();
  if (typeof budgetMinutes !== 'number' || !Number.isFinite(budgetMinutes) || !seed) {
    return undefined;
  }
  const focus = Array.isArray(value.focusCategories)
    ? value.focusCategories.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
    : undefined;
  const difficulty =
    value.difficulty === 'Easy' || value.difficulty === 'Medium' || value.difficulty === 'Hard'
      ? value.difficulty
      : undefined;
  return {
    budgetMinutes,
    seed,
    ...(focus?.length ? { focusCategories: focus } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(typeof value.includeMastered === 'boolean'
      ? { includeMastered: value.includeMastered }
      : {}),
    ...(typeof value.generatedAt === 'string' ? { generatedAt: value.generatedAt } : {}),
    ...(typeof value.policyVersion === 'string' ? { policyVersion: value.policyVersion } : {}),
    ...readStoredMultiWeekParams(value),
  };
}

/**
 * `Array.isArray` was the whole validator, so any JSON array in storage — including
 * `[1, 2, 3]` from an unrelated key collision or a partial write — was accepted and
 * later threw on `plan.items.filter`. Malformed entries are now dropped on load.
 */
function normalizePlans(value: unknown): PlansData {
  if (!Array.isArray(value)) return [];
  const plans: PlansData = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const id = str(raw.id).trim();
    if (!id) continue;
    const updatedAt = str(raw.updatedAt);
    const sourceTemplateId = str(raw.sourceTemplateId).trim();
    const origin = normalizeOrigin(raw.origin);
    const generationParams = normalizeGenerationParams(raw.generationParams);
    const claimedBy = str(raw.claimedBy).trim();
    const cloudPlanId = str(raw.cloudPlanId).trim();
    const archivedAt = str(raw.archivedAt).trim();
    plans.push({
      id,
      title: str(raw.title),
      notes: str(raw.notes),
      items: normalizeItems(raw.items),
      ...(sourceTemplateId ? { sourceTemplateId } : {}),
      ...(origin ? { origin } : {}),
      ...(generationParams ? { generationParams } : {}),
      ...(claimedBy ? { claimedBy } : {}),
      ...(cloudPlanId ? { cloudPlanId } : {}),
      ...(archivedAt ? { archivedAt } : {}),
      createdAt: str(raw.createdAt, updatedAt),
      updatedAt,
    });
  }
  return plans;
}

function load(): PlansData {
  return normalizePlans(readStorageJson<unknown>(STORAGE_KEYS.GUEST_PREP_PLANS, []));
}

const store = createSyncStore<PlansData>(STORAGE_KEYS.GUEST_PREP_PLANS, load);

export function listGuestPrepPlans(): LocalPrepPlan[] {
  return store.get();
}

function toSummary(plan: LocalPrepPlan): GuestPrepPlanSummary {
  return {
    id: plan.id,
    title: plan.title,
    ...(plan.origin ? { origin: plan.origin } : {}),
    ...(plan.sourceTemplateId ? { sourceTemplateId: plan.sourceTemplateId } : {}),
    itemCount: plan.items.length,
    itemIds: plan.items.map((item) => item.itemId),
    completedCount: plan.items.filter((it) => it.completed).length,
    updatedAt: plan.updatedAt,
    ...(plan.archivedAt ? { archivedAt: plan.archivedAt } : {}),
  };
}

/**
 * What a GUEST may browse: their own unclaimed work only.
 *
 * A plan stranded by account A's failed migration is never deleted — it exists
 * nowhere else — so on a shared browser the next visitor was shown, and could
 * edit and delete, someone else's plan. Lookup BY ID stays unfiltered: only the
 * owner's cloud pointer supplies a `local-…` id, and that path is how they get
 * their own stranded plan back.
 */
export function listUnclaimedGuestPrepPlanSummaries(): GuestPrepPlanSummary[] {
  return listUnclaimedGuestPrepPlans().map(toSummary);
}

export function localPrepPlanToApi(plan: LocalPrepPlan): GuestPrepPlanApi {
  return {
    id: plan.id,
    ownerProfileId: '',
    title: plan.title,
    notes: plan.notes,
    ...(plan.origin ? { origin: plan.origin } : {}),
    ...(plan.sourceTemplateId ? { sourceTemplateId: plan.sourceTemplateId } : {}),
    ...(plan.generationParams ? { generationParams: plan.generationParams } : {}),
    items: plan.items,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    ...(plan.archivedAt ? { archivedAt: plan.archivedAt } : {}),
  };
}

export function getGuestPrepPlan(id: string): LocalPrepPlan | null {
  return store.get().find((p) => p.id === id) ?? null;
}

export function getGuestPrepPlanAsApi(id: string): GuestPrepPlanApi | null {
  const plan = getGuestPrepPlan(id);
  return plan ? localPrepPlanToApi(plan) : null;
}

export function createGuestPrepPlan(
  title: string,
  itemIds?: string[],
  opts?: {
    sourceTemplateId?: string;
    origin?: LocalPrepPlanOrigin;
    generationParams?: LocalPrepPlanGenerationParams;
  },
): LocalPrepPlan {
  const ts = nowIso();
  const sourceTemplateId = opts?.sourceTemplateId?.trim();
  const origin = opts?.origin ?? (sourceTemplateId ? 'template' : undefined);
  const generationParams =
    origin === 'generated' ? normalizeGenerationParams(opts?.generationParams) : undefined;
  const plan: LocalPrepPlan = {
    id: createLocalId(),
    title: title.trim(),
    notes: '',
    // Same canonical, de-duplicated shape `load` produces: a duplicate or alias
    // id otherwise rendered twice until the next reload collapsed it, and its
    // positions shifted underneath the learner.
    items: normalizeItems((itemIds ?? []).map((itemId) => ({ itemId }))),
    ...(sourceTemplateId ? { sourceTemplateId } : {}),
    ...(origin ? { origin } : {}),
    ...(generationParams ? { generationParams } : {}),
    createdAt: ts,
    updatedAt: ts,
  };
  store.update((prev) => [plan, ...prev]);
  return plan;
}

export function updateGuestPrepPlan(
  id: string,
  patch: {
    title?: string;
    notes?: string;
    itemIds?: string[];
    completedItems?: string[];
  },
): LocalPrepPlan | null {
  // Default plans are content-locked — only completion progress may change.
  if (patch.completedItems === undefined) return null;
  let updated: LocalPrepPlan | null = null;
  store.update((prev) =>
    prev.map((plan) => {
      if (plan.id !== id) return plan;
      const completedSet = new Set(patch.completedItems);
      const next: LocalPrepPlan = {
        ...plan,
        items: plan.items.map((item, position) => ({
          itemId: item.itemId,
          position,
          completed: completedSet.has(item.itemId),
        })),
        updatedAt: nowIso(),
      };
      updated = next;
      return next;
    }),
  );
  return updated;
}

export function refreshGuestFreePracticePlan(
  id: string,
  itemIds: readonly string[],
): LocalPrepPlan | null {
  let refreshed: LocalPrepPlan | null = null;
  store.update((prev) =>
    prev.map((plan) => {
      if (plan.id !== id || plan.sourceTemplateId !== 'free-practice') return plan;
      const known = new Set(plan.items.map((item) => item.itemId));
      const additions = [
        ...new Set(itemIds.map((itemId) => canonicalItemId(itemId.trim()))),
      ].filter((itemId) => itemId && !known.has(itemId));
      if (additions.length === 0) {
        refreshed = plan;
        return plan;
      }
      const next: LocalPrepPlan = {
        ...plan,
        items: [
          ...plan.items,
          ...additions.map((itemId, offset) => ({
            itemId,
            position: plan.items.length + offset,
            completed: false,
          })),
        ],
        updatedAt: nowIso(),
      };
      refreshed = next;
      return next;
    }),
  );
  return refreshed;
}

/**
 * Archive or restore a guest plan on this device. Like the server, archiving
 * keeps the first archived time and leaves `updatedAt` alone, so a restored
 * plan returns to the list where it was.
 */
export function setGuestPrepPlanArchived(id: string, archived: boolean): LocalPrepPlan | null {
  let changed: LocalPrepPlan | null = null;
  store.update((prev) =>
    prev.map((plan) => {
      if (plan.id !== id) return plan;
      const { archivedAt: _previous, ...rest } = plan;
      const next: LocalPrepPlan = archived
        ? { ...rest, archivedAt: plan.archivedAt ?? nowIso() }
        : rest;
      changed = next;
      return next;
    }),
  );
  return changed;
}

export function deleteGuestPrepPlan(id: string): boolean {
  const before = store.get().length;
  store.update((prev) => prev.filter((p) => p.id !== id));
  return store.get().length < before;
}

/** Stamps the cloud plan a migration pass created from this guest copy. */
export function markGuestPrepPlanUploaded(id: string, cloudPlanId: string): void {
  store.update((prev) => prev.map((plan) => (plan.id === id ? { ...plan, cloudPlanId } : plan)));
}

export function clearGuestPrepPlans(): void {
  store.set([]);
}

/**
 * Marks every remaining guest plan as belonging to `userId`.
 *
 * Called after a migration pass so plans that failed to upload stay on the
 * device — they exist nowhere else — without becoming claimable by whoever
 * signs in next on a shared browser. Plans already claimed by someone else are
 * left alone; re-stamping them would hand the work to the newest signer, which
 * is the exact bug this closes.
 */
export function claimGuestPrepPlans(userId: string): void {
  const owner = userId.trim();
  if (!owner) return;
  store.update((prev) =>
    prev.map((plan) => (plan.claimedBy ? plan : { ...plan, claimedBy: owner })),
  );
}

/**
 * Tags one plan as `userId`'s. A Free account (or a Pro learner keeping
 * learning on this device) builds its plans in this store, claimed on create,
 * so the next guest on a shared browser never browses them and the account's
 * Pro migration carries them up.
 */
export function claimGuestPrepPlan(id: string, userId: string): void {
  const owner = userId.trim();
  if (!owner) return;
  store.update((prev) =>
    prev.map((plan) => (plan.id === id && !plan.claimedBy ? { ...plan, claimedBy: owner } : plan)),
  );
}

/** Summaries an account keeping plans on this device may browse: its own, plus unclaimed work. */
export function listMigratableGuestPrepPlanSummaries(userId: string): GuestPrepPlanSummary[] {
  return listMigratableGuestPrepPlans(userId).map(toSummary);
}

/** This account built plans on this device that have not reached the account yet. */
export function hasClaimedGuestPrepPlans(userId: string): boolean {
  const owner = userId.trim();
  return Boolean(owner) && store.get().some((plan) => plan.claimedBy === owner);
}

/** Plans this account may still migrate: its own claims, plus unclaimed work. */
export function listMigratableGuestPrepPlans(userId: string): LocalPrepPlan[] {
  const owner = userId.trim();
  return store.get().filter((plan) => !plan.claimedBy || plan.claimedBy === owner);
}

/**
 * Plans that ANY next sign-in would still carry up.
 *
 * The guest "sign in to save your work" notice has no account to compare
 * against, so it must count only genuinely unclaimed plans: a plan stranded by
 * another account's failed migration will be refused by
 * {@link listMigratableGuestPrepPlans}, and counting it promises a sync that
 * cannot happen. Under-counting for the owning account is the safe direction —
 * their own retry still picks the plan up when they sign back in.
 */
export function listUnclaimedGuestPrepPlans(): LocalPrepPlan[] {
  return store.get().filter((plan) => !plan.claimedBy);
}
