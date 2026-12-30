/**
 * Inverted-index BM25, prefix, and fuzzy typo-tolerant client search built on
 * `minisearch` (MIT). Keeps accent folding aligned with `score.ts` while
 * avoiding O(N) substring scans over large catalogs.
 */
import MiniSearch from 'minisearch';
import { documentMatchesFacets } from './score';
import type { SearchDocument, SearchFacets, SearchHit } from './types';

const NON_ASCII = /[^\u0020-\u007e]/;

function foldTerm(value: string): string {
  const lower = value.toLowerCase();
  return NON_ASCII.test(lower) ? lower.normalize('NFD').replace(/\p{M}/gu, '') : lower;
}

export interface FuzzySearchOptions {
  limit?: number;
  facets?: SearchFacets;
  fuzzy?: number | boolean;
}

export interface FuzzySearchIndex {
  readonly size: number;
  search(query: string, options?: FuzzySearchOptions): SearchHit[];
}

interface IndexedRecord {
  key: string;
  title: string;
  subtitle: string;
  id: string;
  keywords: string;
}

function docKey(doc: SearchDocument): string {
  return `${doc.kind}:${doc.id}`;
}

/**
 * Build a reusable MiniSearch index over `docs` with weighted fields:
 * `title` (4x), `keywords` (2x), `id` (1.5x), `subtitle` (1x).
 */
export function createFuzzySearchIndex(docs: readonly SearchDocument[]): FuzzySearchIndex {
  const byKey = new Map<string, SearchDocument>();
  const mini = new MiniSearch<IndexedRecord>({
    idField: 'key',
    fields: ['title', 'keywords', 'id', 'subtitle'],
    processTerm: (term) => foldTerm(term) || null,
    searchOptions: {
      boost: { title: 4, keywords: 2, id: 1.5, subtitle: 1 },
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
    },
  });

  const records: IndexedRecord[] = [];
  for (const doc of docs) {
    const key = docKey(doc);
    if (byKey.has(key)) continue;
    byKey.set(key, doc);
    records.push({
      key,
      title: doc.title,
      subtitle: doc.subtitle ?? '',
      id: doc.id,
      keywords: (doc.keywords ?? []).join(' '),
    });
  }
  mini.addAll(records);

  return {
    size: records.length,
    search(query, options = {}) {
      const trimmed = query.trim();
      if (!trimmed) return [];
      const limit = options.limit ?? 20;
      const results = mini.search(trimmed, {
        fuzzy: options.fuzzy ?? 0.2,
        prefix: true,
      });
      const hits: SearchHit[] = [];
      for (const result of results) {
        const doc = byKey.get(String(result.id));
        if (!doc || !documentMatchesFacets(doc, options.facets)) continue;
        hits.push({ ...doc, score: result.score });
        if (hits.length >= limit) break;
      }
      return hits;
    },
  };
}
