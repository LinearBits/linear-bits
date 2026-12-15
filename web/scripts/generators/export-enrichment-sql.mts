/**
 * Export gists / glyphs / pattern cards from TypeScript into SQL seed statements.
 *
 *   npm run export-enrichment-sql
 *   npm run check-enrichment-sql
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import { PROBLEM_GISTS } from '../../src/content/gists';
import { PROBLEM_GLYPHS } from '../../src/content/glyphs';
import { ALL_PATTERN_CARDS } from '../../src/content/patterns';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(root, 'backend');
const embedPath = join(backendRoot, 'db', 'seeds', 'enrichment_seed.sql');
const SOURCE_GIST_CORRECTIONS: Readonly<Record<string, string>> = {
  'prep-trees-longest-path-with-different-adjacent-characters':
    'Given a tree of n nodes rooted at node 0 (parent[i] is the parent of node i, and parent[0] = −1) and a string s where s[i] is the letter of node i, return the number of nodes on the longest path in which no two adjacent nodes have the same letter.',
  'prep-math-reverse-number':
    "Given an integer n, return the integer formed by writing the decimal digits of |n| in reverse order with n's sign kept (leading zeros of the reversal disappear, so 1200 → 21 and −507 → −705).",
  'prep-math-maximum-split-of-positive-even-integers':
    'Given an integer finalSum, split it into the largest possible number of distinct positive even integers that add up to finalSum and return them in any order, or return an empty list if no such split exists.',
  'prep-math-maximum-swap':
    'Given a non-negative integer num, return the largest number you can get by swapping two of its digits at most once.',
  'prep-math-minimum-cost-to-set-cooking-time':
    'Given the key startAt under your finger, the cost moveCost of moving to a different key, the cost pushCost of pressing a key, and targetSeconds, return the minimum cost to set a microwave to targetSeconds, where up to four typed digits are read as mm:ss (minutes and seconds each 0–99).',
  'prep-math-minimum-moves-to-equal-array-elements':
    'Given an integer array nums of length n, return the minimum number of moves needed to make all elements equal, where one move adds 1 to n − 1 of the elements.',
  'prep-math-power-x-of-y':
    'Given integers base and exp, return base raised to the power exp as a 64-bit integer: 1 when exp is 0 (0^0 included) and 0 when exp is negative.',
  'prep-math-random-number':
    'Given two integers minVal and maxVal (in either order) and an integer seed, return an integer chosen uniformly at random from the inclusive range between them, using a random generator seeded with seed so the same inputs always give the same result.',
  'prep-math-random-number-not-in-array':
    'Given an integer maxVal, an integer array blocked and an integer seed, return an integer chosen uniformly at random from [0, maxVal] that is not in blocked (repeated values and values outside that range block nothing), using a random generator seeded with seed; return −1 if every value in [0, maxVal] is blocked.',
  'prep-hash-maps-find-kth-largest':
    'Given an integer array a and an integer k, return the k-th largest element of a, counting duplicates separately (the k-th value when a is sorted in descending order).',
  'prep-hash-maps-find-most-popular-cost-books':
    'Given a list of books, each with an id and a cost, return the ids of all books whose cost is the one shared by the most books, in any order.',
  'prep-hash-maps-find-top-k-frequent-elements':
    'Given an integer array a and an integer k, return the k values that occur most often in a, in any order.',
  'prep-hash-maps-object-as-key':
    'Given a list of students, each an {ID, Name} record, and a list of grade rows {Student: {ID, Name}, Grade}, return a {Student, Grade} row for every entry in the students list that has a grade row with the same ID and the same Name, in the order of the students list. A student listed twice gets a row each time; return an empty list if nothing matches.',
  'prep-streams-io-add-spaces-around-parentheses-in':
    "Given a string s, return it with every '(' and ')' set apart from its neighbours by exactly one space, every run of spaces reduced to one space, and no space at either end.",
  'prep-streams-io-check-palindrome-in-stream':
    'Given a stream of characters delivered one at a time through letter(c), return whether the complete stream reads the same forwards and backwards, comparing characters exactly.',
  'prep-streams-io-find-files-size-larger-than-5m':
    'Given a directory tree (listed as entries with path, size in bytes and isDir; the first entry is the root directory), return the sorted paths of every file strictly larger than 5 MiB (5 × 1024 × 1024 = 5,242,880 bytes); directories are never counted.',
  'prep-streams-io-find-kth-largest-in-stream':
    'Given an integer k and an initial list of integers nums, build a stream object whose add(val) appends val and returns the kth largest value seen so far (duplicates count separately); at least k values are guaranteed to have been seen whenever add returns.',
  'prep-streams-io-rate-limiter-iterator':
    'Given a list of values, a refill rate r (tokens per second) and a burst capacity b, implement an iterator: hasNext() reports whether values remain, and next() returns the next value in order, first waiting as long as needed so that a token bucket is never overdrawn. The bucket starts full with b tokens, gains r tokens per elapsed second up to b, and each returned value spends one token.',
  'prep-sorting-sort-integers-by-the-power-value':
    'Given integers lo, hi and k, where the power of x is the number of steps to reach 1 by replacing x with x / 2 when x is even and with 3x + 1 when x is odd, sort the integers in [lo, hi] by power ascending (ties by the smaller value) and return the k-th one (1-based).',
  'prep-sorting-top-k-frequent-elements':
    'Given an integer array nums and an integer k, return the k values that occur most often in nums, in any order; the answer is guaranteed to be unique.',
  'prep-strings-find-all-subset-words':
    "Given a string text and a list of words, return (in any order) every word that can be spelled from text's letters, using each letter at most as many times as it occurs in text; each word is checked on its own against all of text.",
  'prep-strings-is-isomorphic':
    'Given two strings s and t of the same length, return true if the characters of s can be replaced to produce t, with every occurrence of a character replaced by the same character and no two characters replaced by the same one (a character may map to itself), and false otherwise.',
  'prep-strings-longest-common-prefix':
    'Given an array of strings strs, return the longest string that is a prefix of every string in strs, or the empty string if they share no common prefix.',
  'prep-strings-find-and-replace-in-string':
    'Given a string s and k operations (indices[i], sources[i], targets[i]), replace sources[i] with targets[i] wherever sources[i] occurs in the original s starting at indices[i], applying all such replacements simultaneously, and return the resulting string; indices may be unsorted or repeated, and the replacements that apply never overlap.',
  'prep-strings-longest-substring-with-unique':
    'Given a string s, return the length of the longest substring of s (a contiguous run of characters) that contains no repeated character.',
  'prep-strings-ransom-note':
    'Given two strings note and magazine, return true if note can be spelled from the letters of magazine with each magazine letter used at most once; otherwise return false.',
  'prep-strings-rotate-string':
    'Given two strings s and goal, return true if goal can be obtained from s by some number of rotations (each moves the first character of s to the end), otherwise false.',
  'prep-strings-run-length-encoding':
    'Given a string s, return its run-length encoding: each maximal run of equal adjacent characters becomes that character followed by the run\'s length in decimal ("aaabbc" → "a3b2c1"); an empty s returns "".',
  'prep-strings-minimum-time-to-make-rope-colorful':
    'Given a string colors and an array neededTime of the same length, where balloon i has color colors[i] and takes neededTime[i] to remove, return the minimum total time to remove balloons so that no two adjacent remaining balloons share a color.',
  'prep-strings-find-repeated-substrings-size-k':
    'Given a string s and an integer k, return, in any order, every distinct substring of length k that occurs at least twice in s (occurrences may overlap); return an empty list if there is none.',
  'prep-strings-longest-palindromic-substring':
    'Given a string s, return the longest substring of s that is a palindrome (reads the same forwards and backwards); if several substrings share the maximum length, any one of them is accepted.',
  'prep-strings-min-window-substring':
    'Given strings s and t, return the shortest substring of s that contains every character of t, counting repeats (the leftmost one if several are equally short), or "" if no substring does.',
  'prep-strings-min-insertions-to-form-palin':
    'Given a string s, return the minimum number of characters that must be inserted (at any positions) to make s a palindrome.',
  'prep-strings-number-of-matching-subsequences':
    'Given a string s and an array of non-empty words, return how many of the words are subsequences of s, counting duplicate words separately.',
  'prep-strings-shortest-way-to-form-string':
    'Given strings source and target, return the minimum number of subsequences of source whose concatenation equals target, or -1 if target cannot be formed.',
  'prep-strings-strings-differ-by-one-character':
    'Given a list dict of distinct strings that all have the same length, return true if some two of them differ in exactly one position (the same index in both), otherwise false.',
  'prep-strings-swap-even-odd':
    'Given a string s, swap the characters at indices 0 and 1, 2 and 3, and so on (each even index with the index after it), leave a final unpaired character in place, and return the resulting string.',
  'prep-strings-text-justification':
    "Given an array of words and a width maxWidth, return the text as lines of exactly maxWidth characters: put as many words on each line as fit with at least one space between them, spread each line's spaces as evenly as possible with the extra spaces in the leftmost gaps, and left-justify the last line and any one-word line by padding spaces on the right.",
  'prep-strings-word-wrap':
    'Given an array of words and a width maxWidth, split the words, in order, into lines (words on a line joined by single spaces, each line at most maxWidth long) that minimize the sum of (maxWidth − line length)² over every line except the last, and return the lines; return null if any word is longer than maxWidth.',
  'prep-strings-word-break':
    'Given a string s and a list of dictionary words wordDict, return true if s can be split into a sequence of one or more dictionary words (a word may be used more than once), otherwise false.',
  'prep-linked-lists-last-men-standing':
    "Given n people standing in a circle, numbered 1 to n, and an integer k, start counting at person 1, remove the person counted k, and continue counting from the next person, repeating until one person remains; return that person's number.",
};

function sqlStr(s: string | null | undefined): string {
  if (s == null) return 'null';
  return `'${String(s).replace(/'/g, "''")}'`;
}

function emitPatterns(): string[] {
  const lines = ['-- pattern_cards from patterns.ts'];
  ALL_PATTERN_CARDS.forEach((p, i) => {
    lines.push(
      `insert into public.pattern_cards (id, title, idea, when_to_use, complexity, real_world, interview_tip, pitfall, tradeoff, sort_order) values (${sqlStr(p.id)}, ${sqlStr(p.title)}, ${sqlStr(p.idea)}, ${sqlStr(p.whenToUse ?? '')}, ${sqlStr(p.complexity ?? '')}, ${sqlStr(p.realWorld ?? '')}, ${sqlStr(p.interviewTip ?? '')}, ${sqlStr(p.pitfall ?? null)}, ${sqlStr(p.tradeoff ?? null)}, ${i}) on conflict (id) do update set title = excluded.title, idea = excluded.idea, when_to_use = excluded.when_to_use, complexity = excluded.complexity, real_world = excluded.real_world, interview_tip = excluded.interview_tip, pitfall = excluded.pitfall, tradeoff = excluded.tradeoff, sort_order = excluded.sort_order, updated_at = now() where public.pattern_cards.edited_by_admin_at is null;`,
    );
  });
  return lines;
}

function emitGists(): string[] {
  const lines = ['-- problems.gist from gists.ts (fills missing or exact old source values)'];
  for (const [id, gist] of Object.entries(PROBLEM_GISTS)) {
    const previous = SOURCE_GIST_CORRECTIONS[id];
    const missingOrPrevious = previous
      ? `(coalesce(nullif(btrim(gist), ''), '') = '' or gist = ${sqlStr(previous)})`
      : "coalesce(nullif(btrim(gist), ''), '') = ''";
    lines.push(
      `update public.problems set gist = ${sqlStr(gist)}, updated_at = now() where id = ${sqlStr(id)} and ${missingOrPrevious};`,
    );
  }
  return lines;
}

function emitGlyphs(): string[] {
  const lines = ['-- problems.svg from glyphs.ts (only fills empty/null)'];
  for (const [id, svg] of Object.entries(PROBLEM_GLYPHS)) {
    lines.push(
      `update public.problems set svg = ${sqlStr(svg)}, updated_at = now() where id = ${sqlStr(id)} and coalesce(nullif(btrim(svg), ''), '') = '';`,
    );
  }
  return lines;
}

const lines = [
  '-- Enrichment seed generated from linear-learn content TS.',
  '-- Regenerate: npm run export-enrichment-sql — (from linear-learn)',
  '-- Applies gists/glyphs/patterns into Postgres. A pattern card an admin has created or',
  '-- edited (edited_by_admin_at set) is left alone; glyphs fill only empty values,',
  '-- while gists also replace exact old source wording when a correction is authored.',
  'begin;',
  ...emitPatterns(),
  ...emitGists(),
  ...emitGlyphs(),
  'commit;',
  '',
];
const sql = lines.join('\n');
const { check } = parseArgs(process.argv.slice(2), ['--check']);
const counts = `${ALL_PATTERN_CARDS.length} patterns, ${Object.keys(PROBLEM_GISTS).length} gists, ${Object.keys(PROBLEM_GLYPHS).length} glyphs`;

emit([[embedPath, sql, 'backend/db/seeds/enrichment_seed.sql']], {
  check,
  runCommand: 'export-enrichment-sql',
  summary: check
    ? `✓ enrichment seed up to date (${counts}).`
    : `✓ wrote backend/db/seeds/enrichment_seed.sql — ${counts}.`,
});
