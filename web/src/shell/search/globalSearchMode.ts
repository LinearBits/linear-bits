import type { ActiveProductMode } from '@/lib/navigation/productMode';
import type { GatedRoute } from '@/lib/navigation/routeDefs';
import type { SearchHit, SearchHitKind } from '@/lib/search';

/**
 * Route-gate lookup per hit kind (`null` means in-place action/panel/entity hit).
 */
export const HIT_KIND_ROUTE: Record<SearchHitKind, GatedRoute | null> = {
  course: 'course',
  problem: 'workspace',
  category: 'workspace',
  glossary: null,
  game: 'dojo',
  action: null,
  panel: null,
  effect: null,
  plan: 'plans',
  resume: 'jobs',
  interview: 'interview',
  canvas: 'interview',
  room: 'interview',
  skill: 'tech',
  article: 'articles',
  knowledge: null,
  ticket: null,
  booking: 'interviews',
  job_application: 'jobs',
  company: 'jobs',
  person: null,
  erp_customer: null,
  erp_order: null,
  erp_invoice: null,
  erp_product: null,
  erp_employee: null,
  erp_ticket: null,
  erp_document: null,
};

export function hitKey(hit: SearchHit): string {
  return `${hit.kind}:${hit.id}`;
}

const ERP_HIT_KINDS = new Set<SearchHitKind>([
  'erp_customer',
  'erp_order',
  'erp_invoice',
  'erp_product',
  'erp_employee',
  'erp_ticket',
  'erp_document',
]);
const JOBS_HIT_KINDS = new Set<SearchHitKind>(['job_application', 'resume']);

export function isSearchHitAllowedInMode(hit: SearchHit, mode: ActiveProductMode): boolean {
  if (hit.kind === 'action' || hit.kind === 'panel' || hit.kind === 'effect') return true;
  if (mode === 'erp') {
    return hit.category === 'erp' || ERP_HIT_KINDS.has(hit.kind);
  }
  if (mode === 'jobs') {
    return hit.category === 'jobs' || JOBS_HIT_KINDS.has(hit.kind) || hit.kind === 'company';
  }
  if (ERP_HIT_KINDS.has(hit.kind) || JOBS_HIT_KINDS.has(hit.kind)) return false;
  if (hit.category === 'erp' || hit.category === 'jobs') return false;
  return true;
}

export function searchPlaceholderForMode(mode: ActiveProductMode): string {
  switch (mode) {
    case 'erp':
      return 'Search ERP modules, screens, records, docs…';
    case 'jobs':
      return 'Search jobs, applications, résumés, or jump…';
    case 'learn':
      return 'Search courses, problems, plans, or commands…';
  }
}

export function searchEmptyHintForMode(mode: ActiveProductMode, hasQuery: boolean): string {
  if (hasQuery) {
    switch (mode) {
      case 'erp':
        return 'Try a module name, record, doc, or command.';
      case 'jobs':
        return 'Try a company, role, résumé, or command.';
      case 'learn':
        return 'Try a problem name, a topic, or an action.';
    }
  }
  switch (mode) {
    case 'erp':
      return 'Jump to ERP modules, records, docs, or run an action.';
    case 'jobs':
      return 'Jump to jobs, pipeline, résumés, or run an action.';
    case 'learn':
      return 'Jump to problems, topics, plans, or run an action.';
  }
}
