import type { Item } from './types';
import { hasOwn } from '@/lib/runtime/hasOwn';
import type { SampleInput } from '../core/types';
import { problemContentIdForItem } from './catalog';
import { curatedGistFor, gistFor } from './gists';
import { GENERATED_PROBLEM_BRIEFS } from './_generated/problemBriefs';
import { UNSORTED_TWO_SUM_MEMORY } from './unsortedTwoSumMemory';
import {
  extractBriefEquation,
  formatBriefEquation,
  isTechnicalBriefText,
  stripInlineMarkdownMarkers,
} from './problemBriefStructure';
import { normalizeConstraints, resolveBriefConstraints } from '@/lib/problem/briefConstraints';
import { constraintsPoint } from './problemBriefPoints';
import {
  casesFromInputs,
  type ProblemBrief,
  type ProblemBriefCase,
  type ProblemBriefPoint,
  type ProblemBriefPointKind,
} from './runtimeProblemBriefs';

// One declaration of the brief shape: the runtime loader owns it, this module
// re-exports it for the callers that import briefs from here.
export type { ProblemBrief, ProblemBriefCase, ProblemBriefPoint, ProblemBriefPointKind };

/**
 * A small, deliberately authored second walkthrough for catalog entries whose
 * source plugin only exposes one sample input. These remain learner-facing
 * examples rather than invented runner assertions.
 */
const SECOND_EXAMPLE_CASES: Readonly<Record<string, ProblemBriefCase>> = {
  'imp-0-08-topological-sort-with-dfs': {
    label: 'Acyclic prerequisite graph',
    input: '0 → 1, 0 → 2, 1 → 3',
    output: '[0, 2, 1, 3]',
    note: 'Every prerequisite appears before the course that depends on it.',
  },
  'imp-2-alien-dictionary': {
    label: 'Two-word ordering',
    input: '["z", "x"]',
    output: '"zx"',
    note: 'The first differing letter establishes z before x.',
  },
  'imp-4-floyd-city-of-blinding-lights': {
    label: 'Indirect path beats the direct edge',
    input: 'A → B = 3, B → C = 2, A → C = 9',
    output: 'distance(A, C) = 5',
    note: 'Relax through B before accepting the heavier direct edge.',
  },
  'imp-6-find-shortest-path-with-dijkstra-s': {
    label: 'Cheapest frontier first',
    input: 'A–B = 2, A–C = 8, B–C = 1',
    output: 'distance(A, C) = 3',
    note: 'Settling B lowers C from 8 to 3 and pushes (3, C); the old (8, C) entry is later skipped as stale.',
  },
  'imp-10-word-ladder': {
    label: 'End word is unavailable',
    input: 'begin="hit", end="cog", words=["hot", "dot", "dog", "lot", "log"]',
    output: '0',
    note: 'Without cog in the dictionary, BFS cannot complete a ladder.',
  },
  'imp-15-find-all-possible-recipes-from-given-supplies': {
    label: 'Recipe chain unlocks',
    input: 'bread ← flour, sandwich ← bread + ham; supplies = flour, ham',
    output: '[bread, sandwich]',
    note: 'Making bread decrements sandwich’s remaining dependency count to zero.',
  },
  'imp-45-word-search-ii': {
    label: 'Shared trie prefix',
    input: 'board=[[o,a],[e,t]], words=["oat", "eat", "oa"]',
    output: '["oa", "oat"]',
    note: 'One board walk can advance several words that share the oa prefix.',
  },
  'imp-72-maximum-and-sum-of-array': {
    label: 'Best slot assignment',
    input: 'nums=[1, 2, 3], slots=2',
    output: '5',
    note: 'Bitmask state records how many of each slot’s two positions are filled.',
  },
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': {
    label: 'Perfectly balanced split',
    input: 'nums=[2, -1, 0, 4, -2, -9]',
    output: '0',
    note: 'Choose equally sized halves whose sums are as close as possible.',
  },
  'prep-design-design-in-memory-file-system': {
    label: 'Nested file workflow',
    input: 'mkdir("/docs"); addContentToFile("/docs/readme", "hi"); ls("/docs")',
    output: '["readme"]',
    note: 'Check that path creation and directory listing preserve the tree.',
  },
  'prep-design-design-parking-system': {
    label: 'Capacity reaches zero',
    input: 'capacity=[1 big, 1 medium, 0 small]; add big, add small',
    output: 'true, false',
    note: 'Each car type consumes only its own counter.',
  },
  'prep-design-design-tic-tac-toe': {
    label: 'Column-winning move',
    input: 'P1:(0,0), P2:(0,1), P1:(1,0), P2:(1,1), P1:(2,0)',
    output: 'player 1 wins',
    note: 'Update row, column, and diagonal counters instead of rescanning the board.',
  },
  'prep-design-detect-squares': {
    label: 'Complete one square',
    input: 'add (3,10), (11,2), (3,2); count (11,10)',
    output: '1',
    note: 'The query supplies the fourth corner of an axis-aligned square.',
  },
  'prep-design-dictionary-and-spell': {
    label: 'Prefix lookup',
    input: 'words=["cat", "car"]; suggest("ca", 2)',
    output: '["car", "cat"]',
    note: 'Suggestions come back in lexicographic order, so car precedes cat even though cat was added first.',
  },
  'prep-design-dot-product-of-two-sparse-vectors': {
    label: 'One overlapping index',
    input: 'v1={0:1, 3:2}, v2={1:3, 3:4}',
    output: '8',
    note: 'Only index 3 contributes to the dot product.',
  },
  'prep-design-exclusive-time-of-functions': {
    label: 'One-tick nested call',
    input: 'n=2; logs=["0:start:0", "1:start:1", "1:end:1", "0:end:2"]',
    output: '[2, 1]',
    note: 'Pause the caller while the child owns the stack top.',
  },
  'prep-design-find-servers-that-handled-most-number-of-requests': {
    label: 'Early release lets server 0 serve twice',
    input: 'k=3; arrival=[1, 2, 3, 4]; load=[1, 2, 1, 2]',
    output: '[0]',
    note: 'Server 0 takes requests 0 and 3, while each other server takes one.',
  },
  'prep-design-guess-the-word': {
    label: 'Filter by match count',
    input: 'words=["acckzz", "ccbazz", "eiowzz", "abcczz"]; secret="abcczz"',
    output: '"abcczz" found in 2 guesses',
    note: 'A four-position match with acckzz leaves abcczz as the only candidate.',
  },
  'prep-design-insert-delete-getrandom-o1': {
    label: 'Swap-delete keeps the array dense',
    input: 'insert 1, insert 2, remove 1, getRandom',
    output: '2',
    note: 'Move the last value into the removed slot and repair its map index.',
  },
  'prep-design-load-balancer': {
    label: 'Round-robin request routing',
    input: 'add A, add B; route three requests',
    output: 'A, B, A',
    note: 'The cursor wraps back to the first server after the last one.',
  },
  'prep-design-log-analyzer': {
    label: 'Aggregate one error family',
    input: 'events=[INFO login, ERROR db, ERROR db]',
    output: 'TOTAL=3, INFO=1, ERROR=2',
    note: 'Normalize the log level before incrementing its aggregate.',
  },
  'prep-design-logger-rate-limiter': {
    label: 'Same message within ten seconds',
    input: '"foo" at t=1, t=5, t=11',
    output: 'true, false, true',
    note: 'Store the last printed timestamp per message.',
  },
  'prep-design-lru-cache': {
    label: 'Replacing a key refreshes recency',
    input: 'capacity=2; put(1,1), put(2,2), put(1,9), put(3,3), get(2), get(1)',
    output: 'get(2) = -1, get(1) = 9',
    note: 'Updating key 1 moves it forward, so key 2 is the eviction victim.',
  },
  'prep-design-meeting-rooms-iii': {
    label: 'Delay into the earliest free room',
    input: 'rooms=2; meetings=[(0,10), (1,5), (2,7)]',
    output: 'room 1 handles 2 meetings',
    note: 'When all rooms are busy, reuse the room that frees first.',
  },
  'prep-design-my-calendar-i': {
    label: 'Touching bookings are allowed',
    input: 'book(5,10), book(10,15), book(9,12)',
    output: 'true, true, false',
    note: 'Intervals may touch at an endpoint but may not overlap.',
  },
  'prep-design-phone-directory': {
    label: 'Look up and suggest contacts',
    input: 'addContact("123", "Alice"), addContact("124", "Bob"), lookup("123"), suggest("12")',
    output: 'lookup = "Alice"; suggestions contain Alice and Bob',
    note: 'Each digit-trie node tracks the contacts sharing that number prefix.',
  },
  'prep-design-random-pick-index': {
    label: 'Choose among repeated targets',
    input: 'nums=[5,7,5,5]; pick(5)',
    output: 'one of [0,2,3]',
    note: 'Reservoir sampling gives each matching index equal probability.',
  },
  'prep-design-random-pick-with-weight': {
    label: 'Heavier range wins more often',
    input: 'weights=[2,5,3]; sample repeatedly',
    output: 'index 1 about 50% of picks',
    note: 'Prefix sums turn weights into intervals for a random target.',
  },
  'prep-design-range-module': {
    label: 'Remove a middle slice',
    input: 'addRange(10,20), removeRange(14,16), queryRange(13,15)',
    output: 'false',
    note: 'Removing a middle segment splits one tracked interval into two.',
  },
  'prep-design-rle-iterator': {
    label: 'Consume across runs',
    input: 'encoding=[3,8,0,9,2,5]; next(2), next(1), next(1)',
    output: '8, 8, 5',
    note: 'Advance the run pointer only after its remaining count reaches zero.',
  },
  'prep-design-sequentially-ordinal-rank-tracker': {
    label: 'Read the next ranked item',
    input: 'add(aurora,5), add(bravo,5), add(alpine,4); get()',
    output: 'aurora',
    note: 'Higher scores rank first, then names break ties lexicographically.',
  },
  'prep-design-snapshot-array': {
    label: 'Read an earlier version',
    input: 'length=2; set(1,7), snap(), set(1,4), snap(), get(1,0)',
    output: '7',
    note: 'Read the value history at snapshot 0 rather than the latest write.',
  },
  'prep-design-stock-price-fluctuation': {
    label: 'Correct an old timestamp',
    input: 'update(1,10), update(2,5), update(1,3)',
    output: 'current=5, max=5, min=3',
    note: 'A correction overwrites the map; the old price’s heap entry is skipped once the map no longer matches it.',
  },
  'prep-design-tiny-url': {
    label: 'Round-trip a long URL',
    input: 'encode https://example.com/docs; decode the returned short link',
    output: 'https://example.com/docs',
    note: 'The generated short link is the key that maps back to the original URL.',
  },
  'prep-design-version-control-snapshot': {
    label: 'Read an earlier version',
    input: 'set("theme",1), set("theme",2), get("theme", 1)',
    output: '1',
    note: 'Each write copies the latest map, so version 1 retains its earlier value.',
  },
};

const PITFALL_BY_TAG: Record<string, string> = {
  'binary-search':
    'Pitfall watch: update l and r correctly and ensure the range shrinks each turn.',
  'two-pointers':
    'Pitfall watch: move pointers only in the intended direction and stop when they cross or meet.',
  'sliding-window':
    'Pitfall watch: shrink the window as soon as a violation occurs and keep the running state aligned.',
  dp: 'Pitfall watch: read only already-computed states in each DP transition.',
  greedy: 'Pitfall watch: never assume a locally appealing move is always globally safe.',
  backtracking:
    'Pitfall watch: restore each state change on backtrack so later branches are clean.',
  graph: 'Pitfall watch: mark nodes before exploring neighbors, or the same node gets revisited.',
  tree: 'Pitfall watch: handle null children and depth edge cases consistently.',
  stack: 'Pitfall watch: keep pop/push order synchronized to avoid stale stack frames.',
  queue: 'Pitfall watch: avoid pushing the same node repeatedly, which can multiply work.',
  array:
    'Pitfall watch: keep index bounds and in-place updates aligned so reads never use overwritten data.',
  string:
    'Pitfall watch: distinguish byte positions from characters and normalize only when the contract allows it.',
  'hash-map':
    'Pitfall watch: update counts and stored indices in the correct order, especially when the current value can match itself.',
  'linked-list':
    'Pitfall watch: save the next pointer before rewiring and handle head or tail changes explicitly.',
  heap: 'Pitfall watch: preserve the heap ordering after every insertion, removal, and replacement.',
  trie: 'Pitfall watch: a matched prefix is not a complete word unless its terminal marker is set.',
  grid: 'Pitfall watch: validate row and column bounds independently and mark cells before revisiting neighbors.',
  matrix:
    'Pitfall watch: keep row and column dimensions separate, particularly for non-square inputs.',
  sorting:
    'Pitfall watch: define the comparison and duplicate behavior before rearranging values in place.',
  intervals:
    'Pitfall watch: choose closed or half-open endpoints once and use that overlap rule everywhere.',
  'prefix-sum':
    'Pitfall watch: seed the zero prefix and keep range endpoints consistent with the prefix definition.',
  math: 'Pitfall watch: handle sign, overflow, zero, and modulo behavior before applying the formula.',
  bitmask:
    'Pitfall watch: parenthesize shifts and masks explicitly so operator precedence cannot change the state.',
  'union-find':
    'Pitfall watch: compare roots rather than raw nodes and update rank or size only on a real union.',
  bfs: 'Pitfall watch: mark a state when it enters the queue so duplicate frontier work cannot accumulate.',
  dfs: 'Pitfall watch: establish the base case and visited rule before descending recursively.',
  recursion:
    'Pitfall watch: prove every recursive call makes progress toward a base case and account for stack depth.',
  design:
    'Pitfall watch: keep every index and backing structure synchronized after updates, replacements, and removals.',
  simulation:
    'Pitfall watch: apply events in the specified order and update all dependent state before the next step.',
  database:
    'Pitfall watch: confirm grouping grain, tie behavior, and null handling before filtering the final rows.',
};

const DEFAULT_PITFALL =
  'Pitfall watch: state the maintained invariant and verify empty, singleton, duplicate, and boundary inputs.';

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function pickPitfall(
  tags: readonly string[],
  statements: readonly string[],
  recipe: string | undefined,
): string | undefined {
  const bucket = new Set(
    [...statements, ...(recipe ? [recipe] : [])].filter(Boolean).map((line) => normalizeText(line)),
  );

  for (const tag of tags.map((tag) => tag.toLowerCase())) {
    const candidate = hasOwn(PITFALL_BY_TAG, tag) ? PITFALL_BY_TAG[tag] : undefined;
    if (!candidate) continue;

    const normalized = normalizeText(candidate);
    const shortText = normalized.replace(/^pitfall watch:\s*/, '');
    if (bucket.has(normalized) || bucket.has(shortText)) continue;

    return candidate;
  }

  return DEFAULT_PITFALL;
}

/** Hand-tuned overrides for weak generated asks or insights. Cases fall through to generated data. */
export const PROBLEM_BRIEFS: Readonly<Record<string, Partial<ProblemBrief>>> = {
  'prep-arrays-two-sum': {
    statements: [
      UNSORTED_TWO_SUM_MEMORY.recognitionCue,
      `${UNSORTED_TWO_SUM_MEMORY.invariant} ${UNSORTED_TWO_SUM_MEMORY.mnemonic}`,
    ],
    pattern: 'Hash map complement lookup',
    equation: 'complement = target - value',
    recipe: UNSORTED_TWO_SUM_MEMORY.steps.join('; '),
    pitfall: UNSORTED_TWO_SUM_MEMORY.pitfall,
  },
  'linked-list-cycle': {
    statements: [
      'Given the head of a linked list, decide whether it contains a cycle.',
      'Use fast and slow pointers: if they ever meet, a cycle exists; if fast reaches null, the list is acyclic.',
    ],
  },
  'binary-search': {
    statements: [
      'Find the index of target in a sorted array, or return -1 if it is absent.',
      'Compare against the midpoint each step and discard the half that cannot contain the target.',
    ],
  },
  'prep-strings-is-palindrome': {
    cases: [
      {
        label: 'Example 1',
        input: '{\n  "s": "Ab_a!"\n}',
        output: 'palindrome',
        note: 'Skipping the underscore and "!" and lowercasing leaves "aba", which reads the same both ways.',
      },
      {
        label: 'Example 2',
        input: '{\n  "s": "race"\n}',
        output: 'not palindrome',
        note: 'The pointers disagree on the first comparison — "r" against "e" — so the scan stops early.',
      },
    ],
  },
  'climbing-stairs': {
    statements: [
      'Count how many distinct ways you can climb n stairs when each step is 1 or 2.',
      'Each landing depends only on the previous two — fill dp[i] = dp[i-1] + dp[i-2] left to right.',
    ],
    equation: 'dp[i] = dp[i - 1] + dp[i - 2]',
  },
  subsets: {
    statements: [
      'Return every possible subset of the distinct integers in nums, including the empty set, in any order.',
      'Record the current path at every call, then for each later index include it, recurse, and pop it back off.',
    ],
  },
};

function ensurePeriod(s: string): string {
  const t = s.trim();
  if (!t) return t;
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function gistForItem(item: Item): string | undefined {
  return curatedGistFor(item);
}

function overrideForItem(item: Item): Partial<ProblemBrief> | undefined {
  if (hasOwn(PROBLEM_BRIEFS, item.id)) return PROBLEM_BRIEFS[item.id];
  return item.pluginId && hasOwn(PROBLEM_BRIEFS, item.pluginId)
    ? PROBLEM_BRIEFS[item.pluginId]
    : undefined;
}

function generatedForItem(item: Item) {
  const id = problemContentIdForItem(item).trim().toLowerCase();
  return hasOwn(GENERATED_PROBLEM_BRIEFS, id) ? GENERATED_PROBLEM_BRIEFS[id] : undefined;
}

function normalizeStatements(statements: ReadonlyArray<string>, item: Item): [string, string] {
  const first = ensurePeriod(statements[0] ?? gistFor(item));
  const second = ensurePeriod(statements[1] ?? fallbackSecond(item, first));
  return [first, second];
}

/** Split a plugin meta summary into a second statement when it carries detail after ':' or '.'. */
function secondFromSummary(summary: string, first: string): string | undefined {
  const trimmed = summary.trim();
  if (!trimmed || trimmed.length < 12) return undefined;

  const colonIdx = trimmed.indexOf(': ');
  if (colonIdx > 0 && colonIdx < trimmed.length - 3) {
    const second = trimmed.slice(colonIdx + 2).trim();
    if (second.length >= 12 && !first.includes(second)) return ensurePeriod(second);
  }

  const dotMatch = trimmed.match(/^[^.!?]+[.!?]\s+(.+)$/s);
  if (dotMatch?.[1]) {
    const second = dotMatch[1].trim();
    if (second.length >= 12 && !first.includes(second)) return ensurePeriod(second);
  }

  if (trimmed.length >= 12 && trimmed !== first && !first.includes(trimmed)) {
    return ensurePeriod(trimmed);
  }

  return undefined;
}

function fallbackSecond(item: Item, first: string): string {
  if (item.summary && item.summary.length > 4) {
    const fromItem = secondFromSummary(item.summary, first);
    if (fromItem) return fromItem;
  }
  return 'Walk a sample in the Run stage to see how state evolves.';
}

/** Runtime fallback when generated data is missing (safety net). */
function runtimeStatementsFor(item: Item): [string, string] {
  const gist = gistForItem(item);
  if (gist) {
    return [ensurePeriod(gist), fallbackSecond(item, gist)];
  }

  const first = ensurePeriod(gistFor(item));
  const second = secondFromSummary(item.summary ?? '', first) ?? fallbackSecond(item, first);
  return [first, second];
}

/** Resolve two problem-specific sentences for the info panel. */
export function statementsFor(item: Item): [string, string] {
  const override = overrideForItem(item);
  if (override?.statements && override.statements.length >= 2) {
    return normalizeStatements(override.statements, item);
  }

  const generated = generatedForItem(item);
  if (generated?.statements) {
    return normalizeStatements(generated.statements, item);
  }

  return runtimeStatementsFor(item);
}

/** Resolve example cases: override → generated → live plugin inputs. */
export function casesFor(item: Item, inputs: readonly SampleInput[] = []): ProblemBriefCase[] {
  const override = overrideForItem(item);
  const generated = generatedForItem(item);
  const cases =
    override?.cases && override.cases.length > 0
      ? override.cases
      : generated?.cases && generated.cases.length > 0
        ? generated.cases
        : casesFromInputs(inputs, (_, index) => `Example ${index + 1}`);
  const contentId = problemContentIdForItem(item);
  const supplemental = hasOwn(SECOND_EXAMPLE_CASES, contentId)
    ? SECOND_EXAMPLE_CASES[contentId]
    : undefined;
  if (cases.length >= 2 || !supplemental) return cases;
  return [...cases, supplemental];
}

/** Resolve curated, generated, or fallback brief copy for the active problem. */
export function briefFor(item: Item, inputs: readonly SampleInput[] = []): ProblemBrief {
  const override = overrideForItem(item);
  const generated = generatedForItem(item);
  const statements = [...statementsFor(item)];
  const pattern = override?.pattern ?? generated?.pattern;
  const rawRecipe = override?.recipe ?? generated?.recipe;
  const recipe = rawRecipe ? stripInlineMarkdownMarkers(rawRecipe) : undefined;
  const rawEquation =
    override?.equation ??
    generated?.equation ??
    extractBriefEquation(recipe, statements[1], statements[0]);
  const equation = rawEquation ? formatBriefEquation(rawEquation) : undefined;
  const pitfall = override?.pitfall ?? pickPitfall(item.tags, statements, recipe);
  const constraintId = problemContentIdForItem(item);
  const constraints = resolveBriefConstraints(
    {
      id: constraintId,
      title: item.title,
      tags: item.tags,
      ...(item.summary ? { summary: item.summary } : {}),
      ...(pattern ? { pattern } : {}),
    },
    {
      ...(override?.constraints ? { override: override.constraints } : {}),
      // Prefer plugin/content id curated rows, but fall back to the catalog item id.
      ...(constraintId !== item.id ? { curatedIds: [constraintId, item.id] } : {}),
    },
  );
  const points: ProblemBriefPoint[] = [
    { kind: 'description', label: 'Description', text: statements[0] ?? '' },
  ];

  if (constraints.length > 0) {
    points.push(constraintsPoint(constraints));
  }

  points.push({ kind: 'notes', label: 'Notes', text: statements[1] ?? '' });

  if (equation) {
    points.push({ kind: 'equation', label: 'Equation', text: equation, code: true });
  }

  if (
    recipe &&
    ![...statements, equation].some(
      (line) => line?.trim().toLowerCase() === recipe.trim().toLowerCase(),
    )
  ) {
    points.push({
      kind: 'recipe',
      label: 'Remember',
      text: recipe,
      ...(isTechnicalBriefText(recipe) ? { code: true } : {}),
    });
  }

  if (pitfall) {
    points.push({ kind: 'pitfall', label: 'Watch Out', text: pitfall });
  }

  return {
    statements,
    points,
    ...(pattern ? { pattern } : {}),
    ...(recipe ? { recipe } : {}),
    ...(equation ? { equation } : {}),
    ...(pitfall ? { pitfall } : {}),
    ...(constraints.length > 0 ? { constraints } : {}),
    cases: casesFor(item, inputs),
    runnerCases: [...(generated?.runnerCases ?? [])],
  };
}

/** Preserve the authored Dojo seed corpus outside production's paid-content-safe alias. */
export function dojoBriefForPluginId(pluginId: string, fallbackItem: Item) {
  const key = pluginId.trim().toLowerCase();
  return (
    (hasOwn(GENERATED_PROBLEM_BRIEFS, key) ? GENERATED_PROBLEM_BRIEFS[key] : undefined) ??
    briefFor(fallbackItem)
  );
}

export { normalizeConstraints };
