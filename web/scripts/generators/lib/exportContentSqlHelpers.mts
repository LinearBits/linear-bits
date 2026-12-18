/**
 * Shared types, text normalizers, course grouping, and SQL literal helpers
 * for `export-content-sql.mts`.
 */

export function cleanText(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactStrings(values: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values ?? []) {
    const next = cleanText(value).toLowerCase();
    if (!next || seen.has(next)) continue;
    seen.add(next);
    out.push(next);
  }
  return out;
}

function compactText(values: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values ?? []) {
    const next = cleanText(value);
    const key = next.toLowerCase();
    if (!next || seen.has(key)) continue;
    seen.add(key);
    out.push(next);
  }
  return out;
}

const SOLUTION_LANGUAGES = new Set([
  'go',
  'python',
  'java',
  'typescript',
  'javascript',
  'cpp',
  'rust',
  'sql',
]);
const SOLUTION_LANGUAGE_ALIASES: Record<string, string> = {
  py: 'python',
  python3: 'python',
  js: 'javascript',
  ts: 'typescript',
};
const SOLUTION_LANGUAGE_EXTENSIONS: Record<string, string> = {
  '.py': 'python',
  '.java': 'java',
  '.ts': 'typescript',
  '.js': 'javascript',
  '.sql': 'sql',
};

export function solutionLanguage(language: string | undefined, file: string): string {
  const explicit = cleanText(language).toLowerCase();
  const inferred = Object.entries(SOLUTION_LANGUAGE_EXTENSIONS).find(([extension]) =>
    file.endsWith(extension),
  )?.[1];
  const resolved = (SOLUTION_LANGUAGE_ALIASES[explicit] ?? explicit) || inferred || 'go';
  if (!SOLUTION_LANGUAGES.has(resolved))
    throw new Error(`Unsupported solution language: ${resolved}`);
  return resolved;
}

type Family = 'DataStructures' | 'Algorithms' | 'Design' | 'Go' | 'Java' | 'Python' | 'Other';

/** Course id -> curriculum family, for the browse/atlas grouping. */
const FAMILY: Record<string, Family> = {
  arrays: 'DataStructures',
  strings: 'DataStructures',
  'hash-maps': 'DataStructures',
  trees: 'DataStructures',
  heaps: 'DataStructures',
  'linked-lists': 'DataStructures',
  'stacks-queues': 'DataStructures',
  tries: 'DataStructures',
  matrices: 'DataStructures',
  database: 'Other',
  backtracking: 'Algorithms',
  graphs: 'Algorithms',
  'binary-search': 'Algorithms',
  'dynamic-programming': 'Algorithms',
  greedy: 'Algorithms',
  'sliding-window': 'Algorithms',
  sorting: 'Algorithms',
  intervals: 'Algorithms',
  'prefix-sum': 'Algorithms',
  math: 'Algorithms',
  design: 'Design',
  'streams-io': 'Design',
  'golang-tiny': 'Go',
  'java-micro-coding': 'Java',
  'python-micro-coding': 'Python',
  'algorithm-patterns': 'Algorithms',
};

export const familyOf = (id: string): Family =>
  FAMILY[id] ?? (id.startsWith('prep-') ? 'DataStructures' : 'Other');

const PREP_ONLY_COURSES = new Set([
  'strings',
  'hash-maps',
  'stacks-queues',
  'tries',
  'matrices',
  'database',
  'sliding-window',
  'sorting',
  'intervals',
  'prefix-sum',
  'math',
  'design',
  'streams-io',
]);

export const groupOf = (id: string): string => (PREP_ONLY_COURSES.has(id) ? 'prep' : 'curated');

// ---- SQL literal helpers (standard single-quote escaping; safe for any text) ----
export const q = (v: string | null | undefined): string =>
  v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
export const num = (n: number | null | undefined): string =>
  typeof n === 'number' && Number.isFinite(n) ? String(Math.trunc(n)) : 'null';
export const bool = (b: boolean): string => (b ? 'true' : 'false');
export const idArr = (a: string[]): string =>
  compactStrings(a).length
    ? `array[${compactStrings(a).map(q).join(',')}]::text[]`
    : `'{}'::text[]`;
export const textArr = (a: string[]): string =>
  compactText(a).length ? `array[${compactText(a).map(q).join(',')}]::text[]` : `'{}'::text[]`;
export const jsonb = (v: unknown): string => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;

export interface SolRow {
  problemId: string;
  lang: string;
  file: string;
  code: string;
  primary: boolean;
  sort: number;
  approachId: string | null;
  approachLabel: string | null;
}

export interface QRow {
  id: string;
  problemId: string;
  prompt: string;
  explain: string | null;
  sort: number;
  difficulty: string | null;
}

export interface ChoiceRow {
  id: string;
  questionId: string;
  label: string;
  correct: boolean;
  sort: number;
}

export interface ItemRow {
  id: string;
  courseId: string;
  topicId: string;
  problemId: string | null;
  kind: string;
  title: string | null;
  summary: string | null;
  difficulty: string | null;
  estimatedMinutes: number | null;
  prereqs: string[];
  curriculumRole: string;
  requiredForCompletion: boolean;
  skillIds: string[];
  learningObjectives: string[];
  contentVersion: string;
  passPct: number | null;
  lessonBody: unknown;
  sort: number;
}
