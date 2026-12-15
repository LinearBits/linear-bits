/**
 * Plan template views for the hub gallery. The server catalog is the source of
 * truth (`/api/prep-plans/templates`); the static `PLAN_TEMPLATES` seed backs
 * guests/offline and pre-seeds the UI while the fetch is in flight.
 */
import { useEffect, useMemo, useState } from 'react';
import { platformFetchResult, type PlatformResult } from '@/platform';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { Catalog } from '@/content/catalog';
import type { CatalogFreeSet } from '@/content/catalogLock';
import { useCatalog } from '@/content/catalogLive';
import type { Difficulty, Item } from '@/content/types';
import { getInterviewCompany } from '@/content/interviewCompanies';
import { getGuestPrepPlan, isLocalId } from '@/store/guestPersistence';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import { useEntitlements } from '@/hooks/useEntitlements';
import { requestPlansHub } from '../planOpenRequest';
import {
  FREE_PRACTICE_TEMPLATE_ID,
  freePracticeItemsForFreeAccount,
} from './freePracticeProjection';
import { PLAN_TEMPLATES } from './planTemplates';
import type { PrepPlanSummary } from './prepPlansApi';

/**
 * The template that doubles as the curated free-practice list. Mirrors the
 * seeded row id (migration 164) so a static/offline session can recognise the
 * plan without the API's `isFreeSet` flag.
 */
export { FREE_PRACTICE_TEMPLATE_ID };

export interface PlanTemplateView {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  accent?: string;
  companyId?: string;
  /** Curated program duration when a plan intentionally budgets beyond item estimates. */
  targetMinutes?: number;
  /** The one template whose problems a non-Pro account may practice. */
  isFreeSet?: boolean;
  itemIds: string[];
  problemCount: number;
  totalEstimatedMinutes: number;
  difficulty: { Easy: number; Medium: number; Hard: number };
}

// Per-template accent tints — give each starter plan its own identity so the
// grid reads as a curated shelf rather than eight identical rows. Used when a
// template row carries no accent of its own.
export const FALLBACK_TINTS = [
  '#6366f1', // indigo
  '#f43f5e', // rose
  '#0ea5e9', // sky
  '#f59e0b', // amber
  '#10b981', // emerald
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#14b8a6', // teal
] as const;

interface ApiTemplate {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  accent?: string;
  targetMinutes?: number;
  /** Omitted by the server when false, so absent means "an ordinary template". */
  isFreeSet?: boolean;
  sortOrder: number;
  itemIds: string[];
  stats: {
    itemCount: number;
    resolvedCount: number;
    estimatedMinutes: number;
    easy: number;
    medium: number;
    hard: number;
  };
}

function templateFromApi(row: ApiTemplate): PlanTemplateView {
  const company = row.id.startsWith('company-')
    ? getInterviewCompany(row.id.slice('company-'.length))
    : undefined;
  return {
    id: row.id,
    title: row.title,
    tagline: row.tagline,
    icon: row.icon,
    ...(company ? { companyId: company.id } : {}),
    ...(row.accent ? { accent: row.accent } : {}),
    ...(row.targetMinutes ? { targetMinutes: row.targetMinutes } : {}),
    ...(row.isFreeSet ? { isFreeSet: true } : {}),
    itemIds: [...row.itemIds],
    problemCount: row.itemIds.length,
    totalEstimatedMinutes: row.stats.estimatedMinutes || row.targetMinutes || 0,
    difficulty: { Easy: row.stats.easy, Medium: row.stats.medium, Hard: row.stats.hard },
  };
}

export async function fetchPlanTemplates(): Promise<PlatformResult<PlanTemplateView[]>> {
  const res = await platformFetchResult<{ templates: ApiTemplate[] }>('/api/prep-plans/templates');
  if (!res.ok) return res;
  if (!res.data?.templates) {
    return { ok: false, status: res.status, error: 'Malformed templates response' };
  }
  return {
    ok: true,
    status: res.status,
    data: [...res.data.templates].sort((a, b) => a.sortOrder - b.sortOrder).map(templateFromApi),
  };
}

// Problems without an explicit estimate count as a typical ~15-minute solve so
// template totals stay in the right ballpark instead of reading as zero.
const FALLBACK_ITEM_MINUTES = 15;

/** The template item ids the client catalog can resolve, in order. */
export function resolvableTemplateItemIds(
  itemIds: readonly string[],
  catalog: Pick<Catalog, 'getItem'>,
): string[] {
  return itemIds
    .map((id) => catalog.getItem(id))
    .filter((item): item is Item => item != null)
    .map((item) => item.id);
}

/** Count/estimate/difficulty a card should advertise from the resolved items. */
function statsFromItems(
  items: Item[],
): Pick<PlanTemplateView, 'itemIds' | 'problemCount' | 'totalEstimatedMinutes' | 'difficulty'> {
  const difficulty = { Easy: 0, Medium: 0, Hard: 0 };
  let minutes = 0;
  for (const item of items) {
    const d = item.difficulty as Difficulty | undefined;
    if (d && d in difficulty) difficulty[d] += 1;
    minutes += item.estimatedMinutes ?? FALLBACK_ITEM_MINUTES;
  }
  return {
    itemIds: items.map((item) => item.id),
    problemCount: items.length,
    totalEstimatedMinutes: minutes,
    difficulty,
  };
}

/** Build template views from the static seed, resolving items via the catalog. */
export function templatesFromStatic(catalog: Pick<Catalog, 'getItem'>): PlanTemplateView[] {
  return PLAN_TEMPLATES.map((template) => {
    const items = template.itemIds
      .map((id) => catalog.getItem(id))
      .filter((item): item is Item => item != null);
    const stats = statsFromItems(items);
    const missingCount = template.itemIds.length - items.length;
    return {
      id: template.id,
      title: template.title,
      tagline: template.tagline,
      icon: template.icon,
      ...(template.companyId ? { companyId: template.companyId } : {}),
      ...(template.targetMinutes ? { targetMinutes: template.targetMinutes } : {}),
      ...(template.isFreeSet ? { isFreeSet: true } : {}),
      ...stats,
      itemIds: [...template.itemIds],
      problemCount: template.itemIds.length,
      totalEstimatedMinutes:
        template.targetMinutes ??
        stats.totalEstimatedMinutes + missingCount * FALLBACK_ITEM_MINUTES,
    };
  });
}

/**
 * Preserve the server's complete published membership. The offline catalog is
 * intentionally Free-only, so re-resolving an API template against it would
 * erase every Pro problem and collapse paid templates to zero.
 */
export function resolveTemplateItems(
  view: PlanTemplateView,
  _catalog: Pick<Catalog, 'getItem'>,
): PlanTemplateView {
  return { ...view, itemIds: [...view.itemIds] };
}

/** The curated free-practice template, by server flag or by seeded id. */
export function isFreePracticeTemplate(view: Pick<PlanTemplateView, 'id' | 'isFreeSet'>): boolean {
  return view.isFreeSet === true || view.id === FREE_PRACTICE_TEMPLATE_ID;
}

/**
 * Hold the Free Practice card to the signed-in-Free ceiling — and only that.
 *
 * A guest sees the whole plan advertised, not only the taste-window problems
 * they can open today: the card names the total and `usePlanItemsAccess` names
 * how many of those need an account, so "Use" creates the complete list and the
 * steps beyond the taste window render locked instead of vanishing.
 */
export function filterFreePracticeTemplateForFreeAccount(
  view: PlanTemplateView,
  catalog: Catalog,
  freeSet: CatalogFreeSet,
  opensProLibrary = false,
): PlanTemplateView {
  if (opensProLibrary || !isFreePracticeTemplate(view)) return view;
  return {
    ...view,
    ...statsFromItems(freePracticeItemsForFreeAccount(view.itemIds, catalog, freeSet)),
  };
}

// Module-level cache: the server truth survives page remounts within a session,
// so the gallery only flashes from static → api once.
let cachedTemplates: PlanTemplateView[] | null = null;
let inflightTemplates: Promise<PlanTemplateView[] | null> | null = null;

/**
 * Single-flight: the page and the hub both mount `usePlanTemplates`, so a cold
 * visit used to send the same request twice. A failed load leaves the cache
 * empty so the next mount retries.
 */
function loadPlanTemplates(): Promise<PlanTemplateView[] | null> {
  if (cachedTemplates != null) return Promise.resolve(cachedTemplates);
  inflightTemplates ??= fetchPlanTemplates()
    .then((result) => {
      const rows = result.ok ? result.data : null;
      if (!rows || rows.length === 0) return null;
      cachedTemplates = rows;
      return rows;
    })
    .catch((error: unknown) => {
      // The response mapper dereferences row fields, so one malformed template
      // row threw here. With no catch, `setLoading(false)` never ran and the
      // Plans hub sat on its spinner forever instead of falling back to the
      // bundled static templates it already has.
      reportCrash(error, { where: 'plan-templates-fetch' });
      return null;
    })
    .finally(() => {
      inflightTemplates = null;
    });
  return inflightTemplates;
}

export function usePlanTemplates(): {
  templates: PlanTemplateView[];
  loading: boolean;
  source: 'api' | 'static';
} {
  const { catalog } = useCatalog();
  const freeSet = useFreeSetConfig();
  const opensProLibrary = useEntitlements().can('premium_content');
  const [apiTemplates, setApiTemplates] = useState<PlanTemplateView[] | null>(cachedTemplates);
  const [loading, setLoading] = useState(cachedTemplates == null);

  useEffect(() => {
    // The cache can fill between this render and its effect (another mount's
    // request settling in between). Returning early there left this instance
    // on the static templates with `loading` stuck true.
    if (cachedTemplates != null) {
      setApiTemplates(cachedTemplates);
      setLoading(false);
      return;
    }
    let cancelled = false;
    void loadPlanTemplates().then((rows) => {
      if (cancelled) return;
      if (rows) setApiTemplates(rows);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const staticTemplates = useMemo(() => templatesFromStatic(catalog), [catalog]);
  const rawTemplates = apiTemplates ?? staticTemplates;
  const accessResolvedTemplates = useMemo(
    () =>
      rawTemplates.map((view) =>
        filterFreePracticeTemplateForFreeAccount(view, catalog, freeSet, opensProLibrary),
      ),
    [rawTemplates, catalog, freeSet, opensProLibrary],
  );
  return apiTemplates
    ? { templates: accessResolvedTemplates, loading: false, source: 'api' }
    : { templates: accessResolvedTemplates, loading, source: 'static' };
}

/**
 * The Free Practice Plan template, or null while it is still loading / when an
 * operator has unpublished it. Surfaces that advertise the free set (the hub
 * hero, the dashboard queue) must degrade quietly rather than link to a plan
 * that does not exist.
 */
export function useFreePracticeTemplate(): {
  template: PlanTemplateView | null;
  loading: boolean;
} {
  const { templates, loading } = usePlanTemplates();
  const template = useMemo(() => templates.find(isFreePracticeTemplate) ?? null, [templates]);
  return { template, loading };
}

/**
 * The learner's existing clone of a template, if they already have one.
 *
 * Reading `sourceTemplateId` takes two paths because the two repositories
 * report it differently: the cloud list sends it on the wire (the platform row
 * type is narrower than the response), while guest summaries drop it and the
 * local store has to be consulted by id.
 */
export function findPlanIdFromTemplate(
  plans: readonly PrepPlanSummary[],
  templateId: string,
): string | null {
  for (const plan of plans) {
    const source =
      plan.sourceTemplateId ??
      (isLocalId(plan.id) ? getGuestPrepPlan(plan.id)?.sourceTemplateId : undefined);
    if (source === templateId) return plan.id;
  }
  return null;
}

/**
 * Cross-surface "start the Free Practice Plan" handshake: outside chrome
 * records the intent and navigates, and the Plans surface — the one place
 * that knows how to resume an existing clone instead of minting a second
 * one — performs it.
 *
 * `requestPlansHub` writes the hub URL (and notifies a mounted surface) so a
 * learner sitting on a plan's detail returns to the hero card.
 */
const FREE_PRACTICE_REQUEST_TTL_MS = 10_000;
let freePracticeRequestedAt = 0;

export function requestFreePracticeStart(): void {
  freePracticeRequestedAt = Date.now();
  requestPlansHub();
}

/** Read-and-clear, so a stale intent cannot start a run on a later visit. */
export function takeFreePracticeStartRequest(): boolean {
  const requestedAt = freePracticeRequestedAt;
  freePracticeRequestedAt = 0;
  return requestedAt > 0 && Date.now() - requestedAt <= FREE_PRACTICE_REQUEST_TTL_MS;
}
