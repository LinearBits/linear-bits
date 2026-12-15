/**
 * Shared builder for conceptual practice quizzes (2–5 questions per problem).
 * Easy → Medium → Hard ladder; no promptCode / choice.code snippets.
 */

const GENERIC_DETAILS = new Set([
  'plausible distractor',
  'typical bound here',
  'typical for this pattern',
  'short rationale',
  'wrong approach here',
]);

const BAD_HEADLINE_END =
  /\b(have|has|had|are|is|was|were|been|a|an|the|no|at|on|in|to|for|with|by|from|that|when|where|if|so|as|may|would|could|should|can|will|be|of|and|or|not|its|it|each|all|before|after|into|only|just|also|still|against|over|under|via|per|using|about|then|define|first|next|this|these|those|than|until|while|because|since|during|across|between|among|onto|upon|within|without|through)\s*$/i;

const PATTERN_POOL = [
  'Two pointers',
  'Binary search',
  'Hash map',
  'DFS',
  'BFS',
  'Dynamic programming',
  'Sliding window',
  'Greedy',
  'Stack',
  'Heap / priority queue',
  'Union-find',
  'Backtracking',
  'Sorting',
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

const COMPLEXITY_POOL = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n²)',
  'O(n³)',
  'O(2ⁿ)',
  'O(m·n)',
  'O(m+n)',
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

/** Strip markdown / noise from authored captions before they become labels. */
export function cleanCaption(s) {
  return String(s ?? '')
    .replace(/\$\{[^}]+\}/g, '')
    .replace(/\*\*/g, '')
    .replace(/`+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashSeed(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function seededOrder(items, seed) {
  return items
    .map((item, i) => ({ item, k: Math.imul(seed + i, 2654435761) >>> 0 }))
    .sort((a, b) => a.k - b.k)
    .map(({ item }) => item);
}

function truncateChars(s, max) {
  const t = String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= max) return t;
  const cut = t.lastIndexOf(' ', max - 1);
  return (cut > 8 ? t.slice(0, cut) : t.slice(0, max)).trim();
}

function truncateWords(s, maxWords) {
  const words = String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return words.slice(0, maxWords).join(' ');
}

export function quizLabelIssues(label) {
  const trimmed = String(label ?? '').trim();
  if (trimmed.length > 72) return 'label exceeds 72 chars';
  if (/,\s*—/.test(trimmed)) return 'comma-split before dash';
  // "headline — detail" is one accepted shape, not a requirement.
  const match = trimmed.match(/^(.+?)\s+[—–]\s+(.+)$/);
  const headline = (match ? match[1] : trimmed).trim();
  if (headline.includes('…')) return 'truncated headline';
  if (match) {
    const detail = match[2].trim();
    if (GENERIC_DETAILS.has(detail.toLowerCase())) return `generic detail: ${detail}`;
    if (BAD_HEADLINE_END.test(headline)) return `bad headline end: ${headline}`;
  }
  if (/\w…/.test(trimmed)) return 'mid-word truncation';
  return null;
}

function sanitizeHeadline(s) {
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
  if (BAD_HEADLINE_END.test(h) || !h) {
    h = 'Core problem idea';
  }
  return h;
}

/** Headline key used to detect near-duplicate choices. */
export function choiceHeadlineKey(labelOrHeadline) {
  const raw = String(labelOrHeadline ?? '');
  const match = raw.match(/^(.+?)\s+[—–]\s+(.+)$/);
  return sanitizeHeadline(match ? match[1] : raw)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function mkChoice(headline, detail, correct, extra = {}) {
  let h = sanitizeHeadline(headline).replace(/,/g, '');
  let d = truncateChars(String(detail ?? '').replace(/[,;:]+$/, ''), 28).replace(/,/g, '');
  h = h.replace(/,\s*$/, '');
  let label = `${h} — ${d}`;
  if (label.length > 72) {
    d = truncateChars(d, 72 - h.length - 3).replace(/,/g, '');
    label = `${h} — ${d}`;
  }
  if (label.length > 72) {
    h = truncateChars(h, 72 - d.length - 3).replace(/,/g, '');
    label = `${h} — ${d}`;
  }
  let issue = quizLabelIssues(label);
  if (issue) {
    h = sanitizeHeadline(`${h} step`).replace(/,/g, '');
    label = `${h} — ${d}`;
    issue = quizLabelIssues(label);
  }
  if (issue || /\*\*|`/.test(label)) {
    const safe = correct ? 'Matches this problem' : 'Wrong interpretation';
    label = `${sanitizeHeadline(safe)} — ${d || 'for this problem'}`;
  }
  const out = { label, ...(correct ? { correct: true } : {}) };
  void extra;
  return out;
}

/** Pick distractors that do not collide with the correct answer's sanitized headline. */
function pickDistractors(correct, pool, count, seed) {
  const correctKey = choiceHeadlineKey(correct);
  const seen = new Set([correctKey]);
  const candidates = [];
  for (const v of pool) {
    const raw = String(v ?? '').trim();
    if (!raw) continue;
    const key = choiceHeadlineKey(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    candidates.push(raw);
  }
  return seededOrder(candidates, seed).slice(0, count);
}

function firstSentence(s) {
  const t = cleanCaption(s);
  if (!t) return '';
  const m = t.match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : t).replace(/[.!?]+$/, '').trim();
}

/** Memorize/visual lines that look like code shorthand make weak goal answers. */
function isCodeish(s) {
  const t = String(s ?? '').trim();
  if (!t) return false;
  if (/[?=<>+\-*/%]{2,}|\+\+|--|:=|!=|<=|>=/.test(t)) return true;
  if (/\b(return|func|var|let|const|if|for|while)\b/i.test(t)) return true;
  if (/[{};]|->/.test(t)) return true;
  if (t.length < 18 && /[()[\]]/.test(t)) return true;
  return false;
}

function patternFromTitle(title, id) {
  const blob = `${title} ${id}`.toLowerCase();
  if (/bubble|insertion|selection|merge.?sort|quick.?sort|heap.?sort|\bsort\b/.test(blob)) {
    return 'Sorting';
  }
  if (/two.?sum|two.?pointer/.test(blob)) return 'Two pointers';
  if (/binary.?search|rotated/.test(blob)) return 'Binary search';
  if (/sliding|window|substring/.test(blob)) return 'Sliding window';
  if (/dfs|backtrack|permute|combin/.test(blob)) return 'DFS';
  if (/bfs|level.?order|shortest.?path/.test(blob)) return 'BFS';
  if (/dp|dynamic|climb|knapsack|coin/.test(blob)) return 'Dynamic programming';
  if (/trie|prefix.?tree/.test(blob)) return 'Trie';
  if (/heap|priority/.test(blob)) return 'Heap / priority queue';
  if (/union|disjoint/.test(blob)) return 'Union-find';
  if (/stack|paren|calculator/.test(blob)) return 'Stack';
  if (/hash|anagram|two.?sum/.test(blob)) return 'Hash map';
  return '';
}

function tagToPattern(tags) {
  if (!Array.isArray(tags) || !tags.length) return '';
  const joined = tags.map(cleanCaption).filter(Boolean);
  if (!joined.length) return '';
  const specific = joined.find((t) =>
    /two.?pointer|sliding|window|binary|hash|dfs|bfs|dp|dynamic|greedy|stack|heap|union|backtrack|priority|sort/i.test(
      t,
    ),
  );
  if (specific) {
    const normalized = specific.replace(/-/g, ' ');
    if (/^sort/i.test(normalized)) return 'Sorting';
    return sanitizeHeadline(truncateWords(normalized, 5));
  }
  const hit = joined.find((t) => /pointer|search|graph|tree|matrix/i.test(t));
  if (!hit) return '';
  const key = hit.replace(/-/g, ' ').toLowerCase();
  if (WEAK_PATTERNS.has(key)) return '';
  return sanitizeHeadline(truncateWords(hit.replace(/-/g, ' '), 5));
}

function resolvePattern(meta, title) {
  const authored = cleanCaption(meta.pattern);
  if (authored && !WEAK_PATTERNS.has(authored.toLowerCase())) {
    if (/^sort/i.test(authored)) return 'Sorting';
    return authored;
  }
  return (
    tagToPattern(meta.tags) ||
    patternFromTitle(title, meta.id || '') ||
    (authored && !WEAK_PATTERNS.has(authored.toLowerCase()) ? authored : '') ||
    'Algorithmic pattern'
  );
}

function pitfallForPattern(pattern, seed) {
  const p = (pattern || '').toLowerCase();
  const specific = [];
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
  const pool = [...specific, ...PITFALL_POOL];
  return seededOrder(pool, seed)[0] || PITFALL_POOL[0];
}

/**
 * @param {object} meta
 * @param {string} meta.id
 * @param {string} meta.title
 * @param {string} [meta.pattern]
 * @param {string} [meta.visual]
 * @param {string} [meta.memorize]
 * @param {string} [meta.summary]
 * @param {string[]} [meta.tags]
 * @param {string} [meta.time]
 * @param {string} [meta.space]
 * @param {string[]} [meta.patternPool]
 * @param {Array<{time?:string, space?:string}>} [meta.peers]
 */
export function buildProblemQuiz(meta) {
  const seed = hashSeed(meta.id || meta.title || 'quiz');
  const title = cleanCaption(meta.title) || titleFromId(meta.id);
  const patternClean = resolvePattern(meta, title);
  const visualClean = cleanCaption(meta.visual);
  const memorizeClean = cleanCaption(meta.memorize);
  const summaryClean = cleanCaption(meta.summary);
  const coreRaw =
    memorizeClean || visualClean || firstSentence(summaryClean) || `Solve ${title} correctly`;
  const coreMove = sanitizeHeadline(truncateWords(coreRaw, 7));

  // Prefer prose summary for goals; avoid code-ish memorize/visual as the goal answer.
  let goalRaw = firstSentence(summaryClean);
  if (!goalRaw || isCodeish(goalRaw)) {
    const fromVisual = !isCodeish(visualClean) ? firstSentence(visualClean) : '';
    goalRaw = fromVisual || `Solve ${title} correctly`;
  }
  const goal = sanitizeHeadline(truncateWords(goalRaw, 8));
  const time = cleanCaption(meta.time);
  const space = cleanCaption(meta.space) || 'O(1)';

  const patternPool = (
    meta.patternPool?.length ? meta.patternPool.map(cleanCaption) : PATTERN_POOL
  ).filter(Boolean);

  /** @type {Array<{id:string, difficulty:'Easy'|'Medium'|'Hard', prompt:string, choices:any[], explain:string}>} */
  const bank = [];

  // Easy — approach / pattern
  {
    const distractors = pickDistractors(
      patternClean,
      [...patternPool, ...PATTERN_POOL],
      3,
      seed + 1,
    );
    while (distractors.length < 3) distractors.push(`Alternate pattern ${distractors.length + 1}`);
    bank.push({
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: `Which approach fits "${title}"?`,
      choices: seededOrder(
        [
          mkChoice(patternClean, 'fits this problem', true),
          ...distractors.map((d) => mkChoice(d, 'different approach', false)),
        ],
        seed + 2,
      ),
      explain: visualClean || memorizeClean || summaryClean || patternClean,
    });
  }

  // Easy — goal / what the problem asks
  {
    const distractors = pickDistractors(goal, GOAL_DISTRACTORS, 3, seed + 3);
    while (distractors.length < 3) distractors.push(`Unrelated goal ${distractors.length + 1}`);
    bank.push({
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: `What is "${title}" primarily asking you to do?`,
      choices: seededOrder(
        [
          mkChoice(goal, 'matches the problem goal', true),
          ...distractors.map((d) => mkChoice(d, 'different problem goal', false)),
        ],
        seed + 4,
      ),
      explain: summaryClean || visualClean || memorizeClean || goal,
    });
  }

  // Medium — core move to lock in
  {
    const distractors = pickDistractors(coreMove, CORE_DISTRACTORS, 3, seed + 5);
    while (distractors.length < 3) distractors.push(`Wrong core move ${distractors.length + 1}`);
    bank.push({
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: `What should you lock in as the core move for "${title}"?`,
      choices: seededOrder(
        [
          mkChoice(coreMove, 'core recall line', true),
          ...distractors.map((d) => mkChoice(d, 'not the core move', false)),
        ],
        seed + 6,
      ),
      explain: memorizeClean || visualClean || summaryClean || coreMove,
    });
  }

  // Medium — edge / invariant from visual when distinct from core
  if (
    visualClean &&
    !isCodeish(visualClean) &&
    sanitizeHeadline(truncateWords(visualClean, 7)) !== coreMove
  ) {
    const edge = sanitizeHeadline(truncateWords(visualClean, 7));
    const distractors = pickDistractors(
      edge,
      [
        'Ignore empty inputs entirely',
        'Assume the array is always sorted',
        'Treat duplicates as unique keys',
        ...CORE_DISTRACTORS,
      ],
      3,
      seed + 7,
    );
    while (distractors.length < 3) distractors.push(`Wrong invariant ${distractors.length + 1}`);
    bank.push({
      id: 'medium-edge',
      difficulty: 'Medium',
      prompt: `Which invariant or edge detail matters most while solving "${title}"?`,
      choices: seededOrder(
        [
          mkChoice(edge, 'keep this invariant', true),
          ...distractors.map((d) => mkChoice(d, 'not the key detail', false)),
        ],
        seed + 8,
      ),
      explain: visualClean,
    });
  }

  // Hard — complexity
  if (time) {
    const correct = `${time} time, ${space} space`;
    const peerPool = (meta.peers ?? []).map(
      (p) => `${p.time || 'O(n)'} time, ${p.space || 'O(1)'} space`,
    );
    const pool = [
      ...new Set([...peerPool, ...COMPLEXITY_POOL.map((t) => `${t} time, O(n) space`)]),
    ];
    const distractors = pickDistractors(correct, pool, 3, seed + 9);
    while (distractors.length < 3) distractors.push('O(n²) time, O(n) space');
    bank.push({
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: `What are the time and space complexities for the standard solution to "${title}"?`,
      choices: seededOrder(
        [
          mkChoice(correct, 'standard bounds here', true),
          ...distractors.map((d) => mkChoice(d, 'wrong order of growth', false)),
        ],
        seed + 10,
      ),
      explain: [time, space, memorizeClean].filter(Boolean).join('. '),
    });
  }

  // Hard — common pitfall
  {
    const pitfall = sanitizeHeadline(truncateWords(pitfallForPattern(patternClean, seed + 11), 8));
    const distractors = pickDistractors(pitfall, PITFALL_POOL, 3, seed + 12);
    while (distractors.length < 3) distractors.push(`Unrelated pitfall ${distractors.length + 1}`);
    bank.push({
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: `Which pitfall most often breaks a solution to "${title}"?`,
      choices: seededOrder(
        [
          mkChoice(pitfall, 'common failure mode', true),
          ...distractors.map((d) => mkChoice(d, 'less relevant here', false)),
        ],
        seed + 13,
      ),
      explain: visualClean || memorizeClean || `Watch for: ${pitfall}.`,
    });
  }

  const easy = bank.filter((q) => q.difficulty === 'Easy');
  const medium = bank.filter((q) => q.difficulty === 'Medium');
  const hard = bank.filter((q) => q.difficulty === 'Hard');

  const picked = [];
  if (easy[0]) picked.push(easy[0]);
  if (medium[0]) picked.push(medium[0]);
  if (easy[1] && picked.length < 5) picked.push(easy[1]);
  if (hard[0] && picked.length < 5) picked.push(hard[0]);
  if (medium[1] && picked.length < 5) picked.push(medium[1]);
  if (hard[1] && picked.length < 5) picked.push(hard[1]);

  while (picked.length < 2 && bank.length > picked.length) {
    const next = bank.find((q) => !picked.includes(q));
    if (!next) break;
    picked.push(next);
  }

  const tierRank = { Easy: 0, Medium: 1, Hard: 2 };
  picked.sort((a, b) => tierRank[a.difficulty] - tierRank[b.difficulty]);

  return picked.slice(0, 5);
}

/** Pretty title from a kebab plugin id. */
export function titleFromId(id) {
  return String(id || '')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function validateQuiz(entryId, quiz) {
  const issues = [];
  if (!Array.isArray(quiz) || quiz.length < 2 || quiz.length > 5) {
    issues.push(`${entryId}: expected 2–5 questions, got ${quiz?.length ?? 0}`);
  }
  const diffs = new Set();
  for (const q of quiz ?? []) {
    if (!q.prompt?.trim()) issues.push(`${entryId} · ${q.id}: missing prompt`);
    if (!q.explain?.trim()) issues.push(`${entryId} · ${q.id}: missing explain`);
    if (!q.difficulty || !['Easy', 'Medium', 'Hard'].includes(q.difficulty)) {
      issues.push(`${entryId} · ${q.id}: missing Easy|Medium|Hard difficulty`);
    } else {
      diffs.add(q.difficulty);
    }
    if (q.promptCode?.trim()) {
      issues.push(`${entryId} · ${q.id}: promptCode not allowed on conceptual quiz`);
    }
    if (q.language) {
      issues.push(`${entryId} · ${q.id}: language not allowed on conceptual quiz`);
    }
    const correct = (q.choices ?? []).filter((c) => c.correct);
    if (correct.length !== 1) {
      issues.push(`${entryId} · ${q.id}: expected 1 correct, got ${correct.length}`);
    }
    const headlines = new Set();
    for (const c of q.choices ?? []) {
      const issue = quizLabelIssues(c.label);
      if (issue) issues.push(`${entryId} · ${q.id}: ${c.label} (${issue})`);
      if (/\*\*|`/.test(c.label)) {
        issues.push(`${entryId} · ${q.id}: markdown leaked into label`);
      }
      if (c.code?.trim()) {
        issues.push(`${entryId} · ${q.id}: choice.code not allowed on conceptual quiz`);
      }
      const key = choiceHeadlineKey(c.label);
      if (key) {
        if (headlines.has(key)) {
          issues.push(`${entryId} · ${q.id}: duplicate choice headline "${key}"`);
        }
        headlines.add(key);
      }
    }
  }
  if (quiz?.length >= 2 && (!diffs.has('Easy') || !diffs.has('Medium'))) {
    issues.push(`${entryId}: quiz must include Easy and Medium tiers`);
  }
  return issues;
}

/** Serialize a quiz array to TypeScript literal syntax. */
export function serializeQuiz(quiz, indent = 0) {
  const pad = (n) => '  '.repeat(n);
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

  const str = (s) => {
    const v = String(s ?? '');
    if (v.includes('\n') || v.includes("'") || v.includes('"')) {
      return `\`${esc(v)}\``;
    }
    return JSON.stringify(v);
  };

  const lines = [`${pad(indent)}[`];
  for (const q of quiz) {
    lines.push(`${pad(indent + 1)}{`);
    lines.push(`${pad(indent + 2)}id: ${str(q.id)},`);
    if (q.difficulty) lines.push(`${pad(indent + 2)}difficulty: ${str(q.difficulty)},`);
    lines.push(`${pad(indent + 2)}prompt: ${str(q.prompt)},`);
    lines.push(`${pad(indent + 2)}choices: [`);
    for (const c of q.choices) {
      lines.push(`${pad(indent + 3)}{`);
      lines.push(`${pad(indent + 4)}label: ${str(c.label)},`);
      if (c.correct) lines.push(`${pad(indent + 4)}correct: true,`);
      lines.push(`${pad(indent + 3)}},`);
    }
    lines.push(`${pad(indent + 2)}],`);
    lines.push(`${pad(indent + 2)}explain: ${str(q.explain)},`);
    lines.push(`${pad(indent + 1)}},`);
  }
  lines.push(`${pad(indent)}]`);
  return lines.join('\n');
}
