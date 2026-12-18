/**
 * Tokenize problem-brief prose and spot constraint / structure / action words
 * worth circling in Guided reading mode.
 *
 * Matching is layered: multi-word phrases first, then scored single terms.
 * Seeds are ranked and capped so briefs stay readable.
 */

export type BriefTextToken =
  | { kind: 'word' | 'phrase'; text: string; index: number }
  | { kind: 'gap'; text: string };

/** Word-ish run: identifiers, ranges (1..n), n+1, 10^5, dup^missing — not trailing punctuation. */
const WORD_RE = /(?:\d+\.\.[A-Za-z0-9]+|\d+\^[A-Za-z0-9]+|[A-Za-z][A-Za-z0-9_^|-]*(?:\+\d+)?|\d+)/g;

/** Score bands — higher wins when capping seeds. */
export const TERM_SCORE = {
  phrase: 100,
  constraint: 80,
  structure: 60,
  action: 40,
  weak: 20,
  pattern: 90,
} as const;

/** Multi-word / hyphenated phrases matched greedily (longest first). */
const IMPORTANT_PHRASES: readonly string[] = [
  'sliding window',
  'two pointers',
  'binary search',
  'linked list',
  'deep copy',
  'level order',
  'level-order',
  'extract min',
  'extract-min',
  'extract max',
  'extract-max',
  'union find',
  'union-find',
  'prefix tree',
  'shortest path',
  'topological sort',
  'dynamic programming',
  'breadth first',
  'breadth-first',
  'depth first',
  'depth-first',
  'in place',
  'in-place',
  'out of order',
  'out-of-order',
  'min heap',
  'min-heap',
  'max heap',
  'max-heap',
  'binary tree',
  'binary heap',
  'adjacent pairs',
  'visit sequence',
  'child nodes',
  'next pointer',
  'sift up',
  'sift-up',
  'sift down',
  'sift-down',
  'top k',
  'find target',
  'every node',
  'every path',
  'safe spot',
  'frequency table',
  'count map',
  'hash map',
  'hash table',
].sort((a, b) => b.length - a.length);

/**
 * Each phrase's words, split once. The matcher runs at every word start of
 * every brief line, and re-splitting ~45 phrases with a regex there minted
 * thousands of throwaway arrays per brief render. Same order as above, so the
 * first (longest) match is unchanged.
 */
const IMPORTANT_PHRASE_PARTS: readonly (readonly string[])[] = IMPORTANT_PHRASES.map((phrase) =>
  phrase.split(/[\s-]+/).filter(Boolean),
).filter((parts) => parts.length > 0);

/** Length of the `[a-z0-9]` run starting at `start` (input already lower-cased). */
function alnumRunLength(lower: string, start: number): number {
  let end = start;
  while (end < lower.length) {
    const code = lower.charCodeAt(end);
    if (!((code >= 97 && code <= 122) || (code >= 48 && code <= 57))) break;
    end += 1;
  }
  return end - start;
}

/**
 * Phrase parts bucketed by the word run their first part opens with. A phrase
 * can only match where the source's word run at the cursor equals that key (its
 * first part must be followed by a separator or a word boundary), so each word
 * start tests its own bucket instead of every phrase. Buckets keep the
 * longest-first order, so the first match is unchanged.
 */
const PHRASE_PARTS_BY_FIRST_WORD: ReadonlyMap<string, readonly (readonly string[])[]> = (() => {
  const buckets = new Map<string, (readonly string[])[]>();
  for (const parts of IMPORTANT_PHRASE_PARTS) {
    const first = parts[0]!;
    const key = first.slice(0, alnumRunLength(first, 0));
    const bucket = buckets.get(key);
    if (bucket) bucket.push(parts);
    else buckets.set(key, [parts]);
  }
  return buckets;
})();

/** Hard constraint / ask nouns — highest single-token priority. */
const CONSTRAINT_TERMS = new Set(
  [
    'duplicate',
    'duplicated',
    'duplicates',
    'missing',
    'unique',
    'distinct',
    'sorted',
    'unsorted',
    'contiguous',
    'consecutive',
    'substring',
    'subsequence',
    'subarray',
    'subset',
    'subsets',
    'permutation',
    'permutations',
    'palindrome',
    'anagram',
    'anagrams',
    'parentheses',
    'parenthesis',
    'xor',
    'target',
    'minimum',
    'maximum',
    'longest',
    'shortest',
    'smallest',
    'largest',
    'cheapest',
    'exactly',
    'least',
    'most',
    'without',
    'inplace',
    'acyclic',
    'cycle',
    'cycles',
    'reachable',
    'unreachable',
    'overlapping',
    'overlap',
    'balanced',
    'valid',
    'invalid',
    'safe',
    'ancestor',
    'diameter',
    'island',
    'islands',
    'interval',
    'intervals',
    'window',
    'windows',
    'matrix',
    'grid',
    'obstacle',
    'obstacles',
    'capacity',
    'median',
    'frequency',
    'frequencies',
    'pattern',
    'patterns',
  ].map((t) => t.toLowerCase()),
);

/** Data-structure / algorithm lexicon. */
const STRUCTURE_TERMS = new Set(
  [
    'node',
    'nodes',
    'edge',
    'edges',
    'path',
    'paths',
    'tree',
    'trees',
    'graph',
    'graphs',
    'heap',
    'heaps',
    'queue',
    'queues',
    'stack',
    'stacks',
    'array',
    'arrays',
    'list',
    'lists',
    'string',
    'strings',
    'prefix',
    'suffix',
    'trie',
    'dfs',
    'bfs',
    'backtrack',
    'backtracking',
    'recurse',
    'recursive',
    'pointer',
    'pointers',
    'index',
    'indexes',
    'indices',
    'sequence',
    'sequences',
    'parent',
    'child',
    'children',
    'root',
    'leaf',
    'leaves',
    'head',
    'tail',
    'predecessor',
    'successor',
    'neighbor',
    'neighbors',
    'component',
    'components',
    'topology',
    'topological',
    'bipartite',
    'binary',
    'bit',
    'bits',
    'mask',
    'masks',
    'modulo',
    'remainder',
    'distance',
    'distances',
    'weight',
    'weights',
    'priority',
    'bucket',
    'buckets',
    'hash',
    'map',
    'set',
    'row',
    'rows',
    'column',
    'columns',
    'queen',
    'queens',
    'board',
    'postfix',
    'infix',
    'word',
    'words',
  ].map((t) => t.toLowerCase()),
);

/** Meaningful actions — lower than structure/constraint. */
const ACTION_TERMS = new Set(
  [
    'insert',
    'extract',
    'clone',
    'merge',
    'partition',
    'rotate',
    'search',
    'traverse',
    'traversal',
    'sort',
    'swap',
    'swapping',
    'flip',
    'flipping',
    'walk',
    'walking',
    'visit',
    'visiting',
    'count',
    'tally',
    'decide',
    'determine',
    'modify',
    'modifying',
    'place',
    'placing',
    'connect',
    'connecting',
    'link',
    'linking',
    'union',
    'scan',
    'scanning',
    'build',
    'building',
    'create',
    'creating',
    'remove',
    'removing',
    'delete',
    'reverse',
    'reversing',
    'permute',
    'combine',
    'split',
    'compare',
    'comparing',
    'keep',
    'keeping',
    'pull',
    'pulls',
    'float',
    'floats',
    'compute',
    'group',
    'push',
    'pop',
    'pack',
    'convert',
    'encode',
    'decode',
  ].map((t) => t.toLowerCase()),
);

/**
 * Weak singles — only seed when they appear in a strong phrase, or demoted
 * heavily so they rarely survive the cap alone.
 */
const WEAK_TERMS = new Set(['find', 'return', 'n', 'm', 'k', 'range'].map((t) => t.toLowerCase()));

const MAX_SEEDS_PER_TEXT = 6;

/** Per-section seed budgets for a whole brief (description + constraints + notes). */
const SECTION_SEED_BUDGET = {
  description: 4,
  constraints: 2,
  notes: 2,
  pitfall: 2,
  other: 1,
} as const;

type SeedSectionKind = keyof typeof SECTION_SEED_BUDGET;

function normalizeToken(text: string): string {
  return text.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

/** Pattern detectors for ranges / offsets / complexity / bit tricks / exponents. */
function patternScore(raw: string): number | null {
  if (/^\d+\.\.[a-z0-9]+$/i.test(raw) || /^[a-z]\+\d+$/i.test(raw)) {
    return TERM_SCORE.pattern;
  }
  if (/^\d+\^\d+$/i.test(raw) || /^10\^\d+$/i.test(raw)) {
    return TERM_SCORE.pattern;
  }
  if (/^o\(\d+\)$/i.test(raw) || /[\^&|]$/.test(raw) || raw.includes('^')) {
    return TERM_SCORE.pattern;
  }
  return null;
}

function singleTermScore(text: string): number | null {
  const raw = text.trim();
  if (!raw) return null;
  const pattern = patternScore(raw);
  if (pattern != null) return pattern;
  const norm = normalizeToken(raw);
  if (!norm) return null;
  if (CONSTRAINT_TERMS.has(norm)) return TERM_SCORE.constraint;
  if (STRUCTURE_TERMS.has(norm)) return TERM_SCORE.structure;
  if (ACTION_TERMS.has(norm)) return TERM_SCORE.action;
  if (WEAK_TERMS.has(norm)) return TERM_SCORE.weak;
  return null;
}

/** True when a token looks like a constraint / structure / action worth circling. */
export function isImportantBriefTerm(text: string): boolean {
  return singleTermScore(text) != null;
}

const TOKENIZE_CACHE_MAX = 128;
/**
 * Seeding tokenizes every brief section (and bound chips more than once), then
 * the guided renderer tokenizes the same paragraphs again; results are shared,
 * read-only, and evicted oldest-first.
 */
const tokenizeCache = new Map<string, readonly BriefTextToken[]>();

/**
 * Split prose into clickable words / phrases + gaps (whitespace / punctuation).
 * Phrases are matched greedily and consume multiple word-ish runs as one token.
 */
export function tokenizeBriefText(text: string): readonly BriefTextToken[] {
  const hit = tokenizeCache.get(text);
  if (hit) return hit;
  const tokens = tokenizeUncached(text);
  tokenizeCache.set(text, tokens);
  if (tokenizeCache.size > TOKENIZE_CACHE_MAX) {
    tokenizeCache.delete(tokenizeCache.keys().next().value!);
  }
  return tokens;
}

function tokenizeUncached(text: string): BriefTextToken[] {
  const out: BriefTextToken[] = [];
  let cursor = 0;
  let tokenIndex = 0;
  const sourceLower = text.toLowerCase();

  while (cursor < text.length) {
    // Skip leading non-word chars as a gap.
    if (!/[A-Za-z0-9]/.test(text[cursor] ?? '')) {
      let gapEnd = cursor + 1;
      while (gapEnd < text.length && !/[A-Za-z0-9]/.test(text[gapEnd] ?? '')) {
        gapEnd += 1;
      }
      out.push({ kind: 'gap', text: text.slice(cursor, gapEnd) });
      cursor = gapEnd;
      continue;
    }

    // Try phrase match at this word start (hyphen/space flexible via source scan).
    const phrase = matchPhraseFlexible(sourceLower, text, cursor);
    if (phrase) {
      out.push({ kind: 'phrase', text: phrase.raw, index: tokenIndex });
      tokenIndex += 1;
      cursor = phrase.end;
      continue;
    }

    WORD_RE.lastIndex = cursor;
    const match = WORD_RE.exec(text);
    if (!match || match.index !== cursor) {
      // Shouldn't happen often — consume one char as gap to avoid infinite loop.
      out.push({ kind: 'gap', text: text[cursor] ?? '' });
      cursor += 1;
      continue;
    }
    out.push({ kind: 'word', text: match[0] ?? '', index: tokenIndex });
    tokenIndex += 1;
    cursor = match.index + match[0].length;
  }

  return out;
}

/**
 * Match a known phrase starting at `start` in `text`, allowing the stored phrase
 * to use spaces or hyphens interchangeably against the source.
 */
function matchPhraseFlexible(
  sourceLower: string,
  text: string,
  start: number,
): { raw: string; end: number } | null {
  const bucket = PHRASE_PARTS_BY_FIRST_WORD.get(
    sourceLower.slice(start, start + alnumRunLength(sourceLower, start)),
  );
  if (!bucket) return null;
  for (const parts of bucket) {
    let at = start;
    let ok = true;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i]!;
      if (!sourceLower.startsWith(part, at)) {
        ok = false;
        break;
      }
      at += part.length;
      if (i < parts.length - 1) {
        // Require at least one space/hyphen/emdash separator between parts.
        const sepStart = at;
        while (at < text.length && /[\s—–-]/.test(text[at] ?? '')) {
          at += 1;
        }
        if (at === sepStart) {
          ok = false;
          break;
        }
      }
    }
    if (!ok) continue;
    const beforeOk = start === 0 || !/[a-z0-9]/i.test(text[start - 1] ?? '');
    const afterOk = at >= text.length || !/[a-z0-9]/i.test(text[at] ?? '');
    if (!beforeOk || !afterOk) continue;
    return { raw: text.slice(start, at), end: at };
  }
  return null;
}

export interface SeedCandidate {
  index: number;
  text: string;
  score: number;
  kind: 'word' | 'phrase';
}

/** Ranked seed candidates for a prose blob (uncapped). */
export function collectSeedCandidates(text: string): SeedCandidate[] {
  const tokens = tokenizeBriefText(text).filter(
    (t): t is Extract<BriefTextToken, { kind: 'word' | 'phrase' }> =>
      t.kind === 'word' || t.kind === 'phrase',
  );
  const out: SeedCandidate[] = [];
  for (const token of tokens) {
    if (token.kind === 'phrase') {
      out.push({
        index: token.index,
        text: token.text,
        score: TERM_SCORE.phrase,
        kind: 'phrase',
      });
      continue;
    }
    const score = singleTermScore(token.text);
    if (score == null) continue;
    // Skip bare weak terms unless nothing stronger will fill the cap later —
    // still include them so sparse briefs can seed something.
    out.push({
      index: token.index,
      text: token.text,
      score,
      kind: 'word',
    });
  }
  return out;
}

/**
 * Word/phrase indexes that Guided mode should seed when the learner has no marks yet.
 * Ranked by score (desc), then first appearance; capped to keep circles sparse.
 */
export function seedImportantWordIndexes(
  text: string,
  maxSeeds: number = MAX_SEEDS_PER_TEXT,
): number[] {
  const candidates = collectSeedCandidates(text);
  if (candidates.length === 0) return [];

  const hasStrong = candidates.some((c) => c.score > TERM_SCORE.weak);
  const filtered = hasStrong ? candidates.filter((c) => c.score > TERM_SCORE.weak) : candidates;

  filtered.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });

  const picked = filtered.slice(0, Math.max(0, maxSeeds));
  // Stable left-to-right order for deterministic marks / UX.
  return picked.map((c) => c.index).sort((a, b) => a - b);
}

/** Cap a merged list of mark keys (pointIndex:wordIndex) across a whole brief. */
export function capSeedMarkKeys(keys: readonly string[], maxTotal = 8): string[] {
  if (keys.length <= maxTotal) return [...keys];
  // Prefer earlier points (description before notes), then lower word indexes.
  const sorted = [...keys].sort((a, b) => {
    const [ap = 0, aw = 0] = a.split(':').map(Number);
    const [bp = 0, bw = 0] = b.split(':').map(Number);
    if (ap !== bp) return ap - bp;
    return aw - bw;
  });
  return sorted.slice(0, maxTotal);
}

/**
 * Numeric / size bounds as authored in briefs: ASCII `<=` / `10^5` and the
 * typographic forms `≤`, `10⁴`, `3·10⁴`.
 */
function looksLikeNumericBound(raw: string): boolean {
  const hasCmp = /<=|>=|<|>|≤|≥/.test(raw);
  const hasQty = /\d/.test(raw) || /(?:^|[^a-z])[nmk](?:[^a-z]|$)/i.test(raw);
  if (hasCmp && hasQty) return true;
  if (/\d+\.\.[a-z0-9]+/i.test(raw) || /1\s*[….]{1,2}\s*n/i.test(raw)) return true;
  if (/\d+\^\d+/.test(raw) || /10\^\d+/.test(raw) || /10[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(raw)) return true;
  if (/[·•]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]|[·•]\s*10\^\d/.test(raw)) return true;
  return false;
}

/**
 * Score a full bounds chip as one unit (e.g. `1 <= n <= 10^5` or `1 ≤ n ≤ 10⁴`).
 * Higher when it looks like a numeric bound or constraint adjective.
 */
export function boundChipScore(text: string): number | null {
  const raw = text.trim();
  if (!raw) return null;
  if (looksLikeNumericBound(raw)) {
    return TERM_SCORE.pattern;
  }
  const score = singleTermScore(raw);
  if (score != null && score >= TERM_SCORE.constraint) return score;
  // Short chips with any important vocabulary still seed as a unit.
  if (raw.length <= 40) {
    const candidates = collectSeedCandidates(raw);
    const best = candidates.reduce((m, c) => Math.max(m, c.score), 0);
    if (best >= TERM_SCORE.constraint) return best;
  }
  return null;
}

/** Prefer whole-chip circling for short bound expressions. */
export function shouldSeedBoundAsChip(text: string): boolean {
  const raw = text.trim();
  if (!raw || raw.length > 48) return false;
  return boundChipScore(raw) != null;
}

export interface SectionSeedInput {
  pointIndex: number;
  kind: SeedSectionKind;
  text: string;
  /** When set, seed chip slots by index instead of tokenizing prose. */
  chips?: readonly string[];
}

/**
 * Build mark keys with per-section budgets so description, constraints, and
 * notes each get coverage without one section hogging the circle budget.
 */
export function buildSectionAwareSeedKeys(sections: readonly SectionSeedInput[]): string[] {
  const hasConstraints = sections.some((s) => s.kind === 'constraints');
  const maxTotal = hasConstraints ? 10 : 8;
  const used = new Set<string>();
  const out: string[] = [];

  const pushKey = (key: string) => {
    if (used.has(key) || out.length >= maxTotal) return;
    used.add(key);
    out.push(key);
  };

  // Stable section order: description → constraints → notes → pitfall → other.
  const order: SeedSectionKind[] = ['description', 'constraints', 'notes', 'pitfall', 'other'];
  for (const kind of order) {
    const budget = SECTION_SEED_BUDGET[kind];
    let taken = 0;
    for (const section of sections) {
      if (section.kind !== kind || taken >= budget || out.length >= maxTotal) continue;

      if (section.chips?.length) {
        const scored = section.chips
          .map((chip, chipIndex) => ({
            chipIndex,
            score: boundChipScore(chip) ?? 0,
          }))
          .filter((c) => c.score > 0)
          .sort((a, b) => b.score - a.score || a.chipIndex - b.chipIndex);
        for (const c of scored) {
          if (taken >= budget || out.length >= maxTotal) break;
          pushKey(markKey(section.pointIndex, c.chipIndex));
          taken += 1;
        }
        continue;
      }

      const maxForSection = Math.min(budget - taken, maxTotal - out.length);
      for (const wordIndex of seedImportantWordIndexes(section.text, maxForSection)) {
        if (taken >= budget || out.length >= maxTotal) break;
        pushKey(markKey(section.pointIndex, wordIndex));
        taken += 1;
      }
    }
  }

  return out;
}

export function markKey(pointIndex: number, wordIndex: number): string {
  return `${pointIndex}:${wordIndex}`;
}

/**
 * True for assignment / multi-op equations (`dp[i] = …`), not hyphenated
 * English (`in-place`, `26-letter`, `open-parenthesis`).
 */
export function isFormulaLikeBriefText(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 170 || trimmed.length < 4) return false;
  const hasAssignment = /[A-Za-z0-9_\]]\s*=\s*[^=]/.test(trimmed);
  const mathOps = trimmed.match(/[+*/%^]|<=|>=|==|!=|\s-\s/g) ?? [];
  if (!hasAssignment && mathOps.length < 2) return false;
  if (/\s+(?:if|for|while|return|function)\b/i.test(trimmed)) return false;
  return /^[A-Za-z0-9_+\-*/()[\]^=<>!.\s:;,%|&]+$/.test(trimmed);
}

export interface BriefGuidePoint {
  kind: SeedSectionKind | 'equation' | 'recipe' | string;
  text: string;
  items?: readonly string[];
  code?: boolean;
}

const FILL_STOPWORDS = new Set(
  [
    'a',
    'an',
    'the',
    'of',
    'to',
    'in',
    'on',
    'and',
    'or',
    'for',
    'with',
    'from',
    'that',
    'this',
    'is',
    'are',
    'be',
    'as',
    'by',
    'it',
    'its',
    'into',
    'then',
    'when',
    'each',
    'so',
    'if',
    'at',
    'use',
    'using',
    'you',
    'your',
    'we',
    'they',
    'them',
    'their',
    'can',
    'may',
    'must',
    'will',
    'do',
    'does',
    'not',
    'no',
    'only',
    'also',
    'than',
    'once',
    'after',
    'before',
    'all',
    'any',
    'some',
    'such',
    'per',
    'via',
    'how',
    'much',
    'between',
    'after',
  ].map((t) => t.toLowerCase()),
);

const MIN_SEEDS_PER_BRIEF = 2;

function seedKindForPoint(kind: string): SeedSectionKind | null {
  if (kind === 'description') return 'description';
  if (kind === 'constraints') return 'constraints';
  if (kind === 'notes') return 'notes';
  if (kind === 'pitfall' || kind === 'applications') return 'pitfall';
  return null;
}

function constraintItemsForSeed(point: BriefGuidePoint): string[] {
  if (point.items?.length) {
    return point.items.map((item) => item.trim()).filter(Boolean);
  }
  return point.text
    .split(/\s*[·|]\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function fillContentWordSeeds(sections: readonly SectionSeedInput[], existing: string[]): string[] {
  const used = new Set(existing);
  const out = [...existing];
  if (out.length >= MIN_SEEDS_PER_BRIEF) return out;

  const take = (key: string) => {
    if (used.has(key) || out.length >= MIN_SEEDS_PER_BRIEF) return;
    used.add(key);
    out.push(key);
  };

  const order: SeedSectionKind[] = ['description', 'notes', 'pitfall', 'other'];
  for (const kind of order) {
    for (const section of sections) {
      if (section.kind !== kind || section.chips?.length) continue;
      const tokens = tokenizeBriefText(section.text).filter(
        (t): t is Extract<BriefTextToken, { kind: 'word' | 'phrase' }> =>
          t.kind === 'word' || t.kind === 'phrase',
      );
      for (const token of tokens) {
        const norm = normalizeToken(token.text);
        if (!norm || FILL_STOPWORDS.has(norm) || /^\d+$/.test(norm)) continue;
        if (norm.length < 4 && singleTermScore(token.text) == null) continue;
        take(markKey(section.pointIndex, token.index));
        if (out.length >= MIN_SEEDS_PER_BRIEF) return out;
      }
    }
  }

  if (out.length >= MIN_SEEDS_PER_BRIEF) return out;

  for (const section of sections) {
    if (section.chips?.length) {
      for (let i = 0; i < section.chips.length; i += 1) take(markKey(section.pointIndex, i));
      if (out.length >= MIN_SEEDS_PER_BRIEF) return out;
      continue;
    }
    const tokens = tokenizeBriefText(section.text).filter(
      (t): t is Extract<BriefTextToken, { kind: 'word' | 'phrase' }> =>
        t.kind === 'word' || t.kind === 'phrase',
    );
    for (const token of tokens) {
      take(markKey(section.pointIndex, token.index));
      if (out.length >= MIN_SEEDS_PER_BRIEF) return out;
    }
  }

  return out;
}

/**
 * Mark keys BriefStatements seeds when Guide turns on. Shared with catalog
 * tests so the UI path and the “every problem” gate cannot drift.
 */
export function seedKeysForBriefPoints(points: readonly BriefGuidePoint[]): string[] {
  const sections: SectionSeedInput[] = [];
  points.forEach((point, pointIndex) => {
    if (point.kind === 'recipe' || point.kind === 'equation' || point.code) return;
    if (point.kind !== 'constraints' && isFormulaLikeBriefText(point.text)) return;
    const kind = seedKindForPoint(point.kind);
    if (!kind) return;
    if (point.kind === 'constraints') {
      sections.push({
        pointIndex,
        kind,
        text: point.text,
        chips: constraintItemsForSeed(point),
      });
      return;
    }
    sections.push({ pointIndex, kind, text: point.text });
  });
  return fillContentWordSeeds(sections, buildSectionAwareSeedKeys(sections));
}
