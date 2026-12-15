import type { PlanPatch, PlanRepository, ReviewCard } from '@/domain/learn/ports';
import { reviewQueue } from '@/domain/learn/reviewQueue';
import { generateSession } from '@/domain/learn/sessionGenerator';
import type { SessionDraft } from '@linearbits/shared';
import { getLiveCatalog } from '@/content/catalogLive';
import { getUnlockGraph } from '@/content/unlock';
import { progressSnapshot } from '@/store/persistence/progress';
import { srsSnapshot } from '@/store/persistence/srs';
import { isMemorizationAllowed } from '@/store/study/memorizationGate';
import { schedulableSrsCards } from '@/store/study/reviewCatalog';
import {
  claimGuestPrepPlan,
  createGuestPrepPlan,
  deleteGuestPrepPlan,
  getGuestPrepPlanAsApi,
  isLocalId,
  listMigratableGuestPrepPlans,
  listMigratableGuestPrepPlanSummaries,
  listUnclaimedGuestPrepPlans,
  listUnclaimedGuestPrepPlanSummaries,
  localPrepPlanToApi,
  updateGuestPrepPlan,
  refreshGuestFreePracticePlan,
  setGuestPrepPlanArchived,
} from '@/store/guestPersistence';
import {
  createPrepPlan,
  deletePrepPlan,
  getPrepPlan,
  refreshFreePracticePlan,
  listFullPrepPlans,
  listPrepPlans,
  setPrepPlanArchived,
  updatePrepPlan,
  type CreatePrepPlanOptions,
  type PrepPlan,
  type PrepPlanSummary,
} from './prepPlansApi';
import {
  generateSessionApi,
  sessionPoolFromCatalog,
  sessionSignalsFromLocal,
  type GeneratedSession,
  type GenerateSessionParams,
} from './sessionApi';
import { notifyPlansChanged } from './plansChanged';
import { createLocalId } from '@/store/guestPersistence/localId';

/**
 * Storage the plans feature talks to: the domain `PlanRepository` port plus the
 * lightweight summary list the hub renders. `PlanProvider` selects one instance
 * (cloud vs guest-local) so no caller ever branches on where a plan lives.
 */
export interface PlansRepository extends PlanRepository<PrepPlan> {
  /** Which backing store this is — session UI uses it to label draft provenance. */
  readonly kind: 'cloud' | 'guest';
  summaries(): PrepPlanSummary[] | Promise<PrepPlanSummary[]>;
  create(title: string, itemIds?: string[], opts?: CreatePrepPlanOptions): Promise<PrepPlan>;
  refreshFreePractice(id: string, itemIds: readonly string[]): Promise<PrepPlan | null>;
  /**
   * Archive (true) or restore (false). Archived plans leave the working list
   * but stay readable by id and keep their progress; nothing is deleted.
   * Resolves false when the plan is not in this store.
   */
  setArchived(id: string, archived: boolean): boolean | Promise<boolean>;
  /**
   * Build a session draft for the given params — the server generator when
   * cloud, the client generator over local signals for guests. Resolves to the
   * draft plus the server's provenance echo when present; null when the backend
   * is unavailable (callers fall back to `generateLocalSession`).
   */
  generate(
    params: GenerateSessionParams,
    opts?: LocalSessionGenerationOptions,
  ): Promise<GeneratedSession | null>;
}

export class PlanNotFoundError extends Error {
  constructor() {
    super('Plan no longer exists');
    this.name = 'PlanNotFoundError';
  }
}

export interface LocalSessionGenerationOptions {
  memorizationAllowed?: boolean;
  isPracticeBlocked?: (itemId: string) => boolean;
}

/**
 * Client-side session generation for guests and API fallback: composes the
 * candidate pool and signals from the live catalog and the local
 * progress/review stores, then runs the shared deterministic generator.
 *
 * Review-driven session slots are the memorization READ product: without the
 * entitlement the due queue reads empty and the generator fills the budget
 * from ordinary practice signals instead. Callers with a React answer in hand
 * thread it via `opts`; otherwise the imperative gate mirror decides.
 */
export function generateLocalSession(
  params: GenerateSessionParams,
  opts?: LocalSessionGenerationOptions,
): SessionDraft {
  const memorizationAllowed = opts?.memorizationAllowed ?? isMemorizationAllowed();
  const now = Date.now();
  const catalog = getLiveCatalog();
  const pool = sessionPoolFromCatalog(catalog, getUnlockGraph(), opts?.isPracticeBlocked);
  const cards: Record<string, ReviewCard> = {};
  for (const [id, card] of Object.entries(schedulableSrsCards(srsSnapshot().cards, catalog))) {
    cards[id] = {
      due: card.due,
      stability: card.fsrs?.stability ?? card.intervalDays,
      reps: card.reps,
    };
  }
  const signals = sessionSignalsFromLocal(
    pool,
    progressSnapshot().stats,
    memorizationAllowed ? reviewQueue(cards, now) : [],
  );
  return generateSession(
    {
      budgetMinutes: params.budgetMinutes,
      ...(params.focusCategories?.length ? { focusCategories: params.focusCategories } : {}),
      seed: params.seed,
      now,
    },
    signals,
    pool,
  );
}

export const cloudPlanRepository: PlansRepository = {
  kind: 'cloud',
  summaries: async () => {
    const result = await listPrepPlans();
    if (!result.ok) throw new Error(result.error || 'Failed to load prep plans');
    return result.data ?? [];
  },
  list: async () => {
    const result = await listFullPrepPlans();
    if (!result.ok) throw new Error(result.error || 'Failed to load prep plans');
    return result.data ?? [];
  },
  get: async (id) => {
    // Guest pointers (`local-…`) are not cloud ids — never hit the API with them.
    if (isLocalId(id)) return null;
    const result = await getPrepPlan(id);
    if (result.ok) return result.data ?? null;
    // Only 404 means "this plan no longer exists". Reporting a 5xx/offline/401
    // as absence made callers treat a transient outage as a deleted plan and
    // erase the learner's active-plan pointer for good.
    if (result.status === 404) return null;
    throw new Error(result.error || 'Failed to load prep plan');
  },
  refreshFreePractice: async (id, itemIds) => {
    if (isLocalId(id)) return null;
    const result = await refreshFreePracticePlan(id, itemIds);
    if (result.status === 404) return null;
    if (!result.ok) throw new Error(result.error || 'Failed to refresh Free Practice');
    if (!result.data) throw new Error('Failed to refresh Free Practice');
    notifyPlansChanged();
    return result.data;
  },
  create: async (title, itemIds, opts) => {
    const origin = opts?.origin;
    if (origin === 'template') {
      if (!opts?.sourceTemplateId?.trim()) {
        throw new Error('sourceTemplateId required for template origin');
      }
    } else if (origin !== 'generated') {
      throw new Error('only template or generated plans can be created');
    }
    const result = await createPrepPlan(title, itemIds, opts);
    if (!result.ok || !result.data) {
      throw new Error(
        result.ok ? 'Failed to create prep plan' : result.error || 'Failed to create prep plan',
      );
    }
    notifyPlansChanged();
    return result.data;
  },
  update: async (id, patch) => {
    if (isLocalId(id)) return null;
    // Content fields are rejected by the API; only forward completion. The API
    // takes the whole set or a delta, never both — the delta wins.
    const isDelta = patch.completedAdd !== undefined || patch.completedRemove !== undefined;
    const result = await updatePrepPlan(
      id,
      isDelta
        ? {
            completedAdd: patch.completedAdd ?? [],
            completedRemove: patch.completedRemove ?? [],
          }
        : {
            ...(patch.completedItems !== undefined ? { completedItems: patch.completedItems } : {}),
          },
    );
    if (result.status === 404) throw new PlanNotFoundError();
    if (result.ok) notifyPlansChanged();
    return result.ok ? (result.data ?? null) : null;
  },
  setArchived: async (id, archived) => {
    if (isLocalId(id)) return false;
    const result = await setPrepPlanArchived(id, archived);
    if (result.status === 404) return false;
    if (!result.ok) throw new Error(result.error || 'Failed to archive prep plan');
    notifyPlansChanged();
    return result.data?.ok === true;
  },
  delete: async (id) => {
    if (isLocalId(id)) return false;
    const result = await deletePrepPlan(id);
    // Already gone (another tab or device deleted it) is the outcome asked
    // for; reporting failure left a ghost card the learner could not remove.
    const deleted = result.status === 404 || (result.ok && result.data?.ok === true);
    if (deleted) notifyPlansChanged();
    return deleted;
  },
  generate: async (params) => {
    const result = await generateSessionApi(params);
    return result.ok ? (result.data ?? null) : null;
  },
};

/**
 * The completed set a guest patch resolves to. A delta is applied to the plan
 * as stored right now — the same thing the server does — so another tab's
 * progress on this device survives; localStorage reads and writes are
 * synchronous, so nothing can land in between.
 */
function guestCompletedItems(id: string, patch: PlanPatch): string[] | undefined {
  if (patch.completedAdd === undefined && patch.completedRemove === undefined) {
    return patch.completedItems;
  }
  const stored = getGuestPrepPlanAsApi(id);
  if (!stored) return undefined;
  const completed = new Set(
    stored.items.filter((item) => item.completed).map((item) => item.itemId),
  );
  for (const itemId of patch.completedRemove ?? []) completed.delete(itemId);
  for (const itemId of patch.completedAdd ?? []) completed.add(itemId);
  return [...completed];
}

export const guestPlanRepository: PlansRepository = {
  kind: 'guest',
  // Browsing hides work another account's failed migration stranded here; a
  // by-id lookup does not, because that is how the OWNER recovers their own.
  summaries: () => listUnclaimedGuestPrepPlanSummaries(),
  list: () => listUnclaimedGuestPrepPlans().map(localPrepPlanToApi),
  get: (id) => getGuestPrepPlanAsApi(id),
  refreshFreePractice: async (id, itemIds) => {
    const refreshed = refreshGuestFreePracticePlan(id, itemIds);
    if (refreshed) notifyPlansChanged();
    return refreshed ? localPrepPlanToApi(refreshed) : null;
  },
  // Guests mirror cloud rules: template or generated creates, completion-only updates.
  create: async (title, itemIds, opts) => {
    const origin = opts?.origin;
    if (origin === 'template') {
      if (!opts?.sourceTemplateId?.trim()) {
        throw new Error('sourceTemplateId required for template origin');
      }
      const created = localPrepPlanToApi(
        createGuestPrepPlan(title, itemIds, {
          origin: 'template',
          sourceTemplateId: opts.sourceTemplateId,
        }),
      );
      notifyPlansChanged();
      return created;
    }
    if (origin !== 'generated') {
      throw new Error('only template or generated plans can be created');
    }
    const created = localPrepPlanToApi(
      createGuestPrepPlan(title, itemIds, {
        origin: 'generated',
        ...(opts?.generationParams ? { generationParams: opts.generationParams } : {}),
      }),
    );
    notifyPlansChanged();
    return created;
  },
  update: (id, patch) => {
    if (patch.title !== undefined || patch.notes !== undefined || patch.itemIds !== undefined) {
      return null;
    }
    const completedItems = guestCompletedItems(id, patch);
    if (completedItems === undefined && !getGuestPrepPlanAsApi(id)) throw new PlanNotFoundError();
    if (completedItems === undefined) return null;
    const updated = updateGuestPrepPlan(id, { completedItems });
    // Same contract as the cloud's 404: a plan deleted under a queued save is
    // gone, not a failure to retry on every flush.
    if (!updated) throw new PlanNotFoundError();
    notifyPlansChanged();
    return localPrepPlanToApi(updated);
  },
  setArchived: (id, archived) => {
    const changed = setGuestPrepPlanArchived(id, archived);
    if (changed) notifyPlansChanged();
    return changed !== null;
  },
  delete: (id) => {
    const deleted = deleteGuestPrepPlan(id);
    if (deleted) notifyPlansChanged();
    return deleted;
  },
  // Local generation carries no server echo — the request params stand in.
  generate: async (params, opts) => ({ draft: generateLocalSession(params, opts) }),
};

/**
 * Plans for a signed-in account that does not save learning to the account —
 * Free, or Pro keeping learning on this device. They live in this browser like
 * a guest's, claimed by the account on create so another visitor never browses
 * them, and the account's Pro migration (`migrateGuestData`) carries them up.
 * Unclaimed guest plans stay visible: the guest who just signed in keeps them.
 */
const devicePlanRepositories = new Map<string, PlansRepository>();

/** One device repository per account, so remounts (Practice ↔ Studio) share its identity. */
export function devicePlanRepositoryFor(owner: string): PlansRepository {
  let repo = devicePlanRepositories.get(owner);
  if (!repo) {
    repo = createDevicePlanRepository(owner);
    devicePlanRepositories.set(owner, repo);
  }
  return repo;
}

function createDevicePlanRepository(owner: string): PlansRepository {
  return {
    ...guestPlanRepository,
    summaries: () => listMigratableGuestPrepPlanSummaries(owner),
    list: () => listMigratableGuestPrepPlans(owner).map(localPrepPlanToApi),
    create: async (title, itemIds, opts) => {
      const created = await guestPlanRepository.create(title, itemIds, opts);
      if (created) claimGuestPrepPlan(created.id, owner);
      return created;
    },
  };
}

/**
 * In-memory plans for one page session, seeded from the guest's device copies.
 * Kept for tests and embeds; the app keeps account plans on the device with
 * {@link createDevicePlanRepository}. Guests do not use this — their plans live on the device
 * (`guestPlanRepository`) and migrate into the account at sign-in.
 */
export function createTemporaryPlanRepository(seed: readonly PrepPlan[] = []): PlansRepository {
  const temporaryPlans = new Map<string, PrepPlan>(seed.map((plan) => [plan.id, plan]));
  return {
    kind: 'guest',
    summaries: () =>
      [...temporaryPlans.values()].map((plan) => ({
        id: plan.id,
        title: plan.title,
        ...(plan.origin ? { origin: plan.origin } : {}),
        ...(plan.sourceTemplateId ? { sourceTemplateId: plan.sourceTemplateId } : {}),
        itemCount: plan.items.length,
        itemIds: plan.items.map((item) => item.itemId),
        completedCount: plan.items.filter((item) => item.completed).length,
        updatedAt: plan.updatedAt,
        ...(plan.archivedAt ? { archivedAt: plan.archivedAt } : {}),
      })),
    list: () => [...temporaryPlans.values()],
    get: (id) => temporaryPlans.get(id) ?? null,
    create: async (title, itemIds, opts) => {
      if (opts?.origin === 'template' && !opts.sourceTemplateId?.trim()) {
        throw new Error('sourceTemplateId required for template origin');
      }
      if (opts?.origin !== 'template' && opts?.origin !== 'generated') {
        throw new Error('only template or generated plans can be created');
      }
      const now = new Date().toISOString();
      const plan: PrepPlan = {
        id: createLocalId(),
        ownerProfileId: '',
        title: title.trim(),
        notes: '',
        origin: opts.origin,
        ...(opts.sourceTemplateId ? { sourceTemplateId: opts.sourceTemplateId } : {}),
        ...(opts.generationParams ? { generationParams: opts.generationParams } : {}),
        items: (itemIds ?? []).map((itemId, position) => ({ itemId, position, completed: false })),
        createdAt: now,
        updatedAt: now,
      };
      temporaryPlans.set(plan.id, plan);
      notifyPlansChanged();
      return plan;
    },
    refreshFreePractice: async (id, itemIds) => {
      const plan = temporaryPlans.get(id);
      if (!plan || plan.sourceTemplateId !== 'free-practice') return null;
      const known = new Set(plan.items.map((item) => item.itemId));
      const additions = [...new Set(itemIds)].filter((itemId) => !known.has(itemId));
      if (additions.length === 0) return plan;
      const refreshed = {
        ...plan,
        items: [
          ...plan.items,
          ...additions.map((itemId, offset) => ({
            itemId,
            position: plan.items.length + offset,
            completed: false,
          })),
        ],
        updatedAt: new Date().toISOString(),
      };
      temporaryPlans.set(id, refreshed);
      notifyPlansChanged();
      return refreshed;
    },
    update: (id, patch) => {
      const plan = temporaryPlans.get(id);
      if (!plan) throw new PlanNotFoundError();
      if (patch.title !== undefined || patch.notes !== undefined || patch.itemIds !== undefined)
        return null;
      const completed = new Set(
        patch.completedItems ??
          plan.items.filter((item) => item.completed).map((item) => item.itemId),
      );
      for (const itemId of patch.completedAdd ?? []) completed.add(itemId);
      for (const itemId of patch.completedRemove ?? []) completed.delete(itemId);
      const updated = {
        ...plan,
        items: plan.items.map((item) => ({ ...item, completed: completed.has(item.itemId) })),
        updatedAt: new Date().toISOString(),
      };
      temporaryPlans.set(id, updated);
      notifyPlansChanged();
      return updated;
    },
    setArchived: (id, archived) => {
      const plan = temporaryPlans.get(id);
      if (!plan) return false;
      const { archivedAt: _previous, ...rest } = plan;
      temporaryPlans.set(
        id,
        archived ? { ...rest, archivedAt: plan.archivedAt ?? new Date().toISOString() } : rest,
      );
      notifyPlansChanged();
      return true;
    },
    delete: (id) => {
      const deleted = temporaryPlans.delete(id);
      if (deleted) notifyPlansChanged();
      return deleted;
    },
    generate: async (params, opts) => ({ draft: generateLocalSession(params, opts) }),
  };
}
