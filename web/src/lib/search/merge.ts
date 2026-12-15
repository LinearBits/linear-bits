import { titleCollator } from './score';
import type { SearchHit, SearchHitKind, SearchSection, ServerSearchHit } from './types';

const SECTION_ORDER: ReadonlyArray<{ id: string; label: string; kinds: SearchHitKind[] }> = [
  { id: 'recent', label: 'Recent', kinds: [] },
  { id: 'courses', label: 'Courses', kinds: ['course'] },
  { id: 'problems', label: 'Lessons & problems', kinds: ['problem'] },
  { id: 'categories', label: 'Categories', kinds: ['category'] },
  { id: 'glossary', label: 'Glossary', kinds: ['glossary'] },
  { id: 'plans', label: 'Practice', kinds: ['plan'] },
  { id: 'games', label: 'Games', kinds: ['game'] },
  { id: 'skills', label: 'Skills', kinds: ['skill'] },
  { id: 'interviews', label: 'Interviews', kinds: ['interview'] },
  { id: 'rooms', label: 'Collab Rooms', kinds: ['room'] },
  { id: 'jobs', label: 'Career & Jobs', kinds: ['job_application', 'company', 'resume'] },
  { id: 'knowledge', label: 'Knowledge & Articles', kinds: ['article', 'knowledge'] },
  { id: 'bookings', label: 'Bookings', kinds: ['booking'] },
  { id: 'support', label: 'Support Tickets', kinds: ['ticket'] },
  {
    id: 'erp',
    label: 'ERP Workspace',
    kinds: [
      'erp_customer',
      'erp_order',
      'erp_invoice',
      'erp_product',
      'erp_employee',
      'erp_ticket',
      'erp_document',
    ],
  },
  { id: 'people', label: 'People', kinds: ['person'] },
  { id: 'actions', label: 'Actions', kinds: ['action', 'panel', 'effect'] },
];

const UNIFIED_SERVER_KINDS = new Set<string>([
  'plan',
  'interview',
  'room',
  'article',
  'knowledge',
  'ticket',
  'booking',
  'job_application',
  'company',
  'person',
  'erp_customer',
  'erp_order',
  'erp_invoice',
  'erp_product',
  'erp_employee',
  'erp_ticket',
  'erp_document',
]);

/**
 * Whether a GET /api/search row can be opened directly from the unified
 * enterprise omnibar. Excludes unhosted arcade `game` rows and legacy `canvas`
 * rows without an explicit route, while admitting every unified enterprise
 * entity (ERP records, Jobs applications/companies/resumes with URL,
 * Knowledge articles, Support tickets, Bookings, Rooms, and People).
 */
export function isUnifiedServerHit(hit: Pick<ServerSearchHit, 'kind' | 'url'>): boolean {
  if (UNIFIED_SERVER_KINDS.has(hit.kind)) return true;
  if (hit.kind === 'resume' && Boolean(hit.url)) return true;
  return false;
}

export function serverHitToSearchHit(hit: ServerSearchHit): SearchHit {
  const normalizedKind: SearchHitKind = hit.kind === 'lesson' ? 'problem' : hit.kind;
  return {
    kind: normalizedKind,
    id: hit.id,
    title: hit.title,
    ...(hit.subtitle ? { subtitle: hit.subtitle } : {}),
    ...(hit.category ? { category: hit.category } : {}),
    ...(hit.url ? { href: hit.url } : {}),
    ...(hit.tenantId ? { tenantId: hit.tenantId } : {}),
    ...(hit.tenantName ? { tenantName: hit.tenantName } : {}),
    score: hit.score,
  };
}

/**
 * Group client + server hits into stable sections.
 * When `recentIds` is provided and the query is empty, a Recent section is prepended.
 */
export function mergeSearchSections(
  clientHits: SearchHit[],
  serverHits: SearchHit[],
  opts?: { query?: string; recentIds?: string[]; recentHits?: SearchHit[] },
): SearchSection[] {
  const query = opts?.query?.trim() ?? '';
  // Client and server index the same catalog, so most queries produce the same
  // item twice. Rendering both gave duplicate rows, duplicate React keys, and a
  // `hitIndexByKey` that pointed keyboard selection at the wrong hit — so the
  // better-scoring copy of each `kind:id` wins.
  const bestByKey = new Map<string, SearchHit>();
  for (const hit of [...clientHits, ...serverHits]) {
    const key = `${hit.kind}:${hit.id}`;
    const existing = bestByKey.get(key);
    if (!existing || hit.score > existing.score) bestByKey.set(key, hit);
  }

  const byKind = new Map<SearchHitKind, SearchHit[]>();
  for (const hit of bestByKey.values()) {
    const list = byKind.get(hit.kind) ?? [];
    list.push(hit);
    byKind.set(hit.kind, list);
  }
  for (const list of byKind.values()) {
    list.sort((a, b) => b.score - a.score || titleCollator.compare(a.title, b.title));
  }

  const sections: SearchSection[] = [];

  if (!query && opts?.recentHits && opts.recentHits.length > 0) {
    sections.push({ id: 'recent', label: 'Recent', hits: opts.recentHits });
  }

  for (const def of SECTION_ORDER) {
    if (def.id === 'recent') continue;
    const hits: SearchHit[] = [];
    for (const kind of def.kinds) {
      hits.push(...(byKind.get(kind) ?? []));
    }
    if (hits.length === 0) continue;
    // When empty query, skip dumping the entire learning catalog — only show
    // actions/panels and recent. Callers should pass a filtered client set.
    if (
      !query &&
      (def.id === 'courses' ||
        def.id === 'problems' ||
        def.id === 'categories' ||
        def.id === 'glossary')
    ) {
      continue;
    }
    sections.push({ id: def.id, label: def.label, hits });
  }

  return sections;
}

/** Flat ordered list of hits from sections (for keyboard selection). */
export function flattenSearchSections(sections: SearchSection[]): SearchHit[] {
  return sections.flatMap((s) => s.hits);
}
