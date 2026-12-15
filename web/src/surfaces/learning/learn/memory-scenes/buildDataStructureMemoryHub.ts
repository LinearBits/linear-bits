import {
  type DataStructureMemoryFamilySpec,
  type DataStructureMemoryHubSpec,
} from '@/content/dataStructureMemoryHubSpecs';
import { problemContentIdForItem, type Catalog } from '@/content/catalog';
import { briefFor, type ProblemBrief } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import { DESIGN_PROBLEMS, type DesignProblem } from '@/content/designProblems';
import type { ProblemMemoryCard } from '@/content/problemMemoryCards';
import {
  dataStructureMemoryCardManifestEntry,
  type DataStructureMemoryCardOverride,
} from './dataStructureMemoryCardManifest';

export type DataStructureMemoryHubCard = {
  id: string;
  courseId: DataStructureMemoryHubSpec['courseId'];
  familyId: string;
  title: string;
  recognitionCue: string;
  invariant: string;
  moves: readonly [string, string, string];
  anchor: string;
  story: string;
  pitfall: string;
  complexity: string;
  edgeChecks: readonly string[];
  visualToken: string;
  visualLabel: string;
  /** True when the card text comes from a reviewed per-problem entry. */
  reviewed?: true;
};

export type BuiltDataStructureMemoryHub = {
  spec: DataStructureMemoryHubSpec;
  families: readonly DataStructureMemoryFamilySpec[];
  cards: readonly DataStructureMemoryHubCard[];
};

const DESIGN_PROBLEM_BY_ID = new Map(DESIGN_PROBLEMS.map((problem) => [problem.id, problem]));

function designProblemFor(item: Item): DesignProblem | undefined {
  return DESIGN_PROBLEM_BY_ID.get(problemContentIdForItem(item));
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function ensurePeriod(value: string): string {
  const text = cleanRecallText(value);
  return text && !/[.!?]$/.test(text) ? `${text}.` : text;
}

/**
 * Authored override text is already final copy: only guarantee the closing
 * period. The template clean-up below would rewrite literal characters a card
 * quotes on purpose ("drop _ and !" must not become "drop _ and!").
 */
function authoredPeriod(value: string): string {
  const text = value.trim();
  return text && !/[.!?]$/.test(text) ? `${text}.` : text;
}

function cleanRecallText(value: string): string {
  return value
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

function lowerFirst(value: string): string {
  if (/^[A-Z]{2}/.test(value)) return value;
  return value ? `${value[0]?.toLowerCase() ?? ''}${value.slice(1)}` : value;
}

function withoutPeriod(value: string): string {
  return cleanRecallText(value).replace(/[.!?]+$/, '');
}

function compactText(value: string, maxLength = 88): string {
  const text = cleanRecallText(value);
  if (text.length <= maxLength) return text;
  const clipped = text.slice(0, maxLength - 1);
  const boundary = clipped.lastIndexOf(' ');
  return `${clipped.slice(0, boundary >= maxLength * 0.65 ? boundary : clipped.length).trim()}…`;
}

function serializeCompact(value: unknown): string {
  if (typeof value === 'string') return compactText(value);
  try {
    return compactText(JSON.stringify(value));
  } catch {
    return 'the supplied input';
  }
}

function patternFor(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
): string {
  const candidate = cleanRecallText(brief.pattern ?? item.summary ?? '');
  return candidate && candidate.length <= 84 ? candidate : family.shortTitle;
}

function slugify(value: string): string {
  return normalize(value).replace(/\s+/g, '-').slice(0, 52) || 'memory-pattern';
}

function familyScore(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
): number {
  const id = normalize(item.id);
  const title = normalize(item.title);
  const tags = item.tags.map(normalize);
  const detail = normalize(
    [item.summary ?? '', brief.pattern ?? '', brief.recipe ?? '', ...brief.statements].join(' '),
  );

  return family.keywords.reduce((score, rawKeyword) => {
    const keyword = normalize(rawKeyword);
    if (!keyword) return score;
    if (tags.includes(keyword)) return score + 12;
    if (title.includes(keyword)) return score + 8;
    if (id.includes(keyword)) return score + 6;
    if (tags.some((tag) => tag.includes(keyword) || keyword.includes(tag))) return score + 4;
    return detail.includes(keyword) ? score + 2 : score;
  }, 0);
}

function selectFamily(
  spec: DataStructureMemoryHubSpec,
  item: Item,
  brief: ProblemBrief,
): DataStructureMemoryFamilySpec {
  const manifestEntry = dataStructureMemoryCardManifestEntry(item.id);
  if (manifestEntry?.hubId === spec.id) {
    const mapped = spec.families.find((family) => family.id === manifestEntry.familyId);
    if (mapped) return mapped;
  }

  const fallback =
    spec.families.find((family) => family.id === spec.defaultFamilyId) ?? spec.families[0];
  if (!fallback) {
    throw new Error(`Memory hub ${spec.id} has no family specifications.`);
  }

  let winner = fallback;
  let winningScore = 0;
  for (const family of spec.families) {
    const score = familyScore(family, item, brief);
    if (score > winningScore) {
      winner = family;
      winningScore = score;
    }
  }
  return winner;
}

/**
 * An edge check has to be checkable, so it leads with the concrete
 * input → output pair; the case description follows only when it fits.
 */
function caseCheck(brief: ProblemBrief, index: number): string | undefined {
  const example = brief.cases[index];
  if (!example) return undefined;

  const input = serializeCompact(example.input);
  const output =
    example.output === undefined ? '' : ` → ${serializeCompact(example.output).slice(0, 64)}`;
  const pair = `${example.label}: ${input}${output}`;
  if (!pair.trim()) return undefined;

  const note = example.note?.trim();
  const room = 168 - pair.length;
  return note && room > 40 ? `${pair} — ${compactText(note, room)}` : pair;
}

function uniqueText(values: readonly (string | undefined)[], limit: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const text = value?.trim();
    if (!text) continue;
    const key = normalize(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(ensurePeriod(text));
    if (result.length === limit) break;
  }
  return result;
}

function isCompleteRecallText(value: string | undefined): value is string {
  if (!value) return false;
  const text = cleanRecallText(value);
  if (text.length < 12) return false;
  if (/[(:;,]$|[:;,][.]$/.test(text)) return false;
  if (/\b(?:a|an|and|from|of|or|the|to|with|rand|dest p)$/i.test(text)) return false;
  const openParens = (text.match(/\(/g) ?? []).length;
  const closeParens = (text.match(/\)/g) ?? []).length;
  return openParens === closeParens;
}

function isUsefulProblemText(
  value: string | undefined,
  item: Item,
  pattern: string,
): value is string {
  if (!isCompleteRecallText(value)) return false;
  const text = normalize(value);
  const title = normalize(item.title);
  if (text === title || text === normalize(pattern)) return false;
  if (/^see .+ pattern$/.test(text) || /^use (?:the )?(?:animation|visual)/.test(text)) {
    return false;
  }
  return true;
}

function buildRecognitionCue(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
  override: DataStructureMemoryCardOverride | undefined,
): string {
  if (override?.recognitionCue) return authoredPeriod(override.recognitionCue);

  const objective = item.learningObjectives.find(
    (candidate) => !/^solve\b/i.test(candidate.trim()) && candidate.trim().length >= 24,
  );
  if (objective) return ensurePeriod(objective);

  const rawStatement = cleanRecallText(brief.statements[0] ?? '');
  const statement = /-[.!?]?$/.test(rawStatement) ? '' : rawStatement;
  const title = normalize(item.title);
  const genericStatement =
    /walk the network node by node to answer a reachability or distance question/i.test(statement);
  if (
    statement.length >= 28 &&
    normalize(statement) !== title &&
    !/^find (?:the )?\b/i.test(statement) &&
    !genericStatement
  ) {
    return ensurePeriod(statement);
  }

  const designProblem = designProblemFor(item);
  if (designProblem) {
    const [input, model, state, operation, mutation, result] = designProblem.labels;
    return ensurePeriod(
      `Recognize ${item.title} by its two contracts: ${input} → ${model} → ${state}, then ${operation} → ${mutation} → ${result}`,
    );
  }

  const contract = withoutPeriod(genericStatement ? item.title : statement || item.title)
    .replace(/^find (?:the )?/i, 'find ')
    .replace(/^solve (?:the )?/i, 'solve ');
  return ensurePeriod(
    `Recognize the ${patternFor(family, item, brief)} shape when the task asks you to ${lowerFirst(contract)}`,
  );
}

function buildEdgeChecks(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
  override: DataStructureMemoryCardOverride | undefined,
): readonly string[] {
  if (override?.edgeChecks?.length) {
    return override.edgeChecks.slice(0, 3).map(authoredPeriod);
  }

  const familyChecks = family.edgeChecks.map((check) => `${item.title}: ${withoutPeriod(check)}`);
  return uniqueText([caseCheck(brief, 0), caseCheck(brief, 1), ...familyChecks], 3);
}

function buildMoves(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
  edgeChecks: readonly string[],
  override: DataStructureMemoryCardOverride | undefined,
): readonly [string, string, string] {
  if (override?.moves) {
    return override.moves.map(authoredPeriod) as [string, string, string];
  }

  const pattern = patternFor(family, item, brief);
  const isDesignCard = item.tags.includes('design');
  const designProblem = designProblemFor(item);
  if (designProblem) {
    const [input, model, state, operation, mutation, result] = designProblem.labels;
    const authoredTransition = isUsefulProblemText(brief.recipe, item, pattern)
      ? brief.recipe
      : undefined;
    return [
      ensurePeriod(`Model the input lane: ${input} → ${model} → ${state}`),
      ensurePeriod(
        authoredTransition
          ? `Execute the core transition: ${authoredTransition}`
          : `Rebuild the state lane: ${operation} → ${mutation} → ${result}`,
      ),
      ensurePeriod(
        `Dry-run before returning: ${withoutPeriod(
          edgeChecks[0] ?? `${item.title}: the smallest valid operation sequence`,
        )}`,
      ),
    ];
  }
  const first = ensurePeriod(
    isDesignCard
      ? `Name the persistent state, public operations, and invariant for ${item.title}`
      : `Name the ${pattern} pattern and the invariant it protects`,
  );
  const secondSource = isUsefulProblemText(brief.recipe, item, pattern)
    ? brief.recipe
    : isUsefulProblemText(brief.statements[1], item, pattern)
      ? brief.statements[1]
      : isUsefulProblemText(brief.equation, item, pattern)
        ? brief.equation
        : `Apply ${pattern}; ${lowerFirst(family.anchor)}`;
  const second = ensurePeriod(
    isDesignCard
      ? `Execute ${item.title}'s core state transition: ${secondSource}`
      : `Execute the core move: ${secondSource}`,
  );
  const third = ensurePeriod(
    `Dry-run before returning: ${withoutPeriod(
      edgeChecks[0] ?? `${item.title}: the smallest valid input`,
    )}`,
  );
  return [first, second, third];
}

function buildInvariant(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
  override: DataStructureMemoryCardOverride | undefined,
): string {
  if (override?.invariant) return authoredPeriod(override.invariant);
  const pattern = patternFor(family, item, brief);
  const equation = brief.equation?.trim();
  const itemRule = isUsefulProblemText(brief.statements[1], item, pattern)
    ? brief.statements[1]
    : family.invariant;
  const designProblem = designProblemFor(item);
  if (designProblem) {
    const [, , state, , mutation, result] = designProblem.labels;
    return ensurePeriod(
      `For ${item.title}, ${state} must let ${mutation} produce a trustworthy ${result}: ${lowerFirst(
        withoutPeriod(itemRule),
      )}${equation ? ` Maintain ${withoutPeriod(equation)} at each step` : ''}`,
    );
  }
  return ensurePeriod(
    `During ${pattern}, preserve this rule: ${lowerFirst(withoutPeriod(itemRule))}${
      equation ? ` Maintain ${withoutPeriod(equation)} at each step` : ''
    }`,
  );
}

function buildPitfall(
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
  override: DataStructureMemoryCardOverride | undefined,
): string {
  if (override?.pitfall) return authoredPeriod(override.pitfall);
  const pattern = patternFor(family, item, brief);
  const isDesignCard = item.tags.includes('design');
  const source = cleanRecallText(
    brief.pitfall ??
      (isDesignCard
        ? family.pitfall
        : isUsefulProblemText(brief.statements[1], item, pattern)
          ? `do not violate this rule: ${brief.statements[1]}`
          : family.pitfall),
  ).replace(/^pitfall watch:\s*/i, '');
  if (item.tags.includes('design')) {
    return ensurePeriod(`In ${item.title}, ${lowerFirst(source)}`);
  }
  return ensurePeriod(`With ${pattern}, ${lowerFirst(source)}`);
}

function deriveComplexity(
  spec: DataStructureMemoryHubSpec,
  family: DataStructureMemoryFamilySpec,
  item: Item,
  brief: ProblemBrief,
  override: DataStructureMemoryCardOverride | undefined,
): string {
  if (override?.complexity) return override.complexity;
  const text = normalize(
    [item.title, brief.pattern ?? '', brief.recipe ?? '', item.tags.join(' ')].join(' '),
  );

  if (spec.courseId === 'database') return 'O(n log n) partition sort · O(n) ranked output';
  if (/floyd warshall/.test(text)) return 'O(V³) time · O(V²) space';
  if (/tarjan|critical connection/.test(text)) return 'O(V + E) time · O(V) space';
  if (/dijkstra|min heap tracking/.test(text)) {
    return 'O((V + E) log V) time · O(V + E) space';
  }
  if (/kruskal/.test(text)) return 'O(E log E) time · O(V) DSU space';
  if (/union find|disjoint set|dsu/.test(text)) {
    return /pairwise similarity/.test(text)
      ? 'O(n² · word length) time · O(n) DSU space'
      : 'Near O((V + E) α(V)) time · O(V) space';
  }
  if (/all paths|remove invalid parentheses/.test(text)) {
    return 'Exponential output/state space · O(search depth) path space';
  }
  if (/word search|backtracking word/.test(text)) {
    return 'O(rows × cols × 4^word length) time · O(word length) stack';
  }
  if (/suffix array/.test(text)) return 'O(n log² n) typical time · O(n) space';
  if (/trie|prefix tree/.test(text)) {
    return 'O(total processed characters) time · O(total trie nodes) space';
  }
  if (/quickselect|partition/.test(text)) {
    return 'O(n) average, O(n²) worst-case time · O(1) auxiliary space';
  }
  if (/bucket sort/.test(text)) return 'O(n) time · O(n) bucket space';
  if (/merge k|min heap merge/.test(text)) return 'O(N log k) time · O(k) heap space';
  if (/merge sort list/.test(text)) return 'O(n log n) time · O(log n) stack space';
  if (/heap operations|sift up|sift down/.test(text)) {
    return 'O(log n) push/pop · O(1) peek · O(n) heapify';
  }
  if (/expand center/.test(text)) return 'O(n²) time · O(1) auxiliary space';
  if (/dp palindrome|word break/.test(text)) return 'O(n²) time · O(n²) worst-case space';
  if (/staircase search/.test(text)) return 'O(rows + cols) time · O(1) space';
  if (/longest increasing path|dfs memo/.test(text)) {
    return 'O(rows × cols) time · O(rows × cols) memo space';
  }
  if (/controlled inorder|bst iterator/.test(text)) {
    return 'O(1) amortized Next · O(height) stack space';
  }
  if (/queue with max|stack with min|auxiliary min|decreasing max deque/.test(text)) {
    return 'O(1) amortized operation time · O(n) auxiliary structure';
  }
  if (/recursion stack|print from end/.test(text)) return 'O(n) time · O(n) stack space';
  if (/obstacles elimination/.test(text)) {
    return 'O(rows × cols × eliminations) time and state space';
  }
  if (/shortest path in binary matrix|number of islands|flood fill/.test(text)) {
    return 'O(rows × cols) time · O(rows × cols) frontier space';
  }
  if (/shortest distance from all buildings/.test(text)) {
    return 'O(buildings × rows × cols) time · O(rows × cols) space';
  }
  if (/robot room cleaner/.test(text)) {
    return 'O(reachable cells) time · O(reachable cells) visited space';
  }
  if (/maximal network rank/.test(text)) return 'O(V² + E) time · O(E) edge-set space';
  if (/sort|sorting|wrap around/.test(text)) return 'O(n log n) time · O(n) worst-case space';
  if (/binary search/.test(text)) return 'O(log n) search steps · pattern-specific scan cost';
  if (/sliding window/.test(text)) {
    return spec.courseId === 'matrices'
      ? 'O(rows × cols) time · O(active window) space'
      : 'O(n) time · O(window or alphabet) space';
  }
  if (/two pointer|two pointers|right to left|single pass|linear scan/.test(text)) {
    return spec.courseId === 'matrices'
      ? 'O(rows × cols) time · O(1) auxiliary space'
      : 'O(n) time · O(1) auxiliary space';
  }
  if (spec.courseId === 'graphs') return 'O(V + E) time · O(V) traversal state';
  if (spec.courseId === 'trees') return 'O(n) time · O(height) stack or frontier space';
  if (spec.courseId === 'matrices') {
    return /dfs|path|region|flood/.test(text)
      ? 'O(rows × cols) time · O(rows × cols) frontier space'
      : 'O(rows × cols) time · O(1) auxiliary space, excluding output';
  }
  if (spec.courseId === 'linked-lists') return 'O(n) time · O(1) iterative space';
  if (spec.courseId === 'stacks-queues') return 'O(n) time · O(n) worst-case stack or queue space';
  if (spec.courseId === 'hash-maps') return 'O(n) expected time · O(unique keys) space';
  if (spec.courseId === 'strings') return 'O(n) time · O(alphabet or output) space';
  return family.complexity;
}

/**
 * `reviewed` is the item's reviewed card, if any. Problem panels load it with
 * `loadProblemMemoryCard` so they never pull in the merged all-families table.
 */
export function buildDataStructureMemoryCard(
  spec: DataStructureMemoryHubSpec,
  item: Item,
  reviewed: ProblemMemoryCard | undefined,
): DataStructureMemoryHubCard {
  const brief = briefFor(item);
  const family = selectFamily(spec, item, brief);
  const manifestEntry = dataStructureMemoryCardManifestEntry(item.id);
  const manifestOverride = manifestEntry?.hubId === spec.id ? manifestEntry.override : undefined;
  // A reviewed card outranks both the manifest tweaks and the family templates.
  const override: DataStructureMemoryCardOverride | undefined = reviewed
    ? { ...manifestOverride, ...reviewed }
    : manifestOverride;
  const displayItem = override?.title ? { ...item, title: override.title } : item;
  const designProblem = designProblemFor(displayItem);
  const edgeChecks = buildEdgeChecks(family, displayItem, brief, override);
  const pattern = patternFor(family, displayItem, brief);
  const visualToken =
    override?.visualToken ??
    `${manifestEntry?.visualToken ?? slugify(family.shortTitle)}:${slugify(pattern)}`;

  return {
    id: item.id,
    courseId: spec.courseId,
    familyId: family.id,
    title: displayItem.title,
    recognitionCue: buildRecognitionCue(family, displayItem, brief, override),
    invariant: buildInvariant(family, displayItem, brief, override),
    moves: buildMoves(family, displayItem, brief, edgeChecks, override),
    anchor: override?.anchor
      ? authoredPeriod(override.anchor)
      : ensurePeriod(
          spec.courseId === 'design'
            ? `${withoutPeriod(family.anchor)}. Attach the image to ${displayItem.title}'s state contract`
            : `${withoutPeriod(family.anchor)} Visual cue: ${pattern}`,
        ),
    story: override?.story
      ? authoredPeriod(override.story)
      : `${ensurePeriod(family.story)} Place ${displayItem.title} at this stop.`,
    pitfall: buildPitfall(family, displayItem, brief, override),
    complexity: deriveComplexity(spec, family, displayItem, brief, override),
    edgeChecks,
    visualToken,
    visualLabel: ensurePeriod(
      override?.visualLabel ??
        (designProblem
          ? `${designProblem.labels[0]} → ${designProblem.labels[2]} and ${designProblem.labels[3]} → ${designProblem.labels[5]}`
          : `${pattern} in the ${family.title} district`),
    ),
    ...(reviewed ? { reviewed: true as const } : {}),
  };
}

export function buildDataStructureMemoryHub(
  spec: DataStructureMemoryHubSpec,
  catalog: Catalog,
  cardFor: (id: string, pluginId?: string) => ProblemMemoryCard | undefined,
): BuiltDataStructureMemoryHub {
  const course = catalog.getCourse(spec.courseId);
  const items =
    course?.topics
      .flatMap((topic) => topic.items)
      .filter(
        (item) =>
          item.kind === 'problem' &&
          dataStructureMemoryCardManifestEntry(item.id)?.hubId === spec.id,
      ) ?? [];

  return {
    spec,
    families: spec.families,
    cards: items.map((item) =>
      buildDataStructureMemoryCard(spec, item, cardFor(item.id, item.pluginId)),
    ),
  };
}
