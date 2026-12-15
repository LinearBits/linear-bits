import type { QuizQuestion } from '@linear-anim/runtime';
import { COMPLEXITY_POOL } from '../quiz/quiz';
import type { PrepProblem } from './prepTypes';
import { PREP_DATA } from './prepManifest';

/** Fallback distractors when a topic has too few distinct patterns. */
const PATTERN_POOL = [
  'Two pointers',
  'Sliding window',
  'Hash map',
  'Binary search',
  'DFS',
  'BFS',
  'Dynamic programming',
  'Greedy',
  'Stack',
  'Heap / priority queue',
  'Union-find',
  'Backtracking',
  'Sorting',
];

const CORE_DISTRACTORS = [
  'Sort then binary search always',
  'Brute force every pair',
  'Recurse without a base case',
  'Scan every subset exhaustively',
  'Precompute the full answer table',
  'Allocate the final answer first',
];

const GOAL_DISTRACTORS = [
  'Sort the input for free side effects',
  'Count every substring length',
  'Rebuild the graph from scratch',
  'Remove all duplicates in place',
  'Find the median of two arrays',
  'Serialize the tree into a string',
];

const PITFALL_POOL = [
  'Off-by-one bounds on the loop',
  'Forgetting an empty or single-element input',
  'Mutating shared state across iterations',
  'Using the wrong comparison when ties appear',
  'Ignoring duplicate values in the input',
  'Returning early before the full scan finishes',
  'Mixing up inclusive vs exclusive ranges',
  'Leaking O(n) extra memory unnecessarily',
];

const WEAK_PATTERNS = new Set([
  'array',
  'arrays',
  'string',
  'strings',
  'tree',
  'trees',
  'graph',
  'graphs',
  'matrix',
  'matrices',
  'this problem pattern',
]);

function hashSeed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function seededOrder<T>(items: T[], seed: number): T[] {
  return items
    .map((item, i) => ({ item, k: Math.imul(seed + i, 2654435761) >>> 0 }))
    .sort((a, b) => a.k - b.k)
    .map(({ item }) => item);
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}

function cleanCaption(s: string): string {
  return String(s ?? '')
    .replace(/\$\{[^}]+\}/g, '')
    .replace(/\*\*/g, '')
    .replace(/`+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateChars(s: string, max: number): string {
  const t = cleanCaption(s);
  if (t.length <= max) return t;
  const cut = t.lastIndexOf(' ', max - 1);
  return (cut > 8 ? t.slice(0, cut) : t.slice(0, max)).trim();
}

function truncateWords(s: string, maxWords: number): string {
  const words = cleanCaption(s).split(' ').filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return words.slice(0, maxWords).join(' ');
}

const BAD_HEADLINE_END =
  /\b(have|has|had|are|is|was|were|been|a|an|the|no|at|on|in|to|for|with|by|from|that|when|where|if|so|as|may|would|could|should|can|will|be|of|and|or|not|its|it|each|all|before|after|into|only|just|also|still|against|over|under|via|per|using|about|then|define|first|next|this|these|those|than|until|while|because|since|during|across|between|among|onto|upon|within|without|through)\s*$/i;

function sanitizeHeadline(s: string): string {
  let h = cleanCaption(s)
    .replace(/…/g, '')
    .replace(/[./\\<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (h) h = h.charAt(0).toUpperCase() + h.slice(1);
  h = truncateChars(h, 42);
  for (let i = 0; i < 10 && BAD_HEADLINE_END.test(h); i++) {
    const words = h.split(' ').filter(Boolean);
    if (words.length <= 2) break;
    h = words.slice(0, -1).join(' ');
  }
  if (BAD_HEADLINE_END.test(h) || !h) h = 'Core problem idea';
  return h;
}

function choiceHeadlineKey(labelOrHeadline: string): string {
  const raw = String(labelOrHeadline ?? '');
  const match = raw.match(/^(.+?)\s+[—–]\s+(.+)$/);
  return sanitizeHeadline(match ? match[1]! : raw)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function pickDistractors(correct: string, pool: string[], count: number, seed: number): string[] {
  const correctKey = choiceHeadlineKey(correct);
  const seen = new Set([correctKey]);
  const candidates: string[] = [];
  for (const v of uniqueNonEmpty(pool)) {
    const key = choiceHeadlineKey(v);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    candidates.push(v);
  }
  return seededOrder(candidates, seed).slice(0, count);
}

function isCodeish(s: string): boolean {
  const t = String(s ?? '').trim();
  if (!t) return false;
  if (/[?=<>+\-*/%]{2,}|\+\+|--|:=|!=|<=|>=/.test(t)) return true;
  if (/\b(return|func|var|let|const|if|for|while)\b/i.test(t)) return true;
  if (/[{};]|->/.test(t)) return true;
  if (t.length < 18 && /[()[\]]/.test(t)) return true;
  return false;
}

function mkChoice(
  headline: string,
  detail: string,
  correct: boolean,
): { label: string; correct?: boolean } {
  let h = sanitizeHeadline(headline).replace(/,/g, '');
  let d = truncateChars(detail.replace(/[,;:]+$/, ''), 28).replace(/,/g, '');
  let label = `${h} — ${d}`;
  if (label.length > 72) {
    d = truncateChars(d, Math.max(8, 72 - h.length - 3));
    label = `${h} — ${d}`;
  }
  if (label.length > 72) {
    h = truncateChars(h, Math.max(8, 72 - d.length - 3));
    label = `${h} — ${d}`;
  }
  if (/,/.test(h) || /\*\*|`/.test(label)) {
    h = sanitizeHeadline(correct ? 'Matches this problem' : 'Wrong interpretation');
    label = `${h} — ${d || 'for this problem'}`;
  }
  return correct ? { label, correct: true } : { label };
}

function resolvePattern(pattern: string, title: string, id: string): string {
  const authored = pattern.trim();
  if (authored && !WEAK_PATTERNS.has(authored.toLowerCase())) {
    if (/^sort/i.test(authored)) return 'Sorting';
    return authored;
  }
  const blob = `${title} ${id}`.toLowerCase();
  if (/bubble|insertion|selection|merge.?sort|quick.?sort|heap.?sort|\bsort\b/.test(blob)) {
    return 'Sorting';
  }
  return authored || 'Algorithmic pattern';
}

function pitfallForPattern(pattern: string, seed: number): string {
  const p = pattern.toLowerCase();
  const specific: string[] = [];
  if (/two.?pointer|pointer/.test(p)) specific.push('Moving the wrong pointer after a compare');
  if (/sliding|window/.test(p)) specific.push('Forgetting to shrink the window when invalid');
  if (/binary/.test(p)) specific.push('Updating lo/hi with the wrong mid side');
  if (/hash|map/.test(p)) specific.push('Looking up before inserting the current index');
  if (/dfs|backtrack/.test(p)) specific.push('Forgetting to undo a choice when backtracking');
  if (/bfs/.test(p)) specific.push('Skipping the visited mark before enqueue');
  if (/dp|dynamic/.test(p)) specific.push('Using the wrong recurrence transition');
  if (/greedy/.test(p)) specific.push('Picking a locally better choice that fails globally');
  if (/heap|priority/.test(p)) specific.push('Comparing the wrong end of the heap');
  if (/sort/.test(p)) specific.push('Picking the wrong pivot or merge boundary');
  return seededOrder([...specific, ...PITFALL_POOL], seed)[0] ?? PITFALL_POOL[0]!;
}

/**
 * Conceptual Easy/Medium/Hard fallback MCQs from prep manifest metadata when a
 * simulator ships no practice quiz. Never emits code snippets.
 */
export function defaultPrepQuiz(
  p: PrepProblem,
  siblings: PrepProblem[] = PREP_DATA,
): QuizQuestion[] {
  const seed = hashSeed(p.id);
  const topicPeers = siblings.filter((s) => s.topic === p.topic && s.id !== p.id);
  const coursePeers = siblings.filter((s) => s.course === p.course && s.id !== p.id);

  const pattern = resolvePattern(p.pattern, p.title, p.id);
  const coreRaw = (p.memorize || p.visual || `Solve ${p.title} correctly`).trim();
  const coreMove = sanitizeHeadline(truncateWords(coreRaw, 7));
  let goalRaw = !isCodeish(p.visual || '') ? (p.visual || '').trim() : '';
  if (!goalRaw || isCodeish(goalRaw)) goalRaw = `Solve ${p.title} correctly`;
  const goal = sanitizeHeadline(truncateWords(goalRaw, 8));
  const space = p.space?.trim() || 'O(1)';

  const patternPool = uniqueNonEmpty([
    ...topicPeers.map((s) => s.pattern),
    ...coursePeers.map((s) => s.pattern),
    ...PATTERN_POOL,
  ]);

  const bank: QuizQuestion[] = [];

  {
    const distractors = pickDistractors(pattern, patternPool, 3, seed);
    while (distractors.length < 3) distractors.push(`Alternate pattern ${distractors.length + 1}`);
    bank.push({
      id: `${p.id}:easy-pattern`,
      difficulty: 'Easy',
      prompt: `Which approach fits “${p.title}”?`,
      choices: seededOrder(
        [
          mkChoice(pattern, 'fits this problem', true),
          ...distractors.map((d) => mkChoice(d, 'different approach', false)),
        ],
        seed + 1,
      ),
      explain: p.visual || pattern,
    });
  }

  {
    const distractors = pickDistractors(goal, GOAL_DISTRACTORS, 3, seed + 2);
    while (distractors.length < 3) distractors.push(`Unrelated goal ${distractors.length + 1}`);
    bank.push({
      id: `${p.id}:easy-goal`,
      difficulty: 'Easy',
      prompt: `What is “${p.title}” primarily asking you to do?`,
      choices: seededOrder(
        [
          mkChoice(goal, 'matches the problem goal', true),
          ...distractors.map((d) => mkChoice(d, 'different problem goal', false)),
        ],
        seed + 3,
      ),
      explain: p.visual || p.memorize || goal,
    });
  }

  {
    const distractors = pickDistractors(coreMove, CORE_DISTRACTORS, 3, seed + 4);
    while (distractors.length < 3) distractors.push(`Wrong core move ${distractors.length + 1}`);
    bank.push({
      id: `${p.id}:medium-core`,
      difficulty: 'Medium',
      prompt: `What should you lock in as the core move for “${p.title}”?`,
      choices: seededOrder(
        [
          mkChoice(coreMove, 'core recall line', true),
          ...distractors.map((d) => mkChoice(d, 'not the core move', false)),
        ],
        seed + 5,
      ),
      explain: p.memorize || p.visual || coreMove,
    });
  }

  if (p.time?.trim()) {
    const correct = `${p.time} time, ${space} space`;
    const timePool = uniqueNonEmpty([
      ...topicPeers.map((s) => `${s.time} time, ${s.space || 'O(1)'} space`),
      ...COMPLEXITY_POOL.map((t) => `${t} time, O(n) space`),
    ]);
    const distractors = pickDistractors(correct, timePool, 3, seed + 6);
    while (distractors.length < 3) distractors.push('O(n²) time, O(n) space');
    bank.push({
      id: `${p.id}:hard-complexity`,
      difficulty: 'Hard',
      prompt: `What are the time and space complexities for the standard solution to “${p.title}”?`,
      choices: seededOrder(
        [
          mkChoice(correct, 'standard bounds here', true),
          ...distractors.map((d) => mkChoice(d, 'wrong order of growth', false)),
        ],
        seed + 7,
      ),
      explain: p.visual || `${p.time} time, ${space} space.`,
    });
  }

  {
    const pitfall = sanitizeHeadline(truncateWords(pitfallForPattern(pattern, seed + 8), 8));
    const distractors = pickDistractors(pitfall, PITFALL_POOL, 3, seed + 9);
    while (distractors.length < 3) distractors.push(`Unrelated pitfall ${distractors.length + 1}`);
    bank.push({
      id: `${p.id}:hard-pitfall`,
      difficulty: 'Hard',
      prompt: `Which pitfall most often breaks a solution to “${p.title}”?`,
      choices: seededOrder(
        [
          mkChoice(pitfall, 'common failure mode', true),
          ...distractors.map((d) => mkChoice(d, 'less relevant here', false)),
        ],
        seed + 10,
      ),
      explain: p.visual || p.memorize || `Watch for: ${pitfall}.`,
    });
  }

  const easy = bank.filter((q) => q.difficulty === 'Easy');
  const medium = bank.filter((q) => q.difficulty === 'Medium');
  const hard = bank.filter((q) => q.difficulty === 'Hard');
  const picked: QuizQuestion[] = [];
  if (easy[0]) picked.push(easy[0]);
  if (medium[0]) picked.push(medium[0]);
  if (easy[1] && picked.length < 5) picked.push(easy[1]);
  if (hard[0] && picked.length < 5) picked.push(hard[0]);
  if (hard[1] && picked.length < 5) picked.push(hard[1]);

  const tierRank = { Easy: 0, Medium: 1, Hard: 2 } as const;
  picked.sort(
    (a, b) =>
      (tierRank[a.difficulty ?? 'Medium'] ?? 1) - (tierRank[b.difficulty ?? 'Medium'] ?? 1),
  );
  return picked.slice(0, 5);
}
