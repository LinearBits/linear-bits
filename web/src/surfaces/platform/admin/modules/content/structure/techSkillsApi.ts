import {
  platformAuthRequest,
  platformFetchStatus,
  type FetchResult,
} from '@linearbits/shared/api/client';

export type AdminTechSkillCategory = {
  id: string;
  title: string;
  summary?: string;
  icon?: string;
  sortOrder?: number;
  archived?: boolean;
};

export type AdminTechSkill = {
  id: string;
  name: string;
  lexiconName?: string;
  kind: string;
  categoryIds?: string[];
  aliases?: string[];
  summary: string;
  description?: string;
  whenToUse?: string[];
  whenNot?: string[];
  pitfalls?: Array<{ title: string; detail?: string }>;
  interviewAngles?: Array<{ prompt: string; notes?: string }>;
  interviewQuestions?: unknown[];
  resumeSignals?: Record<string, unknown>;
  cheatSheet?: Array<{ term: string; meaning: string }>;
  docsUrl?: string;
  usageExamples?: Array<{ title: string; lang?: string; code?: string; note?: string }>;
  reviewPoints?: Array<{ point: string; detail?: string }>;
  productionChecklist?: string[];
  scaleProfile?: Record<string, unknown>;
  incidentPlaybooks?: unknown[];
  courseLinks?: unknown[];
  related?: Array<{ toId: string; kind: string }>;
  icon?: string;
  sortOrder?: number;
  /** Opaque per-skill JSON; the write path keeps the stored value when omitted. */
  metadata?: unknown;
  archived?: boolean;
};

export type AdminTechSkillCatalog = {
  categories: AdminTechSkillCategory[];
  skills: AdminTechSkill[];
};

/**
 * Mirrors `SkillInput` (internal/domains/learning/techskills/repository_writes.go). Every write is
 * a full replacement — the SQL sets each column from the payload — so a partial
 * body silently blanks the fields it leaves out. `metadata` is the one
 * exception: the write path coalesces a missing value onto the stored column.
 *
 * `sortOrder` is required rather than nullable for the same reason: the server
 * reads a missing value as the int zero and writes it, so an omitted order
 * reshuffles the entry instead of leaving it where it was.
 */
export type TechSkillWrite = {
  id: string;
  name: string;
  lexiconName: string;
  kind: string;
  categoryIds: string[];
  aliases: string[];
  summary: string;
  description: string;
  whenToUse: string[];
  whenNot: string[];
  pitfalls: Array<{ title: string; detail: string }>;
  interviewAngles: Array<{ prompt: string; notes: string }>;
  interviewQuestions?: unknown[];
  resumeSignals?: Record<string, unknown>;
  cheatSheet: Array<{ term: string; meaning: string }>;
  docsUrl: string;
  usageExamples: Array<{ title: string; lang: string; code: string; note: string }>;
  reviewPoints: Array<{ point: string; detail: string }>;
  productionChecklist?: string[];
  scaleProfile?: Record<string, unknown>;
  incidentPlaybooks?: unknown[];
  courseLinks?: unknown[];
  related: Array<{ toId: string; kind: string }>;
  icon: string;
  sortOrder: number;
  metadata?: unknown;
};

export type TechSkillCategoryWrite = {
  id: string;
  title: string;
  summary: string;
  icon: string;
  sortOrder: number;
};

/** The admin catalog remains readable while the public tech flag is off. */
export async function fetchTechSkillsCatalog(): Promise<FetchResult<AdminTechSkillCatalog>> {
  const res = await platformFetchStatus<AdminTechSkillCatalog>('/api/admin/tech-skills', {
    cache: 'no-store',
  });
  if (!res.ok) return res;
  if (
    !Array.isArray(res.data?.categories) ||
    !Array.isArray(res.data?.skills) ||
    !res.data.categories.every(
      (category) =>
        category && typeof category.id === 'string' && typeof category.title === 'string',
    ) ||
    !res.data.skills.every(
      (skill) =>
        skill &&
        typeof skill.id === 'string' &&
        typeof skill.name === 'string' &&
        typeof skill.summary === 'string',
    )
  ) {
    return { ok: false, status: res.status, error: 'Tech skills catalog response is invalid.' };
  }
  return res;
}

export function createTechSkill(body: TechSkillWrite) {
  return platformAuthRequest<AdminTechSkill>('/api/tech-skills', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateTechSkill(id: string, body: TechSkillWrite) {
  return platformAuthRequest<AdminTechSkill>(`/api/tech-skills/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function deleteTechSkill(id: string) {
  return platformAuthRequest<{ ok: boolean }>(`/api/tech-skills/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/** POST creates (409 when the id is taken); PUT edits the category the path names. */
export function upsertTechSkillCategory(body: TechSkillCategoryWrite, id?: string) {
  const path = id
    ? `/api/tech-skills/categories/${encodeURIComponent(id)}`
    : '/api/tech-skills/categories';
  return platformAuthRequest<AdminTechSkillCategory>(path, {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(body),
  });
}

export function deleteTechSkillCategory(id: string) {
  return platformAuthRequest<{ ok: boolean }>(
    `/api/tech-skills/categories/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}
