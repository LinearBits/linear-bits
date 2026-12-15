import type { SearchDocument, SearchFacets } from './types';

/** Title tie-break shared by every ranked list; `localeCompare` re-resolves the locale per call. */
export const titleCollator = new Intl.Collator();

/** Strip non-alphanumeric chars for punctuation-free matching (two-sum ↔ twosum). */
export function compactSearchText(value: string): string {
  return value.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

export function parseSearchTerms(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

type FieldBlob = {
  title: string;
  subtitle: string;
  id: string;
  compactId: string;
  keywords: string;
  text: string;
  compactText: string;
  compactTitle: string;
  compactKeywords: string;
};

/**
 * The blob is a pure function of the document, but it was rebuilt for every doc
 * on every call — four `toLowerCase`s, a join, a template concat and three
 * `compactSearchText` regex passes over the full concatenated text, across
 * ~450-600 indexed docs, inside a `useMemo` keyed on the raw query. That is
 * thousands of allocations and regex passes per keystroke, in a render body.
 *
 * A WeakMap keyed on the document is the right lifetime: documents are rebuilt
 * only when the catalog generation changes (see `getClientSearchIndex`), and
 * entries die with the index they belong to.
 */
const blobCache = new WeakMap<SearchDocument, FieldBlob>();

function fieldBlob(doc: SearchDocument): FieldBlob {
  const cached = blobCache.get(doc);
  if (cached) return cached;
  const title = doc.title.toLowerCase();
  const subtitle = (doc.subtitle ?? '').toLowerCase();
  const id = doc.id.toLowerCase();
  const keywords = (doc.keywords ?? []).join(' ').toLowerCase();
  const text = `${title} ${subtitle} ${id} ${keywords}`;
  const compactTitle = compactSearchText(title);
  const compactSubtitle = subtitle ? compactSearchText(subtitle) : '';
  const compactId = compactSearchText(id);
  const compactKeywords = keywords ? compactSearchText(keywords) : '';
  const compactText = `${compactTitle}${compactSubtitle}${compactId}${compactKeywords}`;
  const blob: FieldBlob = {
    title,
    subtitle,
    id,
    compactId,
    keywords,
    text,
    compactText,
    compactTitle,
    compactKeywords,
  };
  blobCache.set(doc, blob);
  return blob;
}

/** Cached lowercase+compacted title, for callers that rank on exact title hits. */
export function compactDocumentTitle(doc: SearchDocument): string {
  return fieldBlob(doc).compactTitle;
}

/**
 * Terms are compacted once per query, not once per document. Callers score a
 * whole index against one `terms` array (`searchClient`, `searchBrowse`, both
 * palettes), so the same one to three regex passes were being repeated across
 * every one of ~450-600 documents on every keystroke. The array identity a
 * caller loops with is exactly the right key and dies with the query.
 */
const compactTermsCache = new WeakMap<string[], string[]>();

function compactTerms(terms: string[]): string[] {
  const cached = compactTermsCache.get(terms);
  if (cached) return cached;
  const compacted = terms.map(compactSearchText);
  compactTermsCache.set(terms, compacted);
  return compacted;
}

/**
 * Multi-term AND score. Higher is better. Returns 0 when any term fails to match.
 * Weights: title prefix > title contains > compact title > subtitle/keywords/id.
 */
export function scoreDocument(doc: SearchDocument, terms: string[]): number {
  if (terms.length === 0) return 1;
  const fields = fieldBlob(doc);
  const compacted = compactTerms(terms);
  let score = 0;

  for (let index = 0; index < terms.length; index += 1) {
    const term = terms[index]!;
    // `c++` and `c#` compact to `c`. A one-character compact token matches almost every doc.
    const compactTerm = compacted[index]!.length >= 2 ? compacted[index]! : '';
    const textMatch = fields.text.includes(term);
    const compactMatch = compactTerm.length >= 2 && fields.compactText.includes(compactTerm);
    if (!textMatch && !compactMatch) return 0;

    if (fields.title.startsWith(term)) score += 8;
    else if (fields.title.includes(term)) score += 4;
    else if (compactTerm && fields.compactTitle.startsWith(compactTerm)) score += 6;
    else if (compactTerm && fields.compactTitle.includes(compactTerm)) score += 2;

    if (fields.subtitle === term) score += 3;
    else if (fields.subtitle.includes(term)) score += 1;

    if (fields.id.includes(term) || (compactTerm && fields.compactId.includes(compactTerm)))
      score += 1;

    if (
      fields.keywords.includes(term) ||
      (compactTerm && fields.compactKeywords.includes(compactTerm))
    )
      score += 2;
  }

  return score;
}

export function documentMatchesFacets(doc: SearchDocument, facets?: SearchFacets): boolean {
  if (!facets) return true;
  const f = doc.facets;
  if (facets.difficulty) {
    if (!f?.difficulty || f.difficulty.toLowerCase() !== facets.difficulty.toLowerCase())
      return false;
  }
  if (facets.track) {
    if (!f?.track || f.track.toLowerCase() !== facets.track.toLowerCase()) return false;
  }
  if (facets.tag) {
    const needle = facets.tag.toLowerCase();
    if (f?.tag?.toLowerCase() === needle) return true;
    // Lowercase each keyword as it is tested, rather than materialising a
    // lowercased copy of every keyword for every document in the index.
    const keywords = doc.keywords ?? [];
    let hit = false;
    for (const keyword of keywords) {
      const tag = keyword.toLowerCase();
      if (tag === needle || tag.includes(needle)) {
        hit = true;
        break;
      }
    }
    if (!hit) return false;
  }
  if (facets.categoryId) {
    if (!f?.categoryId || f.categoryId !== facets.categoryId) return false;
  }
  return true;
}

type ParsedQuery = { terms: string[]; compacted: string[] };

// The sidebar tree calls this once per track, category and item on every
// keystroke, so the query was re-trimmed, re-split and re-compacted a few
// hundred times per key. One query is live at a time; remember its parse.
let lastQuery = '';
let lastParsed: ParsedQuery | null = null;

function parsedQuery(query: string): ParsedQuery | null {
  if (lastParsed && query === lastQuery) return lastParsed;
  const needle = query.trim().toLowerCase();
  const terms = needle ? parseSearchTerms(needle) : [];
  const parsed = terms.length > 0 ? { terms, compacted: terms.map(compactSearchText) } : null;
  lastQuery = query;
  lastParsed = parsed;
  return parsed;
}

/** Case-insensitive substring match across fields. */
export function matchesSearchFields(query: string, ...fields: (string | undefined)[]): boolean {
  const parsed = parsedQuery(query);
  if (!parsed) return true;
  const blob = fields.map((f) => f?.trim().toLowerCase() ?? '').join(' ');
  const compactBlob = compactSearchText(blob);
  const { terms, compacted } = parsed;
  for (let index = 0; index < terms.length; index += 1) {
    const term = terms[index]!;
    const compactTerm = compacted[index]!.length >= 2 ? compacted[index]! : '';
    if (!(blob.includes(term) || (compactTerm.length >= 2 && compactBlob.includes(compactTerm))))
      return false;
  }
  return true;
}
