/**
 * Generates the per-problem "Similar problems" index.
 *
 * Beyond the course-owned editorial checks below, kinship is
 * derived from signal the catalog actually carries: the manifest `pattern`
 * string, the pattern cards a problem's tags resolve to, the tags themselves,
 * the vocabulary of its title/summary, the Memory Hub family it belongs to,
 * its position in the curriculum, the code-echo clusters its solution joins,
 * and the data structures its reference implementation reaches for.
 * Canonical `similar` lists remain curated authoring data; this file deliberately
 * computes a separate evidence-ranked graph and never reads those manual lists.
 *
 * Every overlap signal is IDF-weighted against this corpus, which is what keeps
 * "both are tagged `array`" from outranking "both are Kruskal on a disjoint set".
 *
 * The reason a kept neighbour is shown with is checked against its code: an
 * inferred "Shared code shape" or position-only match must line up in the Code
 * split's own engine (`compareCode`, Java ports) at its "Shared moves" band.
 *
 * Emits src/content/_generated/similarProblems.ts — ids only. Titles, difficulty
 * and links are resolved at runtime from the live catalog so the artifact stays
 * small and never goes stale against renamed problems.
 *
 * Run: `npm run build-similar-problems`  (check: `--check`).
 */
import algorithmsSimilarityReview from '@linearbits/course-algorithms/similarity-review';
import dataStructuresSimilarityReview from '@linearbits/course-data-structures/similarity-review';
import designSimilarityReview from '@linearbits/course-design/similarity-review';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { emit, parseArgs } from '../lib/generated.mjs';
import { curatedPlugins } from '@/plugins';
import { importedPlugins } from '@linear-anim/animations/src/imported';
import { prepPlugins } from '@linear-anim/animations/src/imported/prep';
import { PLUGIN_META } from '@/plugins/_generated/pluginMeta';
import { GENERATED_PROBLEM_MEMORY_INDEX } from '@/content/_generated/problemMemoryIndex';
import { ECHO_INDEX } from '@/content/_generated/codeEchoes';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { patternsForTags } from '@/content/patterns';
import { SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST } from '@/content/allowlists/similarProblemsCoverage';
import { compareCode, SHARED_MOVES_SCORE } from '@/lib/echoes/pairSimilarity';
import { TWO_POINTER_MEMORY_FAMILY } from '@/content/twoPointerMemoryFamily';

/**
 * Which signal contributed most to a match. Declared here rather than imported
 * from content/similarProblems so this generator can run on a fresh clone, before
 * its own output exists; content/similarProblems re-exports the emitted copy.
 */
const SIMILAR_RELATIONS = ['pattern', 'technique', 'family', 'echo', 'curriculum'] as const;
type SimilarRelation = (typeof SIMILAR_RELATIONS)[number];

const outDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'src',
  'content',
  '_generated',
);

/** How many neighbours to keep per problem. The panel shows the top 4. */
const MAX_NEIGHBOURS = 5;
/** Below this a "neighbour" is just two problems that share the word `array`. */
const MIN_SCORE = 5;
/** …and a neighbour this much weaker than the best one is noise beside it. */
const MIN_RELATIVE_SCORE = 0.5;
/** Echo groups this large are ambient boilerplate ("guard the empty input"). */
const MAX_ECHO_GROUP = 14;
/** A `pattern` string this common is a category label, not a shared technique. */
const MAX_PATTERN_SHARERS = 20;

const pairKey = (left: string, right: string): string =>
  [left, right].sort((a, b) => a.localeCompare(b)).join('::');
const directedKey = (source: string, target: string): string => `${source}->${target}`;

type CourseSimilarityReview = {
  disjoint: [left: string, right: string, reason: string][];
  overrides: [left: string, right: string, relation: SimilarRelation][];
  techniques: [left: string, right: string][];
  required: [source: string, target: string, relation: SimilarRelation][];
  disjointPrefixes?: [id: string, prefix: string, exceptions: string[]][];
};

const reviews = [
  algorithmsSimilarityReview,
  dataStructuresSimilarityReview,
  designSimilarityReview,
] as unknown as CourseSimilarityReview[];
const REVIEWED_DISJOINT_PAIRS = new Set(
  reviews.flatMap(({ disjoint }) => disjoint.map(([left, right]) => pairKey(left, right))),
);
const disjointPrefixes = reviews.flatMap(({ disjointPrefixes }) => disjointPrefixes ?? []);

const CATEGORY_ONLY_TAGS = new Set([
  'array',
  'arrays',
  'backtracking',
  'binary-search',
  'database',
  'design',
  'dynamic-programming',
  'graph',
  'graphs',
  'greedy',
  'hash-map',
  'hash-maps',
  'heap',
  'heaps',
  'interval',
  'intervals',
  'linked-list',
  'linked-lists',
  'math',
  'matrix',
  'matrices',
  'prefix-sum',
  'sliding-window',
  'sorting',
  'stack',
  'stacks-queues',
  'streams-io',
  'string',
  'strings',
  'tree',
  'trees',
  'trie',
  'tries',
]);

const REVIEWED_RELATION_OVERRIDES = new Map(
  reviews.flatMap(({ overrides }) =>
    overrides.map(([left, right, relation]) => [pairKey(left, right), relation] as const),
  ),
);

const REVIEWED_TECHNIQUE_RELATIONS = new Set(
  reviews.flatMap(({ techniques }) => techniques.map(([left, right]) => pairKey(left, right))),
);

const REVIEWED_REQUIRED_RELATIONS = new Map(
  reviews.flatMap(({ required }) =>
    required.map(([source, target, relation]) => [directedKey(source, target), relation] as const),
  ),
);

function isReviewedDisjointPair(left: string, right: string): boolean {
  if (REVIEWED_DISJOINT_PAIRS.has(pairKey(left, right))) return true;
  return disjointPrefixes.some(([id, prefix, exceptions]) => {
    const other = left === id ? right : right === id ? left : '';
    return other.startsWith(prefix) && !exceptions.includes(other);
  });
}

const ids = PLUGIN_META.map((m) => m.id);
const metaById = new Map(PLUGIN_META.map((m) => [m.id, m]));
const N = ids.length;

type PluginCode = { text?: string; lang?: string; role?: string };
const pluginById = new Map<string, { code?: PluginCode; extraCode?: readonly PluginCode[] }>();
for (const plugin of [...curatedPlugins, ...importedPlugins, ...prepPlugins]) {
  const id = String(plugin.meta?.id ?? '').trim();
  if (id && !pluginById.has(id)) {
    pluginById.set(id, plugin as { code?: PluginCode; extraCode?: readonly PluginCode[] });
  }
}

/** Topic + ordinal of each problem in the authored curriculum. */
const placeById = new Map<string, { topic: string; index: number }>();
for (const course of authoringCatalog.courses) {
  for (const topic of course.topics) {
    const problems = topic.items.filter((item) => item.pluginId);
    problems.forEach((item, index) => {
      const pluginId = item.pluginId as string;
      if (!placeById.has(pluginId)) placeById.set(pluginId, { topic: topic.id, index });
    });
  }
}

/** Code-echo group keys per problem, weighted so a rare cluster outranks a common one. */
const echoesById = new Map<string, Map<string, number>>();
for (const group of ECHO_INDEX.groups) {
  const members = new Set(group.members.map((m) => m.problemId));
  if (members.size < 2 || members.size > MAX_ECHO_GROUP) continue;
  const weight = Math.log(N / members.size);
  for (const id of members) {
    let entry = echoesById.get(id);
    if (!entry) echoesById.set(id, (entry = new Map()));
    entry.set(group.key, weight);
  }
}

function normalizePattern(value: string | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set(
  (
    'a an the of to in on for and or with without is are be given return each every from that ' +
    'this it its by using use one two at as into so then than when where which while you your ' +
    'any all not no more most least first last new via per over under between ' +
    'array arrays backtracking database design graph graphs heap heaps interval intervals math ' +
    'matrix matrices sorting stack string strings tree trees trie tries'
  ).split(/\s+/),
);

function lexicalTokens(id: string): string[] {
  const meta = metaById.get(id);
  if (!meta) return [];
  const text = `${meta.title} ${meta.summary ?? ''} ${meta.pattern ?? ''}`.toLowerCase();
  const tokens = new Set<string>();
  for (const raw of text.split(/[^a-z0-9]+/)) {
    if (raw.length < 3 || STOP_WORDS.has(raw)) continue;
    tokens.add(raw.replace(/ies$/, 'y').replace(/(es|s)$/, ''));
  }
  return [...tokens];
}

/** Which data structures the reference implementation actually reaches for (Go corpus). */
const STRUCTURE_PROBES: readonly [string, RegExp][] = [
  ['map', /\bmap\[/],
  ['heap', /container\/heap|\bheap\.(Push|Pop|Init)\b/],
  ['sort', /\bsort\./],
  ['builder', /strings\.Builder|bytes\.Buffer/],
  ['stack', /\bstack\b/i],
  ['queue', /\bqueue\b/i],
];

function structureTokens(id: string): string[] {
  const code = pluginById.get(id)?.code?.text ?? '';
  if (!code) return [];
  return STRUCTURE_PROBES.filter(([, probe]) => probe.test(code)).map(([name]) => name);
}

const tagsById = new Map(
  ids.map((id) => [
    id,
    metaById
      .get(id)!
      .tags.filter((tag) => !CATEGORY_ONLY_TAGS.has(normalizePattern(tag).replaceAll(' ', '-'))),
  ]),
);
const mechanicCardsById = new Map(
  ids.map((id) => [id, patternsForTags(tagsById.get(id)!).map((card) => card.id)]),
);
const curriculumCardsById = new Map(
  ids.map((id) => [id, patternsForTags(metaById.get(id)!.tags).map((card) => card.id)]),
);
const patternById = new Map(ids.map((id) => [id, normalizePattern(metaById.get(id)!.pattern)]));
const lexicalById = new Map(ids.map((id) => [id, lexicalTokens(id)]));
const structuresById = new Map(ids.map((id) => [id, structureTokens(id)]));

const patternMembers = new Map<string, string[]>();
for (const id of ids) {
  const pattern = patternById.get(id)!;
  if (pattern) patternMembers.set(pattern, [...(patternMembers.get(pattern) ?? []), id]);
}
const patternSharers = new Map(
  [...patternMembers].map(([pattern, members]) => [pattern, members.length]),
);
const exactPatternPeerById = new Map<string, string>();
for (const members of patternMembers.values()) {
  if (members.length !== 2) continue;
  const [left, right] = members;
  if (!left || !right || isReviewedDisjointPair(left, right)) continue;
  if (
    metaById.get(left)!.title.trim().toLowerCase() ===
    metaById.get(right)!.title.trim().toLowerCase()
  )
    continue;
  exactPatternPeerById.set(left, right);
  exactPatternPeerById.set(right, left);
}

/** Inverse document frequency over the corpus, so broad labels weigh less than rare ones. */
function inverseFrequency(lists: Map<string, readonly string[]>): Map<string, number> {
  const documentFrequency = new Map<string, number>();
  for (const list of lists.values()) {
    for (const token of new Set(list)) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [token, count] of documentFrequency) idf.set(token, Math.log(N / count));
  return idf;
}

const tagIdf = inverseFrequency(tagsById);
const mechanicCardIdf = inverseFrequency(mechanicCardsById);
const curriculumCardIdf = inverseFrequency(curriculumCardsById);
const lexicalIdf = inverseFrequency(lexicalById);
const structureIdf = inverseFrequency(structuresById);
const patternIdf = inverseFrequency(new Map(ids.map((id) => [id, [patternById.get(id)!]])));

function cosine(a: readonly string[], b: readonly string[], idf: Map<string, number>): number {
  const left = new Set(a);
  const right = new Set(b);
  let dot = 0;
  for (const token of left) if (right.has(token)) dot += (idf.get(token) ?? 0) ** 2;
  if (dot === 0) return 0;
  const magnitude = (tokens: Set<string>) =>
    Math.sqrt([...tokens].reduce((sum, token) => sum + (idf.get(token) ?? 0) ** 2, 0));
  const norm = magnitude(left) * magnitude(right);
  return norm ? dot / norm : 0;
}

/** Maximum each signal can contribute — used to normalise before naming a reason. */
const RELATION_CEILING: Readonly<Record<SimilarRelation, number>> = {
  pattern: 6,
  technique: 21,
  family: 3,
  echo: 4,
  curriculum: 2.5,
};

interface Contribution {
  total: number;
  relation: SimilarRelation;
  parts?: Readonly<Record<SimilarRelation, number>>;
}

function relate(aId: string, bId: string): Contribution {
  const key = pairKey(aId, bId);
  if (isReviewedDisjointPair(aId, bId)) return { total: 0, relation: 'technique' };
  const reviewedPairRelation = REVIEWED_RELATION_OVERRIDES.get(key);
  const requiredRelation = REVIEWED_REQUIRED_RELATIONS.get(directedKey(aId, bId));

  const parts: Record<SimilarRelation, number> = {
    pattern: 0,
    technique: 0,
    family: 0,
    echo: 0,
    curriculum: 0,
  };
  if (reviewedPairRelation) parts[reviewedPairRelation] += 9;
  if (requiredRelation) parts[requiredRelation] += 9;

  const pattern = patternById.get(aId)!;
  if (
    pattern &&
    pattern === patternById.get(bId) &&
    (patternSharers.get(pattern) ?? 0) <= MAX_PATTERN_SHARERS
  ) {
    parts.pattern += Math.min(6, 1.5 * (patternIdf.get(pattern) ?? 0));
  }

  parts.technique +=
    7 * cosine(mechanicCardsById.get(aId)!, mechanicCardsById.get(bId)!, mechanicCardIdf);
  parts.curriculum +=
    3 * cosine(curriculumCardsById.get(aId)!, curriculumCardsById.get(bId)!, curriculumCardIdf);
  parts.technique += 5 * cosine(tagsById.get(aId)!, tagsById.get(bId)!, tagIdf);
  parts.technique += 6 * cosine(lexicalById.get(aId)!, lexicalById.get(bId)!, lexicalIdf);
  parts.technique += 3 * cosine(structuresById.get(aId)!, structuresById.get(bId)!, structureIdf);

  const memoryA = GENERATED_PROBLEM_MEMORY_INDEX[aId];
  const memoryB = GENERATED_PROBLEM_MEMORY_INDEX[bId];
  if (memoryA && memoryB) {
    if (memoryA.familyId && memoryA.familyId === memoryB.familyId) parts.family += 3;
    else if (memoryA.hubId && memoryA.hubId === memoryB.hubId) parts.family += 1.5;
  }

  const placeA = placeById.get(aId);
  const placeB = placeById.get(bId);
  if (placeA && placeB && placeA.topic === placeB.topic) {
    parts.curriculum += Math.abs(placeA.index - placeB.index) <= 2 ? 2.5 : 1.5;
  }

  const echoA = echoesById.get(aId);
  const echoB = echoesById.get(bId);
  let namedEcho = 0;
  if (echoA && echoB) {
    let shared = 0;
    for (const [echoKey, weight] of echoA) {
      if (!echoB.has(echoKey)) continue;
      shared += weight;
      if (!echoKey.startsWith('shape:')) namedEcho += weight;
    }
    parts.echo += Math.min(4, shared);
  }

  const curriculumBackstop = parts.curriculum >= MIN_SCORE ? parts.curriculum : 0;
  const transferable =
    parts.pattern + parts.technique + Math.min(4, namedEcho) + curriculumBackstop;
  if (transferable < 1.5) return { total: 0, relation: 'technique' };

  const total = SIMILAR_RELATIONS.reduce((sum, key) => sum + parts[key], 0);
  // The reason shown to the learner is the most *saturated* signal, not the
  // largest raw one: the technique term aggregates four cosines and would
  // otherwise win every row and label everything "Same technique".
  const inferredRelation = SIMILAR_RELATIONS.reduce((best, relationKey) =>
    parts[relationKey] / RELATION_CEILING[relationKey] > parts[best] / RELATION_CEILING[best]
      ? relationKey
      : best,
  );
  const relation =
    requiredRelation ??
    reviewedPairRelation ??
    (REVIEWED_TECHNIQUE_RELATIONS.has(key)
      ? 'technique'
      : exactPatternPeerById.get(aId) === bId
        ? 'pattern'
        : inferredRelation);
  const reviewed =
    Boolean(requiredRelation ?? reviewedPairRelation) ||
    REVIEWED_TECHNIQUE_RELATIONS.has(key) ||
    exactPatternPeerById.get(aId) === bId;
  // Only an inferred reason is re-checked against the code; a reviewed one stands.
  return { total, relation, ...(reviewed ? {} : { parts }) };
}

/**
 * Below this share of lined-up reference code, two same-topic problems are
 * pager neighbours, not similar problems. Measured with the engine and the
 * band the Code split uses, so a row the rail names "Shared code shape" opens
 * on a split that calls the pair "Shared moves" or closer.
 */
const MIN_SHARED_CODE = SHARED_MOVES_SCORE;
/** A curated memory family still needs some code in common to be offered. */
const MIN_FAMILY_CODE = 0.1;
/**
 * The two-pointer class rail is a curated memory family too. Its members carry
 * no `familyId` in the problem memory index, so without this the family path
 * below never fired for them: Two Sum II lost Valid Palindrome and Reverse
 * Words (14% and 12% shared code, under the echo bar) and its Similar panel
 * listed nothing the bundled catalog could open.
 */
const TWO_POINTER_FAMILY_IDS = new Set(TWO_POINTER_MEMORY_FAMILY.map((entry) => entry.id));

function curatedFamilyPair(
  aId: string,
  bId: string,
  parts: Readonly<Record<SimilarRelation, number>>,
): boolean {
  return parts.family >= 3 || (TWO_POINTER_FAMILY_IDS.has(aId) && TWO_POINTER_FAMILY_IDS.has(bId));
}
const sharedCodeByPair = new Map<string, number>();

/** The Code split opens on Java whenever both sides have it, and every reference has a Java port. */
function comparedCode(id: string): { text: string; lang: string } | null {
  const plugin = pluginById.get(id);
  const java = plugin?.extraCode?.find(
    (port) => port.lang === 'java' && port.role !== 'alternative' && port.text?.trim(),
  );
  const source = java ?? plugin?.code;
  return source?.text ? { text: source.text, lang: source.lang ?? 'go' } : null;
}

function sharedCode(aId: string, bId: string): number {
  const key = pairKey(aId, bId);
  let score = sharedCodeByPair.get(key);
  if (score === undefined) {
    const [left, right] = [aId, bId].sort((a, b) => a.localeCompare(b));
    const a = comparedCode(left!);
    const b = comparedCode(right!);
    score = a && b ? compareCode(a, b).score : 0;
    sharedCodeByPair.set(key, score);
  }
  return score;
}

/**
 * Curriculum saturates on position alone (ceiling 2.5), so it won the label for
 * nearly every same-topic neighbour — and the dialog never shows curriculum
 * rows, which left most problems with no similar problem at all. A neighbour
 * labelled that way is renamed by evidence a learner can check: the exact
 * authored pattern, reference code that lines up, or a curated memory family.
 * Without any of those it stays a pager neighbour and stays out of the dialog.
 *
 * An inferred "Shared code shape" is held to the same bar: echo clusters match
 * single blocks, and a row that opens on a split with nothing lined up is a
 * claim the learner can see is false.
 */
function evidencedRelation(
  aId: string,
  candidate: Neighbour,
  parts: Readonly<Record<SimilarRelation, number>> | undefined,
): SimilarRelation {
  if (!parts || (candidate.relation !== 'curriculum' && candidate.relation !== 'echo')) {
    return candidate.relation;
  }
  if (parts.pattern > 0) return 'pattern';
  if (sharedCode(aId, candidate.id) >= MIN_SHARED_CODE) return 'echo';
  // A curated family alone is not shown as a match when the two solutions share
  // nothing: the split would open on two unrelated programs.
  if (
    curatedFamilyPair(aId, candidate.id, parts) &&
    sharedCode(aId, candidate.id) >= MIN_FAMILY_CODE
  ) {
    return 'family';
  }
  return 'curriculum';
}

interface Neighbour {
  id: string;
  relation: SimilarRelation;
  score: number;
}

const index: Record<string, Neighbour[]> = {};
for (const aId of ids) {
  const scored: Neighbour[] = [];
  const partsById = new Map<string, Readonly<Record<SimilarRelation, number>> | undefined>();
  for (const bId of ids) {
    if (aId === bId) continue;
    const { total, relation, parts } = relate(aId, bId);
    if (total < MIN_SCORE) continue;
    scored.push({ id: bId, relation, score: Math.round(total * 10) / 10 });
    partsById.set(bId, parts);
  }
  scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  // A row scoring a fraction of the best one is filler next to it — for a
  // problem with one strong relative, three weak ones make the list read worse.
  // The bar is set by the first candidate that is actually KEPT: a same-titled
  // twin discarded below is not a row anyone sees, so letting it set the floor
  // silently empties the whole list for a problem whose best match is its twin.
  let floor = 0;
  // The corpus contains same-titled twins (a curated problem and its prep
  // import). Two identical rows read as a bug, so keep the stronger one.
  const seenTitles = new Set([metaById.get(aId)!.title.trim().toLowerCase()]);
  const neighbours: Neighbour[] = [];
  for (const candidate of scored) {
    if (neighbours.length && candidate.score < floor) break;
    const title = metaById.get(candidate.id)!.title.trim().toLowerCase();
    if (seenTitles.has(title)) continue;
    seenTitles.add(title);
    if (!neighbours.length) floor = candidate.score * MIN_RELATIVE_SCORE;
    neighbours.push(candidate);
    if (neighbours.length === MAX_NEIGHBOURS) break;
  }
  const exactPeerId = exactPatternPeerById.get(aId);
  const exactPeer = scored.find((candidate) => candidate.id === exactPeerId);
  const exactPeerTitle = exactPeer ? metaById.get(exactPeer.id)!.title.trim().toLowerCase() : '';
  if (
    exactPeer &&
    !neighbours.some(
      (candidate) =>
        candidate.id === exactPeer.id ||
        metaById.get(candidate.id)!.title.trim().toLowerCase() === exactPeerTitle,
    )
  ) {
    if (neighbours.length < MAX_NEIGHBOURS) {
      neighbours.push(exactPeer);
    } else {
      const lastCurriculum = neighbours.findLastIndex(
        (candidate) => candidate.relation === 'curriculum',
      );
      if (lastCurriculum >= 0) neighbours.splice(lastCurriculum, 1, exactPeer);
    }
    neighbours.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  }
  for (const neighbour of neighbours) {
    neighbour.relation = evidencedRelation(aId, neighbour, partsById.get(neighbour.id));
  }
  if (neighbours.length) index[aId] = neighbours;
}

// A problem that keeps no neighbour gets no key, and the panel then falls back
// to the curriculum pager — so an uncovered problem looks like a covered one to
// every consumer and nothing downstream can measure the hole. Fail on both
// sides: an uncovered problem that is not allowlisted, and an allowlisted
// problem that has since earned neighbours or left the catalog.
const coveredIds = new Set(Object.keys(index));
const uncovered = new Set(ids.filter((id) => !coveredIds.has(id)));
const allowedUncovered = Object.keys(SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST);
const unexpectedUncovered = [...uncovered].filter((id) => !allowedUncovered.includes(id)).sort();
const staleExemptions = allowedUncovered.filter((id) => !uncovered.has(id)).sort();
if (unexpectedUncovered.length || staleExemptions.length) {
  throw new Error(
    'similar-problems coverage drift — update src/content/allowlists/similarProblemsCoverage.ts\n' +
      `uncovered but not allowlisted (add an entry with a specific reason): ${
        unexpectedUncovered.join(', ') || '(none)'
      }\n` +
      `allowlisted but now covered or gone (delete the entry): ${
        staleExemptions.join(', ') || '(none)'
      }`,
  );
}

const covered = Object.keys(index).length;
const withThree = Object.values(index).filter((list) => list.length >= 3).length;

const BANNER =
  '// AUTO-GENERATED by scripts/build-similar-problems.mts — do not edit by hand.\n' +
  '// Run `npm run build-similar-problems` after changing plugins, tags, patterns or echoes.\n' +
  '// Output: src/content/_generated/similarProblems.ts\n';

// The relation vocabulary is emitted here so the artifact stays a leaf module:
// its consumer imports it, never the other way round.
const outFile =
  BANNER +
  `export const GENERATED_SIMILAR_RELATIONS = ${JSON.stringify(SIMILAR_RELATIONS)} as const;\n\n` +
  `export type GeneratedSimilarRelation = (typeof GENERATED_SIMILAR_RELATIONS)[number];\n\n` +
  `export interface GeneratedSimilarProblem {\n` +
  `  /** Plugin id of the neighbour; resolved against the live catalog at runtime. */\n  id: string;\n` +
  `  /** Which signal contributed most to the match. */\n  relation: GeneratedSimilarRelation;\n` +
  `  /** Raw kinship score — ordering only, not a percentage. */\n  score: number;\n}\n\n` +
  `export const GENERATED_SIMILAR_PROBLEMS: Readonly<Record<string, readonly GeneratedSimilarProblem[]>> = {\n` +
  // One line per problem: fully indented JSON triples this artifact's size for a
  // file nobody hand-edits, and it ships in the studio bundle.
  Object.entries(index)
    .map(([id, list]) => `  ${JSON.stringify(id)}: ${JSON.stringify(list)},\n`)
    .join('') +
  `};\n`;

// The Similar trigger renders on every problem page, so whether to show it at
// all cannot wait for the ~130KB map above. This leaf lists the problems with
// at least one neighbour the dialog shows (curriculum rows never are).
const kinIds = Object.entries(index)
  .filter(([, list]) => list.some((neighbour) => neighbour.relation !== 'curriculum'))
  .map(([id]) => id)
  .sort();
const kinFile =
  '// AUTO-GENERATED by scripts/build-similar-problems.mts — do not edit by hand.\n' +
  '// Run `npm run build-similar-problems` after changing plugins, tags, patterns or echoes.\n' +
  '// Output: src/content/_generated/similarKin.ts\n' +
  `export const GENERATED_SIMILAR_KIN_IDS: readonly string[] = [\n` +
  kinIds.map((id) => `  ${JSON.stringify(id)},\n`).join('') +
  `];\n`;

// The two-pointer class rail is curated, not generated, but its order inside
// each group is the shared code the split will show. Measured once here so the
// rail opens on the member whose solution lines up best, not on lesson order.
const familyIds = TWO_POINTER_MEMORY_FAMILY.map((entry) => entry.id);
const familyShare = familyIds.map((left) =>
  familyIds.map((right) => (left === right ? 100 : Math.round(sharedCode(left, right) * 100))),
);
const familyFile =
  '// AUTO-GENERATED by scripts/build-similar-problems.mts — do not edit by hand.\n' +
  '// Run `npm run build-similar-problems` after changing a family member or its solution.\n' +
  '// Output: src/content/_generated/twoPointerFamilyCodeShare.ts\n' +
  '/** Row and column order of the share matrix: TWO_POINTER_MEMORY_FAMILY order. */\n' +
  `export const TWO_POINTER_FAMILY_CODE_SHARE_IDS: readonly string[] = ${JSON.stringify(familyIds)};\n\n` +
  '/** Percent of the two reference solutions that lines up in the Code split (Java). */\n' +
  `export const TWO_POINTER_FAMILY_CODE_SHARE: readonly (readonly number[])[] = [\n` +
  familyShare.map((row) => `  ${JSON.stringify(row)},\n`).join('') +
  `];\n`;

const target = join(outDir, 'similarProblems.ts');
const { check } = parseArgs(process.argv.slice(2), ['--check']);
const report = check
  ? `✓ similar problems up to date (${covered} problems).`
  : `✓ wrote similarProblems.ts (${covered}/${N} problems, ${withThree} with 3+ neighbours).`;

emit(
  [
    [target, outFile],
    [join(outDir, 'similarKin.ts'), kinFile],
    [join(outDir, 'twoPointerFamilyCodeShare.ts'), familyFile],
  ],
  {
    check,
    runCommand: 'build-similar-problems',
    summary: (written) => (check || written ? report : null),
  },
);
