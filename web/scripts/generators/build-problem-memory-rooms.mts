/**
 * Generates the memory-room index.
 *
 * A PROBLEM's rooms are its own paintings and nothing else: this bakes the
 * `category/slug` its art was published under, and a problem with no art of its
 * own is deliberately absent — it shows no memory room at all rather than a
 * shared hall that belongs to no problem in particular. An extended or alternate
 * painting is still the problem's own art when its canonical plate is retired.
 *
 * A PATTERN LESSON has no painting of its own by nature; it teaches a technique,
 * so it is filed in that technique's hall plus the structures it runs on.
 *
 * Only ids are baked. Which paintings hang in a room — the canonical plate,
 * further paintings, re-shoots — is read from the catalog manifest at runtime,
 * so publishing art widens the learner's choice with no regeneration.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import {
  CATALOG_LOGICAL_PATHS,
  hasCatalogAsset,
  problemHeroLogicalPath,
} from '@linearbits/shared/assets';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { MEMORY_ROOM_SCENES, memoryRoomScene } from '@/lib/memory/memoryRoomScenes';

type RoomIndexEntry = {
  /** `category/slug` under `memory-scenes/problems/` — a problem's own painting. */
  hero?: string;
  /** Registry scene ids for a pattern lesson, most specific first. */
  scenes?: string[];
};

/**
 * Pattern lessons get rooms too: the hall the pattern is taught in, the
 * structures it runs on, and the house entrance as a last resort so every
 * lesson has something to choose between.
 */
const PATTERN_LESSON_SCENES: Readonly<Record<string, readonly string[]>> = {
  'pattern-two-pointers': ['two-pointers', 'array'],
  'pattern-sliding-window': ['sliding-window', 'array'],
  'pattern-prefix-sum': ['prefix-sum', 'array'],
  'pattern-hash-map': ['hash-map', 'hash-table', 'set'],
  'pattern-sorting': ['sort-then-solve', 'array'],
  'pattern-binary-search': ['binary-search', 'array'],
  'pattern-monotonic-stack': ['monotonic-stack', 'stack'],
  'pattern-intervals': ['merge-intervals', 'intervals'],
  'pattern-heap-top-k': ['top-k', 'heap'],
  'pattern-cycle-detection': ['fast-slow-pointers', 'linked-list'],
  'pattern-linked-list-reversal': ['reverse-linked-list', 'linked-list'],
  'pattern-trie': ['trie', 'tries'],
  'pattern-bit-manipulation': ['bit-manipulation', 'math'],
  'pattern-bfs': ['breadth-first-search', 'queue', 'graph'],
  'pattern-dfs': ['depth-first-search', 'stack', 'graph'],
  'pattern-2-coloring': ['graph-coloring', 'graph'],
  'pattern-topological-sort': ['topological-sort', 'graph'],
  'pattern-union-find': ['union-find', 'graph'],
  'pattern-mst': ['minimum-spanning-tree', 'graph'],
  'pattern-dijkstra': ['dijkstra', 'graph'],
  'pattern-greedy': ['greedy-choice', 'greedy'],
  'pattern-backtracking': ['backtracking', 'matrix'],
  'pattern-dp': ['dynamic-programming', 'matrix'],
  'pattern-divide-and-conquer': ['divide-and-conquer', 'array'],
};

/** The entrance hall every technique room opens off — the lesson's last option. */
const PATTERN_LESSON_HOUSE_SCENE = 'algorithms';

/**
 * Problems whose painting was filed under a descriptive name rather than the
 * item id. Hand-verified against the art's subject; the unclaimed-painting guard
 * below fails the build if any published plate loses its entry here.
 */
const HERO_ALIASES: Readonly<Record<string, string>> = {
  // Canonical titles (2026-11-04) no longer slug to these paintings' names.
  'prep-hash-maps-find-kth-largest': 'hash-maps/find-kth-largest',
  'prep-hash-maps-find-top-k-frequent-elements': 'hash-maps/find-top-k-frequent-elements',
  'prep-linked-lists-detect-loop': 'linked-lists/detect-loop',
  'prep-linked-lists-last-men-standing': 'linked-lists/last-men-standing',
  'prep-stacks-queues-find-max-in-sliding-window': 'stacks-queues/find-max-in-sliding-window',
  'imp-28-combination-of-subset-strings': 'backtracking/subset-combinations',
  'imp-32-generate-binary-strings': 'backtracking/binary-strings',
  'imp-36-letter-combinations-of-a-phone-number': 'backtracking/phone-combinations',
  'imp-37-maximum-length-of-a-concatenated-string-with-uni':
    'backtracking/maximum-unique-concatenation',
  'imp-40-restore-ip-addresses': 'backtracking/restore-addresses',
  'imp-42-cartesian-product-of-multiple-arrays': 'backtracking/cartesian-product',
  // "Permutations (string)" — `backtracking/permutations` belongs to imp-41.
  'imp-43-permutations': 'backtracking/string-permutations',
  'imp-57-check-if-an-original-string-exists-given-two-enc':
    'dynamic-programming/original-string-exists',
  'imp-63-0-1-knapsack': 'dynamic-programming/zero-one-knapsack',
  'imp-73-maximum-number-of-points-with-cost': 'dynamic-programming/maximum-points-with-cost',
  'imp-75-minimum-deletions-to-make-string-balanced':
    'dynamic-programming/minimum-deletions-balanced',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-':
    'dynamic-programming/partition-array-minimize-sum-difference',
  'frequency-counts-core': 'hash-maps/build-frequency-table',
  // Painted under the catalog titles these problems carried before the 2026-09 review.
  'prep-hash-maps-find-top-k-tweet-words-in-last': 'hash-maps/find-top-k-tweet-words-in-last',
  'prep-stacks-queues-find-moving-average-in-sliding':
    'stacks-queues/find-moving-average-in-sliding',
  'prep-linked-lists-reverse-linked-list': 'linked-lists/reverse-linked-list-drill',
  'prep-strings-count-words-obtained-after-adding-a-letter':
    'strings/count-words-after-adding-letter',
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation':
    'strings/reduce-binary-to-one',
  'prep-math-add-two-big-string-numbers': 'math/add-big-strings',
  'prep-math-base-26-encoding': 'math/base-encoding',
  'prep-math-basic-calculator-ii': 'math/basic-calculator',
  'prep-math-convert-decimal-to-base-n': 'math/convert-base',
  'prep-math-convert-integer-to-roman-numeral': 'math/integer-to-roman',
  'prep-math-convert-string-to-integer': 'math/string-to-integer',
  'prep-math-count-set-bits-in-number': 'math/count-set-bits',
  'prep-math-find-missing-number': 'math/missing-number',
  'prep-math-find-single-number': 'math/single-number',
  'prep-math-integer-to-english-words': 'math/integer-to-english',
  'prep-math-is-odd-number': 'math/odd-number',
  'prep-math-is-palindromic-number': 'math/palindromic-number',
  'prep-math-is-strobogrammatic-number': 'math/strobogrammatic-number',
  'prep-math-k-closest-points-to-origin': 'math/k-closest-points',
  'prep-math-maximum-number-of-visible-points': 'math/visible-points',
  'prep-math-maximum-split-of-positive-even-integers': 'math/even-split',
  'prep-math-minimum-cost-to-set-cooking-time': 'math/cooking-time',
  'prep-math-minimum-moves-to-equal-array-elements': 'math/minimum-moves',
  'prep-math-next-greater-element-iii': 'math/next-greater-element',
  'prep-math-power-x-of-y': 'math/power-x-y',
  'prep-math-random-number-not-in-array': 'math/random-exclusion',
  'prep-math-sum-of-digits': 'math/sum-digits',
  'prep-streams-io-add-spaces-around-parentheses-in': 'streams-io/parenthesis-spacing',
  'prep-streams-io-binary-tree-in-order-iterator': 'streams-io/binary-tree-inorder-iterator',
  'prep-streams-io-check-palindrome-in-stream': 'streams-io/stream-palindrome',
  'prep-streams-io-clean-directories-recursively': 'streams-io/clean-directories',
  'prep-streams-io-find-files-size-larger-than-5m': 'streams-io/large-files',
  'prep-streams-io-find-kth-largest-in-stream': 'streams-io/kth-largest-stream',
  'prep-streams-io-find-median-in-stream': 'streams-io/median-stream',
  'prep-streams-io-merge-k-sorted-streams-in-one': 'streams-io/merge-k-streams',
  'prep-streams-io-reverse-content-of-file-in-place': 'streams-io/reverse-file-in-place',
};

/** Every problem with published art, as `category/slug`. */
const PROBLEM_PAINTINGS: readonly string[] = [
  ...new Set(
    CATALOG_LOGICAL_PATHS.filter(
      (path) => path.startsWith('memory-scenes/problems/') && path.endsWith('.webp'),
    )
      .map((path) => {
        const [category, plate] = path.slice('memory-scenes/problems/'.length).split('/');
        if (!category || !plate) return null;
        const slug = plate.replace(/\.webp$/, '');
        return slug ? `${category}/${slug}` : null;
      })
      .filter((painting): painting is string => painting !== null),
  ),
].sort();
const PROBLEM_PAINTING_SET = new Set(PROBLEM_PAINTINGS);

/**
 * Pattern lessons keep their plates in their own category so a problem can
 * never adopt one: the slug stays `pattern-*`, and problem hero resolution
 * skips the folder outright.
 */
const LESSON_PAINTING_CATEGORY = 'patterns';

/** Every folder problem paintings are filed under, deterministic order. */
const PAINTING_CATEGORIES: readonly string[] = [
  ...new Set(PROBLEM_PAINTINGS.map((painting) => painting.split('/')[0]!)),
]
  .filter((category) => category !== LESSON_PAINTING_CATEGORY)
  .sort();

/** A pattern lesson's own painting, when one has been published for it. */
function lessonHero(lessonId: string): string | undefined {
  const hero = `${LESSON_PAINTING_CATEGORY}/${lessonId}`;
  return hasCatalogAsset(problemHeroLogicalPath(LESSON_PAINTING_CATEGORY, lessonId))
    ? hero
    : undefined;
}

/** `Pow(x, n)` → `pow-x-n`, matching how the paintings were named. */
function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function heroCandidates(itemId: string, pluginId: string | undefined, title: string): string[] {
  const ids = new Set<string>();
  for (const raw of [itemId, pluginId]) {
    if (!raw) continue;
    ids.add(raw);
    ids.add(raw.replace(/^imp-\d+-/, ''));
    ids.add(raw.replace(/^prep-[a-z-]+?-/, ''));
    ids.add(raw.replace(/^q-/, ''));
    ids.add(raw.replace(/-core$/, ''));
  }
  ids.add(slugify(title));
  return [...ids].filter(Boolean);
}

function resolveHero(
  courseId: string,
  itemId: string,
  pluginId: string | undefined,
  title: string,
): string | undefined {
  const alias = HERO_ALIASES[itemId] ?? (pluginId ? HERO_ALIASES[pluginId] : undefined);
  if (alias) {
    const [category, slug] = alias.split('/');
    if (!category || !slug || !PROBLEM_PAINTING_SET.has(alias)) {
      throw new Error(`Hero alias for ${itemId} points at missing art: ${alias}`);
    }
    return alias;
  }
  const category = courseId.replace(/^prep-/, '');
  const slugs = heroCandidates(itemId, pluginId, title);
  for (const slug of slugs) {
    if (PROBLEM_PAINTING_SET.has(`${category}/${slug}`)) return `${category}/${slug}`;
  }
  // The art was filed by technique, the catalog files the problem by course:
  // `longest-substring` is taught under Arrays but painted under sliding-window.
  for (const slug of slugs) {
    for (const other of PAINTING_CATEGORIES) {
      if (other === category) continue;
      if (PROBLEM_PAINTING_SET.has(`${other}/${slug}`)) return `${other}/${slug}`;
    }
  }
  return undefined;
}

const index: Record<string, RoomIndexEntry> = {};
const heroOwner = new Map<string, string>();
let problemHeroCount = 0;
let patternHeroCount = 0;

for (const course of authoringCatalog.courses) {
  for (const topic of course.topics) {
    for (const item of topic.items) {
      const lessonScenes = PATTERN_LESSON_SCENES[item.id];

      // A pattern lesson shows its OWN painting once one exists; until then it
      // is filed in the hall it teaches.
      if (item.kind !== 'problem') {
        if (!lessonScenes) continue;
        const hero = lessonHero(item.id);
        if (hero) {
          const owner = heroOwner.get(hero);
          if (owner && owner !== item.id) {
            throw new Error(`Two items claim ${hero}: ${owner} and ${item.id}.`);
          }
          heroOwner.set(hero, item.id);
          index[item.id] = { hero };
          patternHeroCount += 1;
          continue;
        }
        const scenes: string[] = [];
        for (const sceneId of [...lessonScenes, PATTERN_LESSON_HOUSE_SCENE]) {
          if (!memoryRoomScene(sceneId)) {
            throw new Error(`Unknown memory room scene "${sceneId}".`);
          }
          if (!scenes.includes(sceneId)) scenes.push(sceneId);
        }
        index[item.id] = { scenes };
        continue;
      }

      // A problem is its own paintings or nothing: no art, no entry, no dialog.
      // Only problems own a plate under `memory-scenes/problems/`, so a lesson
      // can never adopt the painting of the problem with the same name.
      const hero = resolveHero(course.id, item.id, item.pluginId, item.title ?? item.id);
      if (!hero) continue;
      const owner = heroOwner.get(hero);
      if (owner && owner !== item.id) {
        throw new Error(`Two problems claim ${hero}: ${owner} and ${item.id}.`);
      }
      heroOwner.set(hero, item.id);

      const entry: RoomIndexEntry = { hero };
      index[item.id] = entry;
      if (item.pluginId && item.pluginId !== item.id) index[item.pluginId] = entry;
      problemHeroCount += 1;
    }
  }
}

const problemIds = new Set(
  authoringCatalog.courses.flatMap((course) =>
    course.topics.flatMap((topic) =>
      topic.items.filter((item) => item.kind === 'problem').map((item) => item.id),
    ),
  ),
);
const lessonIds = Object.keys(PATTERN_LESSON_SCENES);
const roomless = lessonIds.filter((id) => !index[id]?.scenes?.length && !index[id]?.hero);
if (roomless.length) {
  throw new Error(`No memory room resolves for pattern lesson(s): ${roomless.join(', ')}`);
}

// A painting nobody claims is a problem showing no room while its own art sits
// in the catalog — the failure this generator exists to prevent.
const unclaimed = PROBLEM_PAINTINGS.filter((painting) => !heroOwner.has(painting));
if (unclaimed.length) {
  throw new Error(
    `Published paintings that no problem claims — add a HERO_ALIASES entry for each:\n  ${unclaimed.join('\n  ')}`,
  );
}
// Not an error: these problems simply have no art yet, and a problem with no
// painting of its own shows no memory room rather than a borrowed one.
const artless = [...problemIds].filter((id) => !index[id]?.hero);
if (artless.length) {
  console.log(
    `ℹ ${artless.length} problems have no painting of their own, so they show no memory room.\n` +
      `  Publish memory-scenes/problems/<category>/<slug>.webp to give them one:\n  ${artless.join('\n  ')}`,
  );
}

const banner =
  '// AUTO-GENERATED by scripts/build-problem-memory-rooms.mts — do not edit by hand.\n' +
  '// Run `npm run build-problem-memory-rooms` after changing the catalog, plugin\n' +
  '// tags, or the memory-room scene registry.\n\n';
const output =
  banner +
  `export type GeneratedProblemMemoryRooms = {\n` +
  `  /** A problem's own painting: \`category/slug\` under \`memory-scenes/problems/\`. */\n` +
  `  hero?: string;\n` +
  `  /** A pattern lesson's halls, most specific first. */\n` +
  `  scenes?: readonly string[];\n` +
  `};\n\n` +
  `export const GENERATED_PROBLEM_MEMORY_ROOMS: Readonly<\n` +
  `  Record<string, GeneratedProblemMemoryRooms>\n` +
  `> = ${JSON.stringify(index, null, 2)};\n\n` +
  `export const GENERATED_PROBLEM_MEMORY_ROOM_STATS = ${JSON.stringify(
    {
      problems: problemIds.size,
      patternLessons: lessonIds.length,
      withOwnPainting: problemHeroCount,
      withoutArt: problemIds.size - problemHeroCount,
      patternLessonsWithOwnPainting: patternHeroCount,
      sceneRegistrySize: MEMORY_ROOM_SCENES.length,
    },
    null,
    2,
  )} as const;\n`;

const outDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'src',
  'content',
  '_generated',
);
const target = join(outDir, 'problemMemoryRoomIndex.ts');
const { check } = parseArgs(process.argv.slice(2), ['--check']);
const report = check
  ? `✓ problem memory rooms up to date (${problemIds.size} problems).`
  : `✓ wrote problemMemoryRoomIndex.ts (${problemIds.size} problems, ${problemHeroCount} with their own painting).`;

emit([[target, output]], {
  check,
  runCommand: 'build-problem-memory-rooms',
  summary: (written) => (check || written ? report : null),
});
