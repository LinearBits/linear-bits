import { platformFetchResult, type PlatformResult } from './platformClient';

interface PrepPlanItem {
  itemId: string;
  position: number;
  completed: boolean;
  locked?: boolean;
}

/** Full plan returned by create/get/update. */
export interface PrepPlan {
  id: string;
  ownerProfileId: string;
  title: string;
  notes: string;
  origin?: PrepPlanOrigin;
  sourceTemplateId?: string;
  generationParams?: PrepPlanGenerationParams;
  items: PrepPlanItem[];
  createdAt: string;
  updatedAt: string;
  /**
   * Set while the learner has the plan archived: out of the working list, still
   * readable and restorable. List reads carry it; the single-plan read does not.
   */
  archivedAt?: string | null;
}

/** Lightweight row for list views. */
export interface PrepPlanSummary {
  id: string;
  title: string;
  origin?: PrepPlanOrigin;
  sourceTemplateId?: string;
  itemCount: number;
  itemIds?: string[];
  completedCount: number;
  updatedAt: string;
  archivedAt?: string | null;
}

/** True when the plan is archived — hidden from the working list, never deleted. */
export function isPrepPlanArchived(plan: { archivedAt?: string | null }): boolean {
  return Boolean(plan.archivedAt);
}

/** How a plan came to exist. Omitted on the wire when 'manual' (the server default). */
type PrepPlanOrigin = 'manual' | 'template' | 'generated';

/**
 * Generator request echoed into plan metadata. Kept here (not in shell sessionApi)
 * so platform prep-plan writes do not depend on shell modules.
 */
export interface PrepPlanGenerationParams {
  budgetMinutes: number;
  focusCategories?: string[];
  seed: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  includeMastered?: boolean;
  /** Server provenance stamp — present only on the params the server echoes back. */
  generatedAt?: string;
  /** Policy version the server generated under — present only on the server echo. */
  policyVersion?: string;
}

export interface CreatePrepPlanOptions {
  origin?: PrepPlanOrigin;
  /** Template id when the plan was created from the gallery. */
  sourceTemplateId?: string;
  /** Generator request when the plan came from the session builder. */
  generationParams?: PrepPlanGenerationParams;
}

/**
 * List prep-plan summaries. `ok: false` is a transport/HTTP failure; `ok: true`
 * with `data: []` is a successful empty account (not an error).
 */
export async function listPrepPlans(): Promise<PlatformResult<PrepPlanSummary[]>> {
  const result = await platformFetchResult<PrepPlanSummary[]>('/api/prep-plans');
  if (!result.ok) return result;
  return { ok: true, status: result.status, data: result.data ?? [] };
}

/**
 * List full prep plans in one request. Prefer {@link listPrepPlans} for hub
 * rows; this is the `PlanRepository.list` path.
 */
export async function listFullPrepPlans(): Promise<PlatformResult<PrepPlan[]>> {
  const result = await platformFetchResult<PrepPlan[]>('/api/prep-plans?view=full');
  if (!result.ok) return result;
  return { ok: true, status: result.status, data: result.data ?? [] };
}

export async function createPrepPlan(
  title: string,
  itemIds?: string[],
  opts?: CreatePrepPlanOptions,
): Promise<PlatformResult<PrepPlan>> {
  return platformFetchResult<PrepPlan>('/api/prep-plans', {
    method: 'POST',
    body: JSON.stringify({
      title,
      itemIds,
      ...(opts?.origin && opts.origin !== 'manual' ? { origin: opts.origin } : {}),
      ...(opts?.sourceTemplateId ? { sourceTemplateId: opts.sourceTemplateId } : {}),
      ...(opts?.generationParams ? { generationParams: opts.generationParams } : {}),
    }),
  });
}

export async function getPrepPlan(id: string): Promise<PlatformResult<PrepPlan>> {
  return platformFetchResult<PrepPlan>(`/api/prep-plans/${encodeURIComponent(id)}`);
}

export async function refreshFreePracticePlan(
  id: string,
  itemIds: readonly string[],
): Promise<PlatformResult<PrepPlan>> {
  return platformFetchResult<PrepPlan>(
    `/api/prep-plans/${encodeURIComponent(id)}/refresh-free-set`,
    {
      method: 'POST',
      body: JSON.stringify({ itemIds }),
    },
  );
}

export async function updatePrepPlan(
  id: string,
  patch: {
    title?: string;
    notes?: string;
    itemIds?: string[];
    completedItems?: string[];
    completedAdd?: string[];
    completedRemove?: string[];
  },
): Promise<PlatformResult<PrepPlan>> {
  return platformFetchResult<PrepPlan>(`/api/prep-plans/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function deletePrepPlan(id: string): Promise<PlatformResult<{ ok: boolean }>> {
  return platformFetchResult<{ ok: boolean }>(`/api/prep-plans/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/**
 * Archive or restore a plan. Archiving never deletes: the plan and its progress
 * stay readable and come back with restore. 404 when the plan is not the
 * caller's.
 */
export async function setPrepPlanArchived(
  id: string,
  archived: boolean,
): Promise<PlatformResult<{ ok: boolean; archivedAt: string | null }>> {
  return platformFetchResult<{ ok: boolean; archivedAt: string | null }>(
    `/api/prep-plans/${encodeURIComponent(id)}/${archived ? 'archive' : 'restore'}`,
    { method: 'POST' },
  );
}
