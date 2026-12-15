import {
  platformAuthRequest,
  platformFetchStatus,
  requireDocument,
  type FetchResult,
} from '@linearbits/shared/api/client';

type PlanTemplateStatus = 'draft' | 'published' | 'archived';

interface AdminPlanTemplateStats {
  itemCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  estimatedMinutes: number;
  easy: number;
  medium: number;
  hard: number;
}

interface AdminPlanTemplateItem {
  itemId: string;
  position: number;
  resolved: boolean;
  title?: string;
  kind?: string;
  difficulty?: string;
  estimatedMinutes?: number;
}

export interface AdminPlanTemplate {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  accent: string | null;
  targetMinutes: number | null;
  sortOrder: number;
  isFreeSet: boolean;
  status: PlanTemplateStatus;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  referencedPlanCount: number;
  stats: AdminPlanTemplateStats;
  items: AdminPlanTemplateItem[];
  unresolvedItemIds: string[];
}

export interface PlanTemplateWrite {
  id?: string;
  title: string;
  tagline: string;
  icon: string;
  accent: string | null;
  targetMinutes: number | null;
  sortOrder: number;
  itemIds: string[];
  expectedVersion?: number;
}

type PlanTemplateList = { rows: AdminPlanTemplate[]; total: number };

export async function fetchAdminPlanTemplates(): Promise<AdminPlanTemplate[]> {
  const result = await platformFetchStatus<PlanTemplateList>('/api/admin/plan-templates');
  if (!result.ok) throw new Error(result.error);
  return Array.isArray(result.data.rows) ? result.data.rows : [];
}

export async function fetchAdminPlanTemplate(id: string): Promise<AdminPlanTemplate> {
  const result = await platformFetchStatus<AdminPlanTemplate>(
    `/api/admin/plan-templates/${encodeURIComponent(id)}`,
  );
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

/**
 * `handleCreateAdminPlanTemplate`/`handleUpdateAdminPlanTemplate` always write
 * `items` (empty array when there are none). A body missing it is a dropped
 * response, not a template with no items: `draftFromTemplate` throws on
 * `.map` before the caller can tell success from failure, which leaves the
 * write's success hidden and a later save rejected as a version conflict.
 * See Learn infra flaw audit item 201.
 */
export async function createAdminPlanTemplate(
  input: PlanTemplateWrite,
): Promise<FetchResult<AdminPlanTemplate>> {
  const res = await platformAuthRequest<AdminPlanTemplate>('/api/admin/plan-templates', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return requireDocument(res, ['items']);
}

export async function updateAdminPlanTemplate(
  id: string,
  input: PlanTemplateWrite,
): Promise<FetchResult<AdminPlanTemplate>> {
  const res = await platformAuthRequest<AdminPlanTemplate>(
    `/api/admin/plan-templates/${encodeURIComponent(id)}`,
    { method: 'PUT', body: JSON.stringify(input) },
  );
  return requireDocument(res, ['items']);
}

export function publishAdminPlanTemplate(id: string, expectedVersion: number) {
  return planTemplateLifecycle(id, 'publish', expectedVersion);
}

export function archiveAdminPlanTemplate(id: string, expectedVersion: number) {
  return planTemplateLifecycle(id, 'archive', expectedVersion);
}

export function restoreAdminPlanTemplate(id: string, expectedVersion: number) {
  return planTemplateLifecycle(id, 'restore', expectedVersion);
}

/**
 * `handlePlanTemplateLifecycle` always writes `items` after publish/archive/
 * restore. A body missing it is a dropped response, not an empty template —
 * see the same reasoning on `createAdminPlanTemplate` above and audit item 202.
 */
async function planTemplateLifecycle(
  id: string,
  action: 'publish' | 'archive' | 'restore',
  expectedVersion: number,
): Promise<FetchResult<AdminPlanTemplate>> {
  const res = await platformAuthRequest<AdminPlanTemplate>(
    `/api/admin/plan-templates/${encodeURIComponent(id)}/${action}`,
    { method: 'POST', body: JSON.stringify({ expectedVersion }) },
  );
  return requireDocument(res, ['items']);
}

export function deleteAdminPlanTemplate(
  id: string,
  expectedVersion: number,
): Promise<FetchResult<null>> {
  return platformAuthRequest<null>(`/api/admin/plan-templates/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: JSON.stringify({ expectedVersion }),
  });
}

export function reorderAdminPlanTemplates(templates: AdminPlanTemplate[]) {
  return platformAuthRequest<PlanTemplateList>('/api/admin/plan-templates/order', {
    method: 'PUT',
    body: JSON.stringify({
      items: templates.map((template) => ({ id: template.id, version: template.version })),
    }),
  });
}
