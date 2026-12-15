/**
 * The catalog's one casing rule for problem titles, shared by the catalog lint
 * test and the catalog scripts under `scripts/catalog/`.
 *
 * Rule: Title Case in the AP form. Every word starts upper-case
 * except the short function words below, which stay lower-case unless they
 * open or close the title. Words that already carry capitals or digits
 * (`LRU`, `BST`, `GetRandom`, `2D`, `II`, `O(1)`) are kept as written, and
 * only the first segment of a hyphenated word is checked (`N-ary`, `In-Order`).
 */

const TITLE_MINOR_WORDS: ReadonlySet<string> = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'nor',
  'but',
  'if',
  'of',
  'in',
  'on',
  'at',
  'to',
  'by',
  'for',
  'as',
  'via',
  'vs',
  'per',
]);

/** Separators reserved for page titles and breadcrumbs (`Title · LinearBits`). */
export const RESERVED_TITLE_SEPARATORS = ['·', '|'] as const;

function wordCore(word: string): { lead: string; core: string; tail: string } {
  const match = /^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/.exec(word);
  return { lead: match?.[1] ?? '', core: match?.[2] ?? word, tail: match?.[3] ?? '' };
}

function firstSegment(core: string): string {
  return core.split('-')[0] ?? core;
}

/** Words of `title` that break the casing rule (empty when the title conforms). */
export function titleCaseViolations(title: string): string[] {
  const words = title.trim().split(/\s+/);
  const last = words.length - 1;
  const violations: string[] = [];
  words.forEach((word, index) => {
    const { core } = wordCore(word);
    const segment = firstSegment(core);
    if (!/^[a-z]/.test(segment)) return;
    const edge = index === 0 || index === last;
    if (!edge && segment === core && TITLE_MINOR_WORDS.has(segment)) return;
    violations.push(word);
  });
  for (const word of words.slice(1, -1)) {
    const { core } = wordCore(word);
    if (TITLE_MINOR_WORDS.has(core.toLowerCase()) && /^[A-Z][a-z]*$/.test(core)) {
      violations.push(word);
    }
  }
  return violations;
}

/** Rewrite `title` to the casing rule without touching words that carry their own capitals. */
export function toTitleCase(title: string): string {
  const words = title.trim().split(/\s+/);
  const last = words.length - 1;
  return words
    .map((word, index) => {
      const { lead, core, tail } = wordCore(word);
      if (!core) return word;
      const [head = '', ...rest] = core.split('-');
      const lower = head.toLowerCase();
      const edge = index === 0 || index === last;
      let nextHead = head;
      if (
        !edge &&
        rest.length === 0 &&
        TITLE_MINOR_WORDS.has(lower) &&
        /^[A-Za-z][a-z]*$/.test(head)
      ) {
        nextHead = lower;
      } else if (/^[a-z]/.test(head)) {
        nextHead = head.charAt(0).toUpperCase() + head.slice(1);
      }
      return lead + [nextHead, ...rest].join('-') + tail;
    })
    .join(' ');
}

const KEY_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'in',
  'on',
  'to',
  'by',
  'for',
  'and',
  'with',
  'from',
]);
const KEY_LEAD_VERBS = new Set(['find', 'get', 'is', 'implement', 'print', 'check', 'calculate']);

/**
 * Comparison key for duplicate detection: the title's significant words,
 * singular and sorted, with articles, prepositions, and a leading verb such as
 * "Find" removed — so "Find top K frequent elements" and "Top K Frequent
 * Elements", or "Max Sum of Subarray Size K" and "Max Subarray Sum (Size K)",
 * share one key.
 */
export function duplicateTitleKey(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((word) => word && !KEY_STOP_WORDS.has(word))
    .map((word) =>
      word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word,
    );
  while (words.length > 1 && KEY_LEAD_VERBS.has(words[0]!)) words.shift();
  return [...words].sort().join(' ');
}
