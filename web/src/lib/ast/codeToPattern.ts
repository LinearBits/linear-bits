/**
 * Client-side heuristic pattern matcher for brute-force coding challenge snippets. It
 * scans the source text with regular expressions; it does not parse a syntax tree.
 * Analyzes computational anti-patterns and maps them to BigO City memory rooms. District,
 * room and cue come from the memory-language registry, so the result names the same guide
 * and objects the room draws.
 */
import { problemRoom, problemRoomLine, requireMemoryTopic } from '@/lib/memory/memoryLanguage';

export interface PatternAnalysisResult {
  patternId: string;
  patternName: string;
  antiPatternDiagnosis: string;
  currentComplexity: string;
  optimizedComplexity: string;
  recommendedDistrict: string;
  recommendedRoom: string;
  /**
   * Catalog id of the problem whose Memory House room the result recommends —
   * or, when `roomIsLesson`, of the pattern lesson that holds the room.
   */
  roomSlug: string;
  /** A pattern lesson has no Memory House door; it opens in the studio. */
  roomIsLesson?: boolean;
  tactileInvariant: string;
}

type PatternDetection = Omit<
  PatternAnalysisResult,
  'recommendedDistrict' | 'recommendedRoom' | 'tactileInvariant'
> & {
  /** Registry topic the fix belongs to. */
  topicId: string;
};

/** District, room and cue for a detection, read from the memory-language registry. */
function withMemoryLanguage({ topicId, ...detection }: PatternDetection): PatternAnalysisResult {
  const topic = requireMemoryTopic(topicId);
  const room = detection.roomIsLesson ? null : problemRoom(detection.roomSlug);
  return {
    ...detection,
    recommendedDistrict: topic.district,
    recommendedRoom: room ? `${room.title} room` : (topic.hall ?? topic.label),
    tactileInvariant: room ? `${problemRoomLine(room)}. ${room.cue}` : topic.cue,
  };
}

export const MAX_CODE_TO_PATTERN_CHARS = 20_000;

function orderedSubstringsMatch(text: string, ...needles: string[]): boolean {
  let pos = 0;
  for (const needle of needles) {
    const idx = text.indexOf(needle, pos);
    if (idx === -1) return false;
    pos = idx + needle.length;
  }
  return true;
}

function hasNestedLoopStructure(text: string): boolean {
  const re = /\b(?:for|while)\s*\([^()]{0,200}\)\s*\{/g;
  const first = re.exec(text);
  if (!first) return false;
  const firstBody = text.slice(first.index + first[0].length);
  if (first[0].startsWith('while')) {
    return /\bfor\s*\([^()]{0,200}\)/.test(firstBody);
  }
  return /\b(?:for|while)\s*\([^()]{0,200}\)/.test(firstBody);
}

function hasBranchingRecursion(text: string): boolean {
  const declRe = /\b(?:function\s+([a-z0-9_$]+)|const\s+([a-z0-9_$]+)\s*=\s*\([^()]{0,120}\))/g;
  const declarations = new Map<string, number>();
  for (const match of text.matchAll(declRe)) {
    const fnName = match[1] ?? match[2];
    if (fnName && !declarations.has(fnName)) {
      declarations.set(fnName, match.index + match[0].length);
    }
  }
  if (!declarations.size) return false;

  const decremented = new Set<string>();
  let close = -1;
  let minus = -1;
  for (const match of text.matchAll(/[a-z0-9_$]+/g)) {
    const name = match[0];
    const open = match.index + name.length;
    if (text[open] !== '(') continue;
    const declared = declarations.get(name);
    if (declared === undefined || match.index < declared) continue;

    // Reuse the next delimiters across nested calls so each search only moves forward.
    if (close <= open) close = text.indexOf(')', open + 1);
    if (minus <= open) minus = text.indexOf('-', open + 1);
    if (close === -1 || minus === -1) break;
    if (minus > close) continue;
    if (decremented.has(name)) return true;
    decremented.add(name);
  }
  return false;
}

export function analyzeCodeSnippet(code: string): PatternAnalysisResult {
  return withMemoryLanguage(detectPattern(code));
}

function detectPattern(code: string): PatternDetection {
  const normalized = code.slice(0, MAX_CODE_TO_PATTERN_CHARS).toLowerCase().trim();

  // Pattern 1: Nested Loops (O(N^2) Quadratic Scan)
  const hasNestedLoops = hasNestedLoopStructure(normalized);

  // Pattern 2: Naive Branching Recursion (O(2^N) Exponential)
  const hasUnmemoizedRecursion = hasBranchingRecursion(normalized);

  // Pattern 3: Monotonic Stack (while loop popping when stack.top compares to curr)
  const hasMonotonicStack =
    orderedSubstringsMatch(normalized, 'stack.length >', 'stack[stack.length', 'stack.pop()') ||
    orderedSubstringsMatch(normalized, 'stack and stack[-1]', 'stack.pop()');

  // Pattern 4: Fast & Slow Pointers (Tortoise & Hare)
  const hasFastSlowPointers = /fast\s*=\s*fast\.next(?:\.next)?|slow\s*=\s*slow\.next/.test(
    normalized,
  );

  // Pattern 5: BFS Queue Level Traversal
  const hasBfsQueue =
    orderedSubstringsMatch(normalized, 'queue.shift()', 'for', 'queue.push(') ||
    orderedSubstringsMatch(normalized, 'queue.popleft()', 'for', 'queue.append(') ||
    orderedSubstringsMatch(normalized, 'queue.length', 'queue.shift()');

  if (hasMonotonicStack) {
    return {
      patternId: 'monotonic-stack',
      topicId: 'monotonic-stack',
      patternName: 'Monotonic Stack Pattern',
      antiPatternDiagnosis:
        'Detected a stack tracking elements with conditional eviction. This is the optimal monotonic container for next-greater element scans.',
      currentComplexity: 'O(N) Amortized',
      optimizedComplexity: 'O(N)',
      roomSlug: 'pattern-monotonic-stack',
      roomIsLesson: true,
    };
  }

  if (hasFastSlowPointers) {
    return {
      patternId: 'fast-slow-pointers',
      topicId: 'fast-slow-pointers',
      patternName: "Floyd's Tortoise and Hare Cycle Detection",
      antiPatternDiagnosis:
        'Detected pointer progression with asymmetric velocity. This indicates cycle detection or linked list midpoint location.',
      currentComplexity: 'O(N)',
      optimizedComplexity: 'O(N) with O(1) Space',
      roomSlug: 'linked-list-cycle',
    };
  }

  if (hasUnmemoizedRecursion) {
    return {
      patternId: 'dynamic-programming',
      topicId: 'dynamic-programming',
      patternName: 'Dynamic Programming Memoization',
      antiPatternDiagnosis:
        'Detected recursive branching into overlapping subproblems without state caching. Exponential call tree explodes to O(2^N).',
      currentComplexity: 'O(2^N) Exponential',
      optimizedComplexity: 'O(N) Linear Space & Time',
      roomSlug: 'climbing-stairs',
    };
  }

  if (hasBfsQueue) {
    return {
      patternId: 'bfs-graph',
      topicId: 'bfs',
      patternName: 'Breadth-First Search (Level-Order Traversal)',
      antiPatternDiagnosis:
        'Detected FIFO queue iteration with dynamic node expansion. Optimal for shortest-path unweighted graph traversal.',
      currentComplexity: 'O(V + E)',
      optimizedComplexity: 'O(V + E) with O(V) Space',
      roomSlug: 'prep-trees-level-order',
    };
  }

  if (hasNestedLoops) {
    return {
      patternId: 'two-pointers-hash',
      topicId: 'two-pointers',
      patternName: 'Two Pointers / Hash Map Optimization',
      antiPatternDiagnosis:
        'Detected nested iteration performing pairwise element search. This quadratic O(N^2) scan can be reduced to O(N) using a sorted Two Pointer beam or Hash Map complement lookup.',
      currentComplexity: 'O(N^2) Quadratic',
      optimizedComplexity: 'O(N) Linear Time',
      roomSlug: 'two-sum-sorted',
    };
  }

  // Default fallback
  return {
    patternId: 'hash-map-invariant',
    topicId: 'hash-maps',
    patternName: 'Hash Map Complement Invariant',
    antiPatternDiagnosis:
      'Standard iterative scan. For lookups or frequency counting, store previous values in a hash map to achieve O(1) instantaneous access.',
    currentComplexity: 'O(N)',
    optimizedComplexity: 'O(N) Time, O(N) Space',
    roomSlug: 'prep-arrays-two-sum',
  };
}
