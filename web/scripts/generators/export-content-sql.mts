/**
 * Bootstrap-only exporter: frontend learning catalog → SQL seed for empty DBs.
 *
 *   Run:   `npm run export-content-sql`   -> writes backend/db/seeds/content_seed.sql
 *   Check: `npm run check-content-sql`    -> fails (exit 1) if the seed is stale
 *
 * Postgres is the runtime source of truth. This seed ONLY bootstraps empty
 * databases and safely reconciles missing learning metadata on populated ones.
 * It preserves admin-managed content, publishing state, and non-empty educator
 * metadata. Exact old-source digests permit reviewed code corrections.
 * Ongoing edits happen via the admin CRUD API (/admin).
 *
 * Offline / PWA fallback is generated separately from the live DB/API:
 *   `npm run pull-content-snapshot`  (see scripts/generators/pull-content-snapshot.mts)
 *
 * Apply with:
 *   psql "$DATABASE_URL" -f backend/db/seeds/content_seed.sql  (or `make content-seed`)
 * Runtime RUN_CONTENT_SEED and migrate-db.sh apply it idempotently.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { emit, parseArgs } from '../lib/generated.mjs';
import { assertContentSiblingsPinned } from '../../../scripts/lib/siblingPins.mjs';
import { retiredBuiltInItems, retiredItemsStatement } from './contentSeedRetiredItems.mjs';
import {
  PRIMARY_SOLUTION_SPACE_COMPLEXITY_OVERRIDES,
  SOLUTION_METHOD_GUIDES,
} from './solutionMethodGuides.mts';
import {
  NOTEBOOK_LESSON_AUTHORING_BOOK,
  NOTEBOOK_LESSON_AUTHORING_CONTENT,
} from '@/surfaces/learning/learn/studio/notebook/notebookLessonAuthoringContent.testSupport';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import { LEGACY_ITEM_ALIASES } from '@/content/catalog';
import { FOUNDATION_ITEM_ALIASES } from '@/lib/_generated/catalogBoot';
import { getCheckpoint } from '@/content/checkpoints';
import { canonicalProblemDifficulty } from '@/content/difficultyMeta';
import { getLesson } from '@/content/lessons';
import { getAllStoryRegions, getProblemStory } from '@/content/story/worlds';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import problemVariants from '../../../packages/anim-animations/problemVariants.json';
import { loadRunnerCompatibilityPlugins } from '../runnerCompatibilityCorpus.mts';

assertContentSiblingsPinned('export-content-sql');

const prepComplexity = new Map(
  PREP_DATA.map((p) => [p.id, { time: p.time ?? null, space: p.space ?? null }]),
);

function cleanText(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactStrings(values: readonly string[] | null | undefined): string[] {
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

function solutionLanguage(language: string | undefined, file: string): string {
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

const familyOf = (id: string): Family =>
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

const groupOf = (id: string): string => (PREP_ONLY_COURSES.has(id) ? 'prep' : 'curated');

// ---- SQL literal helpers (standard single-quote escaping; safe for any text) ----
const q = (v: string | null | undefined): string =>
  v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
const num = (n: number | null | undefined): string =>
  typeof n === 'number' && Number.isFinite(n) ? String(Math.trunc(n)) : 'null';
const bool = (b: boolean): string => (b ? 'true' : 'false');
const idArr = (a: string[]): string =>
  compactStrings(a).length
    ? `array[${compactStrings(a).map(q).join(',')}]::text[]`
    : `'{}'::text[]`;
const textArr = (a: string[]): string =>
  compactText(a).length ? `array[${compactText(a).map(q).join(',')}]::text[]` : `'{}'::text[]`;
const jsonb = (v: unknown): string => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
// External source URLs are not product content; retain only product-owned URLs during reconciliation.
const EXTERNAL_SOURCE_URL_PATTERN = "'^https?://'";
const OWN_SOURCE_URL_PATTERN = "'^https?://(linearpad\\.linearbits\\.com|linearbits\\.com)(/|$)'";

// ---- Collect problems from every plugin group (first registration wins) ----
// The simulator-backed corpus: a prep simulator's own quiz replaces the sync
// scene plugin's fallback quiz, and the seed must carry what learners see.
const plugins = await loadRunnerCompatibilityPlugins();

interface SolRow {
  problemId: string;
  lang: string;
  file: string;
  code: string;
  primary: boolean;
  sort: number;
  approachId: string | null;
  approachLabel: string | null;
}
interface QRow {
  id: string;
  problemId: string;
  prompt: string;
  explain: string | null;
  sort: number;
  difficulty: string | null;
}
interface ChoiceRow {
  id: string;
  questionId: string;
  label: string;
  correct: boolean;
  sort: number;
}

const problemRows: {
  id: string;
  title: string;
  difficulty: string;
  summary: string | null;
  source: string | null;
  narrative: string | null;
  region: string | null;
  timeComplexity: string | null;
  spaceComplexity: string | null;
}[] = [];
const solRows: SolRow[] = [];
const quizQRows: QRow[] = [];
const choiceRows: ChoiceRow[] = [];
const tagSet = new Set<string>();
const problemTagRows: { problemId: string; tagId: string }[] = [];
const problemIds = new Set<string>();
const problemTagIds = new Set<string>();

for (const p of plugins) {
  const m = p.meta;
  const problemId = cleanText(m.id);
  if (!problemId || problemIds.has(problemId)) continue; // dedupe, mirroring the registry
  problemIds.add(problemId);

  const cx = prepComplexity.get(problemId);
  const story =
    getProblemStory(problemId) ?? getProblemStory(LEGACY_ITEM_ALIASES[problemId] ?? problemId);
  const metaTime = cleanText(m.timeComplexity) || null;
  const metaSpace = cleanText(m.spaceComplexity) || null;
  problemRows.push({
    id: problemId,
    title: cleanText(m.title) || problemId,
    difficulty: canonicalProblemDifficulty({ id: problemId }, m.difficulty) ?? 'Medium',
    summary: cleanText(m.summary) || null,
    source: cleanText(m.source) || null,
    narrative: story?.narrative ?? null,
    region: story?.regionId ?? null,
    timeComplexity: metaTime ?? cx?.time ?? null,
    spaceComplexity: metaSpace ?? cx?.space ?? null,
  });

  for (const t of compactStrings(m.tags ?? [])) {
    tagSet.add(t);
    const key = `${problemId}::${t}`;
    if (problemTagIds.has(key)) continue;
    problemTagIds.add(key);
    problemTagRows.push({ problemId, tagId: t });
  }

  const codes = [
    ...(p.code ? [{ ...p.code, primary: true }] : []),
    ...(p.extraCode ?? []).map((c) => ({ ...c, primary: false })),
  ];
  const seenSol = new Set<string>();
  codes.forEach((c, i) => {
    let file = cleanText(c.file) || 'solution';
    const lang = solutionLanguage(c.lang, file.toLowerCase());
    if (lang === 'go' && file.toLowerCase().endsWith('_test.go')) return;
    let key = `${lang}::${file}`;
    while (seenSol.has(key)) {
      file = `${file}~${i}`;
      key = `${lang}::${file}`;
    }
    seenSol.add(key);
    const approachId = c.role === 'alternative' ? cleanText(c.approachId) || null : null;
    const approachLabel = approachId ? cleanText(c.approachLabel) || null : null;
    solRows.push({
      problemId,
      lang,
      file,
      code: c.text,
      primary: c.primary,
      sort: i,
      approachId,
      approachLabel,
    });
  });

  const seenQuizPrompts = new Map<string, string>();
  (p.quiz ?? []).forEach((qq, qi) => {
    const qid = `${problemId}::${cleanText(qq.id) || qi}`;
    const promptKey = qq.prompt.trim().replace(/\s+/g, ' ').toLowerCase();
    const previousId = seenQuizPrompts.get(promptKey);
    if (previousId) {
      throw new Error(`Duplicate quiz prompt for ${problemId}: ${previousId} and ${qid}`);
    }
    seenQuizPrompts.set(promptKey, qid);
    const qDiff = cleanText(qq.difficulty);
    quizQRows.push({
      id: qid,
      problemId,
      prompt: qq.prompt,
      explain: qq.explain ?? null,
      sort: qi,
      difficulty: qDiff === 'Easy' || qDiff === 'Medium' || qDiff === 'Hard' ? qDiff : null,
    });
    qq.choices.forEach((ch, ci) => {
      choiceRows.push({
        id: `${qid}#${ci}`,
        questionId: qid,
        label: ch.label,
        correct: !!ch.correct,
        sort: ci,
      });
    });
  });
}

// ---- Animation variants (problem_animations) ----
// problemVariants.json is the source of truth for problems with >1 animation
// (see packages/anim-animations/problemVariants.json). Everything
// else is a 1:1 default row (animation_id == problem_id).
interface VariantEntry {
  animations: string[];
  default?: string;
  labels?: Record<string, string>;
}
const variants = (problemVariants as { variants: Record<string, VariantEntry> }).variants;

interface AnimRow {
  problemId: string;
  animationId: string;
  label: string | null;
  isDefault: boolean;
  sort: number;
}
const animRows: AnimRow[] = [];
for (const problemId of problemIds) {
  const variant = variants[problemId];
  if (!variant) {
    animRows.push({
      problemId,
      animationId: problemId,
      label: 'Default',
      isDefault: true,
      sort: 0,
    });
    continue;
  }
  variant.animations.forEach((animationId, i) => {
    animRows.push({
      problemId,
      animationId,
      label: variant.labels?.[animationId] ?? null,
      isDefault: (variant.default ?? variant.animations[0]) === animationId,
      sort: i,
    });
  });
}

// ---- Catalog structure (courses / topics / items) from the assembled catalog ----
const courseRows = catalog.courses.map((c, i) => ({
  id: c.id,
  title: c.title,
  summary: c.summary ?? null,
  icon: c.icon ?? null,
  group: groupOf(c.id),
  family: familyOf(c.id),
  sort: i,
}));

const storyRegionRows = getAllStoryRegions().map((r) => ({
  id: r.id,
  courseId: r.courseId,
  codeName: r.codeName,
  title: r.title,
  subtitle: r.subtitle,
  blurb: r.blurb,
  sort: r.order,
}));

const topicRows = catalog.courses.flatMap((c) =>
  c.topics.map((t, i) => ({
    id: t.id,
    courseId: c.id,
    title: t.title,
    summary: t.summary ?? null,
    sort: i,
  })),
);

const itemSortById = new Map(
  catalog.courses.flatMap((course) =>
    course.topics.flatMap((topic) => topic.items.map((item, index) => [item.id, index] as const)),
  ),
);

const itemRows = catalog.items.map((it) => {
  const checkpoint = it.kind === 'quiz' ? getCheckpoint(it.lessonId ?? it.id) : undefined;
  const lesson = it.kind === 'reading' ? getLesson(it.lessonId ?? it.id) : undefined;
  const notebookSource =
    it.kind === 'reading' ? NOTEBOOK_LESSON_AUTHORING_CONTENT[it.id] : undefined;
  const notebookComic = notebookSource?.comic;
  const notebookContent = notebookSource
    ? {
        ...(notebookSource.definition ? { definition: notebookSource.definition } : {}),
        ...(notebookSource.anatomy ? { anatomy: notebookSource.anatomy } : {}),
        ...(notebookSource.nestedCircles ? { nestedCircles: notebookSource.nestedCircles } : {}),
        ...(notebookSource.verbFlow ? { verbFlow: notebookSource.verbFlow } : {}),
        ...(notebookSource.quiz ? { quiz: notebookSource.quiz } : {}),
      }
    : undefined;
  const lessonBook = it.kind === 'reading' ? NOTEBOOK_LESSON_AUTHORING_BOOK[it.id] : undefined;
  const lessonBody = checkpoint
    ? {
        kind: 'checkpoint',
        contentVersion: it.contentVersion,
        passPct: checkpoint.passPct,
        ...(checkpoint.drawCount != null ? { drawCount: checkpoint.drawCount } : {}),
        ...(checkpoint.questKind ? { questKind: checkpoint.questKind } : {}),
        questions: checkpoint.questions.map((question) => {
          const q = question as {
            id: string;
            prompt: string;
            explain?: string;
            highlights?: string[];
            choices: Array<{ label: string; correct?: boolean; icon?: string }>;
          };
          return {
            id: q.id,
            prompt: q.prompt,
            explain: q.explain ?? '',
            ...(q.highlights?.length ? { highlights: q.highlights } : {}),
            choices: q.choices.map((choice) => ({
              label: choice.label,
              isCorrect: Boolean(choice.correct),
              ...(choice.icon ? { icon: choice.icon } : {}),
            })),
          };
        }),
      }
    : lesson
      ? {
          kind: 'lesson',
          contentVersion: it.contentVersion,
          title: lesson.title,
          summary: lesson.summary ?? '',
          estimatedMinutes: lesson.estimatedMinutes ?? it.estimatedMinutes ?? null,
          tags: lesson.tags ?? [],
          blocks: lesson.blocks,
          ...(notebookContent && Object.keys(notebookContent).length > 0
            ? { notebookContent }
            : {}),
          ...(notebookComic ? { notebookComic } : {}),
          ...(lessonBook && Object.keys(lessonBook).length > 0 ? { lessonBook } : {}),
        }
      : (it.lessonBody ?? null);
  return {
    id: it.id,
    courseId: it.courseId,
    topicId: it.topicId,
    problemId:
      cleanText(it.pluginId) && problemIds.has(cleanText(it.pluginId))
        ? cleanText(it.pluginId)
        : null,
    kind: it.kind,
    title: lesson?.title ?? checkpoint?.title ?? it.title ?? null,
    summary: lesson?.summary ?? checkpoint?.summary ?? it.summary ?? null,
    difficulty: it.difficulty ?? null,
    estimatedMinutes: it.estimatedMinutes ?? null,
    prereqs: it.prereqs ?? [],
    curriculumRole: it.curriculumRole,
    requiredForCompletion: it.requiredForCompletion,
    skillIds: it.skillIds,
    learningObjectives: it.learningObjectives,
    contentVersion: it.contentVersion,
    // Migration 143 pins every quiz to 100% with unlimited retries and enforces
    // it with items_quiz_pass_pct_100_check. A quiz row that carries the item's
    // own (usually absent) passPct emits null and the whole seed fails to load.
    passPct: it.kind === 'quiz' ? 100 : (it.passPct ?? null),
    lessonBody,
    sort: itemSortById.get(it.id) ?? 0,
  };
});

// ---- Emit SQL ----
// Postgres is the source of truth. This seed bootstraps empty DBs and safely
// reconciles missing or migration-default learning metadata on populated DBs.
// It never overwrites admin-managed content, publishing state, or non-empty
// educator metadata.
const L: string[] = [];
L.push('-- AUTO-GENERATED by scripts/export-content-sql.mts — do not edit by hand.');
L.push('-- Idempotent catalog bootstrap and learning-metadata reconciliation.');
L.push(
  '-- Existing educator edits and draft/publish state are preserved; reviewed source corrections use exact old-code digests.',
);
L.push(
  '-- Apply with `psql "$DATABASE_URL" -f backend/db/seeds/content_seed.sql` or `make content-seed`.',
);
L.push('-- Backend RUN_CONTENT_SEED safely applies this seed to populated catalogs.');
L.push('');
L.push('begin;');
L.push('');
L.push(`create temp table if not exists pg_temp._pre_seed_problems (id text primary key);
truncate table pg_temp._pre_seed_problems;
insert into pg_temp._pre_seed_problems (id) select id from public.problems on conflict do nothing;`);
L.push('');

const insert = (
  table: string,
  cols: string,
  rows: string[],
  conflictTarget = 'id',
  conflictAction = 'do nothing',
) => {
  if (!rows.length) return;
  L.push(`insert into ${table} (${cols}) values`);
  rows.forEach((r, i) => L.push(`  ${r}${i === rows.length - 1 ? '' : ','}`));
  L.push(`on conflict (${conflictTarget}) ${conflictAction};`);
  L.push('');
};

insert(
  'public.courses',
  'id, title, summary, icon, "group", family, sort_order',
  courseRows.map(
    (c) =>
      `(${q(c.id)}, ${q(c.title)}, ${q(c.summary)}, ${q(c.icon)}, ${q(c.group)}, ${q(c.family)}, ${num(c.sort)})`,
  ),
  'id',
  'do update set sort_order = excluded.sort_order where courses.extension_pack_id is null',
);

insert(
  'public.story_regions',
  'id, course_id, code_name, title, subtitle, blurb, sort_order',
  storyRegionRows.map(
    (r) =>
      `(${q(r.id)}, ${q(r.courseId)}, ${q(r.codeName)}, ${q(r.title)}, ${q(r.subtitle)}, ${q(r.blurb)}, ${num(r.sort)})`,
  ),
);

insert(
  'public.topics',
  'id, course_id, title, summary, sort_order',
  topicRows.map(
    (t) => `(${q(t.id)}, ${q(t.courseId)}, ${q(t.title)}, ${q(t.summary)}, ${num(t.sort)})`,
  ),
  'id',
  `do update set
  summary = coalesce(nullif(btrim(topics.summary), ''), excluded.summary),
  sort_order = excluded.sort_order
where topics.extension_pack_id is null`,
);

insert(
  'public.problems',
  'id, title, difficulty, summary, source_url, region_id, narrative, time_complexity, space_complexity, plugin_id',
  problemRows.map(
    (p) =>
      `(${q(p.id)}, ${q(p.title)}, ${q(p.difficulty)}, ${q(p.summary)}, ${q(p.source)}, ${q(p.region)}, ${q(p.narrative)}, ${q(p.timeComplexity)}, ${q(p.spaceComplexity)}, ${q(p.id)})`,
  ),
  'id',
  `do update set
  difficulty = excluded.difficulty,
  summary = coalesce(nullif(btrim(problems.summary), ''), excluded.summary),
  source_url = case
    when problems.source_url ~* ${EXTERNAL_SOURCE_URL_PATTERN}
      and problems.source_url !~* ${OWN_SOURCE_URL_PATTERN}
      then excluded.source_url
    else problems.source_url
  end,
  narrative = coalesce(nullif(btrim(problems.narrative), ''), excluded.narrative),
  time_complexity = coalesce(nullif(btrim(problems.time_complexity), ''), excluded.time_complexity),
  space_complexity = coalesce(nullif(btrim(problems.space_complexity), ''), excluded.space_complexity),
  plugin_id = coalesce(nullif(btrim(problems.plugin_id), ''), excluded.plugin_id)`,
);

insert(
  'public.problem_animations',
  'problem_id, animation_id, label, is_default, sort_order',
  animRows.map(
    (a) =>
      `(${q(a.problemId)}, ${q(a.animationId)}, ${q(a.label)}, ${bool(a.isDefault)}, ${num(a.sort)})`,
  ),
  'problem_id, animation_id',
);

insert(
  'public.tags',
  'id, label',
  [...tagSet].sort().map((t) => `(${q(t)}, ${q(t)})`),
);

insert(
  'public.problem_tags',
  'problem_id, tag_id',
  problemTagRows.map((pt) => `(${q(pt.problemId)}, ${q(pt.tagId)})`),
  'problem_id, tag_id',
);

insert(
  'public.solutions',
  'problem_id, language, file, code, is_primary, sort_order',
  solRows.map(
    (s) =>
      `(${q(s.problemId)}, ${q(s.lang)}, ${q(s.file)}, ${q(s.code)}, ${bool(s.primary)}, ${num(s.sort)})`,
  ),
  'problem_id, language, file',
);

const sourceCodeCorrections = [
  {
    problemId: 'imp-3-remove-invalid-parentheses',
    lang: 'java',
    file: 'variants/stack-index-filter.java',
    oldMd5: '2828eb757eddb0b144ebe49a8c13dc6f',
  },
  {
    problemId: 'imp-3-remove-invalid-parentheses',
    lang: 'python',
    file: 'variants/stack-index-filter.py',
    oldMd5: '23864ec4e0966c59254c3a1454975388',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'go',
    file: 'solution.go',
    oldMd5: '09898dd2e0400dd5e53549aac8eb3083',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'go',
    file: 'variants/recursive-remainder-builder.go',
    oldMd5: '74e75e3b6f9be131b150ca6e79b81afc',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'java',
    file: 'Solution.java',
    oldMd5: 'e724a656931d831c88f82c789ac1bb05',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'java',
    file: 'variants/recursive-remainder-builder.java',
    oldMd5: 'a40e0e6003ae26762b7e762e65d3b5b1',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'python',
    file: 'variants/recursive-remainder-builder.py',
    oldMd5: '5db08bf84a1e9e3ab7037538bbb7c6b2',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'go',
    file: 'solution.go',
    oldMd5: '795492b72b1b1180f8f4be3191b3c6b9',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'go',
    file: 'variants/string-digit-scan.go',
    oldMd5: '0af4e5cdd0a473ad58e9213103eb1870',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'java',
    file: 'Solution.java',
    oldMd5: '0bb856d47b651b2dc7d552c002386c5e',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'java',
    file: 'variants/string-digit-scan.java',
    oldMd5: '342fe8c279a00939808b502ec027f410',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'go',
    file: 'solution.go',
    oldMd5: '53c1e899ccabcde84bd46c29a0e7193d',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'java',
    file: 'Solution.java',
    oldMd5: 'b6dc9c53f8eba369a9d100a4bb4a004a',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'java',
    file: 'variants/string-digit-reversal.java',
    oldMd5: 'aa7f1abe2d5414d761b3c8397f845898',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'python',
    file: 'solution.py',
    oldMd5: '92aa9b4859ae122342893ab11efd7712',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'python',
    file: 'variants/string-digit-reversal.py',
    oldMd5: 'a8b285734a905ba02cafa0ec2265cbfd',
  },
  {
    problemId: 'prep-math-random-number',
    lang: 'go',
    file: 'variants/seeded-linear-congruential-draw.go',
    oldMd5: 'c7c6d37f2014c41a769028dc6225e8e5',
  },
  {
    problemId: 'prep-math-random-number',
    lang: 'java',
    file: 'variants/seeded-linear-congruential-draw.java',
    oldMd5: '3cc9fa53e5979a925f6cc11ab2ea950e',
  },
  {
    problemId: 'prep-math-random-number',
    lang: 'python',
    file: 'variants/seeded-linear-congruential-draw.py',
    oldMd5: '010c8e08da50b5296eafac91fb685574',
  },
  {
    problemId: 'prep-math-random-number-not-in-array',
    lang: 'go',
    file: 'variants/blacklist-remapping.go',
    oldMd5: 'a74a6d49ebcd9d897150ce561ba8ba58',
  },
  {
    problemId: 'prep-math-random-number-not-in-array',
    lang: 'java',
    file: 'variants/blacklist-remapping.java',
    oldMd5: '084545323c34ace31f9de2e751ece677',
  },
  {
    problemId: 'prep-math-random-number-not-in-array',
    lang: 'python',
    file: 'variants/blacklist-remapping.py',
    oldMd5: '316e2f74f9771b1721cfb99ee8b09fac',
  },
  {
    problemId: 'prep-strings-find-repeated-substrings-size-k',
    lang: 'go',
    file: 'variants/rolling-hash.go',
    oldMd5: 'cbdcbf0b1f5578542859689ae79eeb88',
  },
  {
    problemId: 'prep-strings-find-repeated-substrings-size-k',
    lang: 'java',
    file: 'variants/collision-checked-rolling-hash.java',
    oldMd5: 'deb29005f0d3530580f52d3b5b959d15',
  },
  {
    problemId: 'prep-strings-find-repeated-substrings-size-k',
    lang: 'python',
    file: 'variants/collision-checked-rolling-hash.py',
    oldMd5: '82c7508b970a3931e2b5d72fadde551b',
  },
  {
    problemId: 'prep-strings-valid-number',
    lang: 'go',
    file: 'variants/regular-expression.go',
    oldMd5: '73d9d7d8dbcf3f1a3da1325c9963a1d2',
  },
  {
    problemId: 'prep-strings-valid-number',
    lang: 'java',
    file: 'variants/regular-expression-validator.java',
    oldMd5: '179d3e44e7998654ab895008326ce9dd',
  },
  {
    problemId: 'prep-strings-valid-number',
    lang: 'python',
    file: 'variants/regular-expression-validator.py',
    oldMd5: '2a08a30dcf15fa7ce59f9c83eee25bbe',
  },
  {
    problemId: 'prep-strings-word-wrap',
    lang: 'go',
    file: 'variants/top-down-dp.go',
    oldMd5: '47793d44cf17b01e8518b0deaf0004fc',
  },
  {
    problemId: 'prep-strings-word-wrap',
    lang: 'java',
    file: 'variants/top-down-layout.java',
    oldMd5: 'e9a0f990634feab2dfd0d32017fe6297',
  },
  {
    problemId: 'prep-strings-word-wrap',
    lang: 'python',
    file: 'variants/top-down-layout.py',
    oldMd5: '744fb4aba8f9b5e37fe5dd19d2002609',
  },
  {
    problemId: 'prep-linked-lists-last-men-standing',
    lang: 'go',
    file: 'variants/josephus-recurrence.go',
    oldMd5: '7650318e3a86e26cb8de306500e72697',
  },
  {
    problemId: 'prep-linked-lists-last-men-standing',
    lang: 'java',
    file: 'variants/josephus-recurrence.java',
    oldMd5: '4f24acfd9e508f36e8bff26b55c5d767',
  },
  {
    problemId: 'prep-intervals-count-intervals-range',
    lang: 'go',
    file: 'variants/endpoint-event-sweep.go',
    oldMd5: '4509d95382d5fea52a029b736870c7b1',
  },
  {
    problemId: 'prep-intervals-count-intervals-range',
    lang: 'java',
    file: 'variants/inclusive-endpoint-event-sweep.java',
    oldMd5: 'e24dee74503b2e101d2c36a4bac341bb',
  },
  {
    problemId: 'prep-prefix-sum-array-manipulation',
    lang: 'go',
    file: 'variants/event-map-sweep.go',
    oldMd5: 'b8e6ae17964b9563a2e69a99b0fd53eb',
  },
  {
    problemId: 'prep-prefix-sum-array-manipulation',
    lang: 'java',
    file: 'variants/event-map-sweep.java',
    oldMd5: 'e390bd82f035b1e1427cd8b1bc12a7a3',
  },
  {
    problemId: 'prep-prefix-sum-array-manipulation',
    lang: 'python',
    file: 'variants/event-map-sweep.py',
    oldMd5: 'ee739d88167bbeeafc55d70665efb5ed',
  },
  {
    problemId: 'prep-hash-maps-find-year-with-most-population',
    lang: 'go',
    file: 'variants/birth-death-sweep.go',
    oldMd5: '69bb343647a197887a1eabc4ec37e2dc',
  },
  {
    problemId: 'prep-hash-maps-find-year-with-most-population',
    lang: 'java',
    file: 'variants/separate-birth-death-sweep.java',
    oldMd5: '044aa1c26325e6956f00090d134a06f1',
  },
  {
    problemId: 'prep-hash-maps-find-year-with-most-population',
    lang: 'python',
    file: 'variants/separate-birth-death-sweep.py',
    oldMd5: '0954519091f92b2b6e95c06904ad3a70',
  },
  {
    problemId: 'prep-hash-maps-remove-duplicate-contacts',
    lang: 'go',
    file: 'variants/email-component-graph.go',
    oldMd5: 'af3ae82c53f89498cb92728eae333af1',
  },
  {
    problemId: 'prep-hash-maps-remove-duplicate-contacts',
    lang: 'java',
    file: 'variants/email-component-graph-traversal.java',
    oldMd5: 'd1c7ce9984de353d9cc8e96c8e1991ce',
  },
  {
    problemId: 'prep-hash-maps-remove-duplicate-contacts',
    lang: 'python',
    file: 'variants/email-component-graph-traversal.py',
    oldMd5: 'd1c0505f8ac032e39089175081179053',
  },
  {
    problemId: 'prep-streams-io-add-spaces-around-parentheses-in',
    lang: 'go',
    file: 'variants/replace-and-collapse-tokens.go',
    oldMd5: 'e0fedd4b9642640db2816b023137db92',
  },
  {
    problemId: 'prep-streams-io-add-spaces-around-parentheses-in',
    lang: 'java',
    file: 'variants/replace-and-collapse-tokens.java',
    oldMd5: '6acd934df95a320a64e86db2113dddf1',
  },
  {
    problemId: 'prep-streams-io-add-spaces-around-parentheses-in',
    lang: 'python',
    file: 'variants/replace-and-collapse-tokens.py',
    oldMd5: '7a0e2803e8ff166d8cac8cd163323369',
  },
  {
    problemId: 'prep-streams-io-count-words-in-file',
    lang: 'java',
    file: 'variants/whole-file-field-split.java',
    oldMd5: '3001338eaa9b87c230613e50f6a78514',
  },
  {
    problemId: 'prep-streams-io-find-files-size-larger-than-5m',
    lang: 'go',
    file: 'variants/walk-dir-size-filter.go',
    oldMd5: 'eb34a1a52c434a5027c3a4a37f71316e',
  },
  {
    problemId: 'prep-streams-io-find-files-size-larger-than-5m',
    lang: 'python',
    file: 'variants/walk-dir-size-filter.py',
    oldMd5: 'bec6495bd9f46d18d10e73c964a03243',
  },
] as const;
for (const correction of sourceCodeCorrections) {
  const solution = solRows.find(
    (row) =>
      row.problemId === correction.problemId &&
      row.lang === correction.lang &&
      row.file === correction.file,
  );
  if (!solution) {
    throw new Error(
      `Missing corrected solution ${correction.problemId}/${correction.lang}/${correction.file}`,
    );
  }
  L.push(`update public.solutions
set code = ${q(solution.code)}
where problem_id = ${q(correction.problemId)}
  and language = ${q(correction.lang)}
  and file = ${q(correction.file)}
  and md5(code) = ${q(correction.oldMd5)};`);
  L.push('');
}

// Retire the source version that recurses despite this problem requiring iteration.
// The code digests preserve any variant whose implementation was edited in Content Studio.
L.push(`delete from public.solutions
where problem_id = 'prep-trees-binary-tree-traversal-iteratively'
  and (language, file, md5(code)) in (
    ('go', 'variants/recursive.go', '90904bf82c6742bfe3a594b9eda8a315'),
    ('java', 'variants/recursive-inorder.java', '0be975ceb550856b91c4c6bc61df9b7d'),
    ('python', 'variants/recursive-inorder.py', '238714109984deb70dae26aa81b09d0f')
  );`);
L.push('');

const authoredAlternatives = solRows.filter(
  (solution) => solution.approachId && solution.approachLabel,
);
if (authoredAlternatives.length) {
  L.push('with authored(problem_id, language, file, approach_id, approach_label) as (values');
  authoredAlternatives.forEach((solution, index) => {
    L.push(
      `  (${q(solution.problemId)}, ${q(solution.lang)}, ${q(solution.file)}, ${q(solution.approachId)}, ${q(solution.approachLabel)})${index === authoredAlternatives.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.solutions as solutions
set approach_id = authored.approach_id,
    approach_label = authored.approach_label
from authored
where solutions.problem_id = authored.problem_id
  and solutions.language = authored.language
  and solutions.file = authored.file
  and solutions.approach_id is null
  and solutions.approach_label is null;`);
  L.push('');
}

const authoredMethodGuides = solRows.flatMap((solution) => {
  const guide = solution.approachId
    ? SOLUTION_METHOD_GUIDES[solution.problemId]?.[solution.approachId]
    : undefined;
  if (!guide) return [];
  const language = guide.languages?.[solution.lang];
  return [
    {
      ...solution,
      summary: [guide.summary, language?.note].filter(Boolean).join(' '),
      time: language?.time ?? guide.time,
      space: language?.space ?? guide.space,
    },
  ];
});
const missingMethodGuides = solRows
  .filter(
    (solution) =>
      solution.approachId && !SOLUTION_METHOD_GUIDES[solution.problemId]?.[solution.approachId],
  )
  .map((solution) => [solution.problemId, solution.approachId, solution.lang].join(':'));
if (missingMethodGuides.length) {
  throw new Error('Alternative solutions missing method guides: ' + missingMethodGuides.join(', '));
}
const matchedGuideKeys = new Set(
  authoredMethodGuides.map((solution) => `${solution.problemId}:${solution.approachId}`),
);
for (const [problemId, guides] of Object.entries(SOLUTION_METHOD_GUIDES)) {
  for (const [approachId, guide] of Object.entries(guides)) {
    if (!matchedGuideKeys.has(`${problemId}:${approachId}`)) {
      throw new Error(`Method guide has no authored solution: ${problemId}:${approachId}`);
    }
    if (![guide.summary, guide.time, guide.space].every((value) => cleanText(value))) {
      throw new Error(`Method guide is incomplete: ${problemId}:${approachId}`);
    }
  }
}
if (authoredMethodGuides.length) {
  L.push(
    'with authored_method_guides(problem_id, language, file, approach_id, method_summary, method_time_complexity, method_space_complexity) as (values',
  );
  authoredMethodGuides.forEach((solution, index) => {
    L.push(
      `  (${q(solution.problemId)}, ${q(solution.lang)}, ${q(solution.file)}, ${q(solution.approachId)}, ${q(solution.summary)}, ${q(solution.time)}, ${q(solution.space)})${index === authoredMethodGuides.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.solutions as solutions
set method_summary = coalesce(nullif(solutions.method_summary, ''), authored_method_guides.method_summary),
    method_time_complexity = coalesce(nullif(solutions.method_time_complexity, ''), authored_method_guides.method_time_complexity),
    method_space_complexity = coalesce(nullif(solutions.method_space_complexity, ''), authored_method_guides.method_space_complexity)
from authored_method_guides
where solutions.problem_id = authored_method_guides.problem_id
  and solutions.language = authored_method_guides.language
  and solutions.file = authored_method_guides.file
  and solutions.approach_id = authored_method_guides.approach_id
  and (
    nullif(solutions.method_summary, '') is null
    or nullif(solutions.method_time_complexity, '') is null
    or nullif(solutions.method_space_complexity, '') is null
  );`);
  L.push('');
}

const reviewedPrimarySpace = Object.entries(PRIMARY_SOLUTION_SPACE_COMPLEXITY_OVERRIDES).flatMap(
  ([problemId, languages]) =>
    Object.entries(languages).map(([language, space]) => {
      const matches = solRows.filter(
        (solution) =>
          solution.problemId === problemId &&
          solution.lang === language &&
          !solution.file.toLowerCase().startsWith('variants/'),
      );
      if (matches.length !== 1 || !cleanText(space)) {
        throw new Error(`Invalid primary complexity override: ${problemId}/${language}`);
      }
      const solution = matches[0]!;
      return {
        ...solution,
        codeMd5: createHash('md5').update(solution.code).digest('hex'),
        space,
      };
    }),
);
if (reviewedPrimarySpace.length) {
  L.push(
    'with reviewed_primary_space(problem_id, language, file, code_md5, method_space_complexity) as (values',
  );
  reviewedPrimarySpace.forEach((solution, index) => {
    L.push(
      `  (${q(solution.problemId)}, ${q(solution.lang)}, ${q(solution.file)}, ${q(solution.codeMd5)}, ${q(solution.space)})${index === reviewedPrimarySpace.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.solutions as solutions
set method_space_complexity = reviewed_primary_space.method_space_complexity
from reviewed_primary_space
where solutions.problem_id = reviewed_primary_space.problem_id
  and solutions.language = reviewed_primary_space.language
  and solutions.file = reviewed_primary_space.file
  and md5(solutions.code) = reviewed_primary_space.code_md5
  and nullif(btrim(solutions.method_space_complexity), '') is null;`);
  L.push('');
}

insert(
  'public.quiz_questions',
  'id, problem_id, prompt, explain, sort_order, difficulty',
  quizQRows.map(
    (qq) =>
      `(${q(qq.id)}, ${q(qq.problemId)}, ${q(qq.prompt)}, ${q(qq.explain)}, ${num(qq.sort)}, ${q(qq.difficulty)})`,
  ),
);

insert(
  'public.quiz_choices',
  'id, question_id, label, is_correct, sort_order',
  choiceRows.map(
    (c) => `(${q(c.id)}, ${q(c.questionId)}, ${q(c.label)}, ${bool(c.correct)}, ${num(c.sort)})`,
  ),
);

const legacyUnionFindQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Union-Find · Kruskal MST"?',
    labels: [
      'DFS — different approach',
      'Backtracking — different approach',
      'Stack — different approach',
      'Union find — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Union-Find · Kruskal MST" primarily asking you to do?',
    labels: [
      "Kruskal's MST driven by a disjoint-set — matches the problem goal",
      'Remove all duplicates in place — different problem goal',
      'Count every substring length — different problem goal',
      'Sort the input for free side effects — different problem goal',
    ],
    correctIndex: 0,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Union-Find · Kruskal MST"?',
    labels: [
      'Scan every subset exhaustively — not the core move',
      "Kruskal's MST driven by a disjoint-set — core recall line",
      'Brute force every pair — not the core move',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 1,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Union-Find · Kruskal MST"?',
    labels: [
      'Off-by-one bounds on the loop — less relevant here',
      'Using the wrong comparison when ties — less relevant here',
      'Forgetting an empty or single-element — common failure mode',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyUnionFindExplain =
  "Kruskal's MST driven by a disjoint-set sort edges by weight union endpoints in different sets (add to tree) skip same-set edges (cycle).";
const legacyLinkedListCycleQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Linked list cycle"?',
    labels: [
      'Heap priority queue — different approach',
      'BFS — different approach',
      'Binary search — different approach',
      'Two pointers — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Linked list cycle" primarily asking you to do?',
    labels: [
      'Run two pointers — a slow tortoise (1 — matches the problem goal',
      'Remove all duplicates in place — different problem goal',
      'Count every substring length — different problem goal',
      'Sort the input for free side effects — different problem goal',
    ],
    correctIndex: 0,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Linked list cycle"?',
    labels: [
      'Scan every subset exhaustively — not the core move',
      'Run two pointers — a slow tortoise — core recall line',
      'Brute force every pair — not the core move',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 1,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Linked list cycle"?',
    labels: [
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Returning early before the full scan — common failure mode',
      'Mutating shared state across iterations — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyLinkedListCycleExplain =
  'Run two pointers — a slow tortoise (1 step) and a fast hare (2 steps). If the hare falls off the end there is no cycle if it ever catches the tortoise the list loops.';
const legacyMaxSubarrayQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Max subarray sum (size k)"?',
    labels: [
      'Two pointers — different approach',
      'Backtracking — different approach',
      'Sliding window — fits this problem',
      'Dynamic programming — different approach',
    ],
    correctIndex: 2,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Max subarray sum (size k)" primarily asking you to do?',
    labels: [
      'Sort the input for free side effects — different problem goal',
      'Remove all duplicates in place — different problem goal',
      'Serialize the tree into a string — different problem goal',
      'Fixed-size sliding window seed the sum — matches the problem goal',
    ],
    correctIndex: 3,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Max subarray sum (size k)"?',
    labels: [
      'Fixed-size sliding window seed the sum — core recall line',
      'Scan every subset exhaustively — not the core move',
      'Brute force every pair — not the core move',
      'Sort then binary search always — not the core move',
    ],
    correctIndex: 0,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Max subarray sum (size k)"?',
    labels: [
      'Using the wrong comparison when ties — less relevant here',
      'Forgetting an empty or single-element — less relevant here',
      'Mutating shared state across iterations — common failure mode',
      'Returning early before the full scan — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyMaxSubarrayExplain =
  'Fixed-size sliding window seed the sum of the first k elements then slide one step at a time adding the entering value and dropping the leaving one to track the best window in O(n).';
const legacyLongestSubstringQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Longest substring w/o repeat"?',
    labels: [
      'Sliding window — fits this problem',
      'Binary search — different approach',
      'Union-find — different approach',
      'Greedy — different approach',
    ],
    correctIndex: 0,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Longest substring w/o repeat" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'A variable-size sliding window expand — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Longest substring w/o repeat"?',
    labels: [
      'Allocate the final answer — not the core move',
      'Precompute the full answer table — not the core move',
      'A variable-size sliding window expand — core recall line',
      'Recurse without a base case — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Longest substring w/o repeat"?',
    labels: [
      'Off-by-one bounds on the loop — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Using the wrong comparison when ties — common failure mode',
    ],
    correctIndex: 3,
  },
] as const;
const legacyLongestSubstringExplain =
  'A variable-size sliding window expand right over fresh characters and shrink from the left whenever a duplicate appears tracking the longest unique span.';
const legacyTrieQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Trie (prefix tree)"?',
    labels: [
      'Trie — fits this problem',
      'Binary search — different approach',
      'Heap priority queue — different approach',
      'Sliding window — different approach',
    ],
    correctIndex: 0,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Trie (prefix tree)" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'Insert several words into a prefix tree — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Trie (prefix tree)"?',
    labels: [
      'Allocate the final answer — not the core move',
      'Precompute the full answer table — not the core move',
      'Insert several words into a prefix tree — core recall line',
      'Recurse without a base case — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Trie (prefix tree)"?',
    labels: [
      'Using the wrong comparison when ties — less relevant here',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Off-by-one bounds on the loop — less relevant here',
      'Leaking O(n) extra memory unnecessarily — common failure mode',
    ],
    correctIndex: 3,
  },
] as const;
const legacyTrieExplain =
  'Insert several words into a prefix tree then search one — walking and creating child nodes per character.';
function legacySortingQuiz(title: string, goalLabel: string, coreLabel: string) {
  return [
    {
      id: 'easy-pattern',
      prompt: 'Which approach fits "' + title + '"?',
      labels: [
        'Binary search — different approach',
        'Sorting — fits this problem',
        'Heap priority queue — different approach',
        'BFS — different approach',
      ],
      correctIndex: 1,
    },
    {
      id: 'easy-goal',
      prompt: 'What is "' + title + '" primarily asking you to do?',
      labels: [
        'Rebuild the graph from scratch — different problem goal',
        'Count every substring length — different problem goal',
        goalLabel,
        'Find the median of two arrays — different problem goal',
      ],
      correctIndex: 2,
    },
    {
      id: 'medium-core',
      prompt: 'What should you lock in as the core move for "' + title + '"?',
      labels: [
        'Sort then binary search always — not the core move',
        'Recurse without a base case — not the core move',
        coreLabel,
        'Allocate the final answer — not the core move',
      ],
      correctIndex: 2,
    },
    {
      id: 'hard-pitfall',
      prompt: 'Which pitfall most often breaks a solution to "' + title + '"?',
      labels: [
        'Using the wrong comparison when ties — less relevant here',
        'Leaking O(n) extra memory unnecessarily — less relevant here',
        'Off-by-one bounds on the loop — less relevant here',
        'Mixing up inclusive vs exclusive ranges — common failure mode',
      ],
      correctIndex: 3,
    },
  ];
}
const legacyMergeSortQuiz = legacySortingQuiz(
  'Merge sort',
  'Treat each element as a sorted run — matches the problem goal',
  'Treat each element as a sorted run — core recall line',
);
legacyMergeSortQuiz[3] = {
  id: 'hard-pitfall',
  prompt: 'Which pitfall most often breaks a solution to "Merge sort"?',
  labels: [
    'Forgetting an empty or single-element — common failure mode',
    'Leaking O(n) extra memory unnecessarily — less relevant here',
    'Mutating shared state across iterations — less relevant here',
    'Ignoring duplicate values in the input — less relevant here',
  ],
  correctIndex: 0,
};
const legacyQuickSortQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Quick sort"?',
    labels: [
      'Backtracking — different approach',
      'Sliding window — different approach',
      'DFS — different approach',
      'Sorting — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Quick sort" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'Pick a pivot partition smaller values — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Quick sort"?',
    labels: [
      'Recurse without a base case — not the core move',
      'Brute force every pair — not the core move',
      'Pick a pivot partition smaller values left — core recall line',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Quick sort"?',
    labels: [
      'Forgetting an empty or single-element — less relevant here',
      'Using the wrong comparison when ties — less relevant here',
      'Off-by-one bounds on the loop — common failure mode',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyHeapSortQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Heap sort"?',
    labels: [
      'Sorting — fits this problem',
      'Binary search — different approach',
      'Heap priority queue — different approach',
      'Sliding window — different approach',
    ],
    correctIndex: 0,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Heap sort" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'Read the array as an in-place binary — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Heap sort"?',
    labels: [
      'Allocate the final answer — not the core move',
      'Precompute the full answer table — not the core move',
      'Read the array as an in-place binary — core recall line',
      'Recurse without a base case — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Heap sort"?',
    labels: [
      'Off-by-one bounds on the loop — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Using the wrong comparison when ties — common failure mode',
    ],
    correctIndex: 3,
  },
] as const;
const legacyNQueensQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "N-Queens"?',
    labels: [
      'Stack — different approach',
      'DFS — different approach',
      'Two pointers — different approach',
      'Backtracking — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "N-Queens" primarily asking you to do?',
    labels: [
      'Place one queen per row try columns left — matches the problem goal',
      'Remove all duplicates in place — different problem goal',
      'Count every substring length — different problem goal',
      'Sort the input for free side effects — different problem goal',
    ],
    correctIndex: 0,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "N-Queens"?',
    labels: [
      'Scan every subset exhaustively — not the core move',
      'Place one queen per row try columns — core recall line',
      'Brute force every pair — not the core move',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 1,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "N-Queens"?',
    labels: [
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Returning early before the full scan — common failure mode',
      'Mutating shared state across iterations — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyBinaryStepsExplain =
  'See Number Of Steps To Reduce A Number In Binary Representation To One pattern';
const legacyBinaryStepsQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'Vertical scan — different approach',
      'Right-to-Left with Carry — fits this problem',
      'DP reachability — different approach',
      'Greedy (keep max in group) — different approach',
    ],
    correctIndex: 1,
  },
  {
    id: 'easy-goal',
    prompt:
      'What is "Number of Steps to Reduce a Number in Binary to One" primarily asking you to do?',
    labels: [
      'Rebuild the graph from scratch — different problem goal',
      'Count every substring length — different problem goal',
      'See Number Of Steps To Reduce A Number — matches the problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 2,
  },
  {
    id: 'medium-core',
    prompt:
      'What should you lock in as the core move for "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'Sort then binary search always — not the core move',
      'Recurse without a base case — not the core move',
      'Number Of Steps To Reduce A Number — core recall line',
      'Allocate the final answer — not the core move',
    ],
    correctIndex: 2,
    explain: 'Number Of Steps To Reduce A Number In Binary Representation To One',
  },
  {
    id: 'medium-edge',
    prompt:
      'Which invariant or edge detail matters most while solving "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'Sort then binary search always — not the key detail',
      'Scan every subset exhaustively — not the key detail',
      'Allocate the final answer — not the key detail',
      'See Number Of Steps To Reduce — keep this invariant',
    ],
    correctIndex: 3,
  },
  {
    id: 'hard-complexity',
    prompt:
      'What are the time and space complexities for the standard solution to "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'O(m·n) time O(n) space — wrong order of growth',
      'O(n) time O(1) space — standard bounds here',
      'O(n*m) time O(1) space — wrong order of growth',
      'O(1) time O(n) space — wrong order of growth',
    ],
    correctIndex: 1,
    explain: 'O(n). O(1). Number Of Steps To Reduce A Number In Binary Representation To One',
  },
] as const;
for (const group of [
  { problemId: 'union-find', explain: legacyUnionFindExplain, questions: legacyUnionFindQuiz },
  {
    problemId: 'linked-list-cycle',
    explain: legacyLinkedListCycleExplain,
    questions: legacyLinkedListCycleQuiz,
  },
  {
    problemId: 'max-subarray-sum-k',
    explain: legacyMaxSubarrayExplain,
    questions: legacyMaxSubarrayQuiz,
  },
  {
    problemId: 'longest-substring',
    explain: legacyLongestSubstringExplain,
    questions: legacyLongestSubstringQuiz,
  },
  { problemId: 'trie', explain: legacyTrieExplain, questions: legacyTrieQuiz },
  {
    problemId: 'insertion-sort',
    explain:
      'Grow a sorted prefix take each next element as a key shift larger sorted elements right then drop the key into the gap.',
    questions: legacySortingQuiz(
      'Insertion sort',
      'Grow a sorted prefix take — matches the problem goal',
      'Grow a sorted prefix take — core recall line',
    ),
  },
  {
    problemId: 'selection-sort',
    explain:
      'Each round scan the unsorted suffix for its minimum and swap it into the next slot the prefix grows sorted one element at a time.',
    questions: legacySortingQuiz(
      'Selection sort',
      'Solve Selection sort correctly — matches the problem goal',
      'Each round scan the unsorted suffix — core recall line',
    ),
  },
  {
    problemId: 'merge-sort',
    explain:
      'Treat each element as a sorted run then repeatedly merge adjacent runs by comparing their fronts and writing the smaller value back doubling run width each pass.',
    questions: legacyMergeSortQuiz,
  },
  {
    problemId: 'quick-sort',
    explain:
      'Pick a pivot partition smaller values left and larger right with Lomuto seat the pivot then sort each side — driven by an explicit range stack.',
    questions: legacyQuickSortQuiz,
  },
  {
    problemId: 'heap-sort',
    explain:
      'Read the array as an in-place binary max-heap build it by sifting down then repeatedly swap the root to the tail and re-heapify the shrinking prefix.',
    questions: legacyHeapSortQuiz,
  },
  {
    problemId: 'n-queens',
    explain:
      'Place one queen per row try columns left to right recurse when a spot is safe and backtrack when a row runs out. Stops at the first full solution.',
    questions: legacyNQueensQuiz,
  },
  {
    problemId: 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
    explain: legacyBinaryStepsExplain,
    questions: legacyBinaryStepsQuiz,
  },
]) {
  for (const legacy of group.questions) {
    const questionId = group.problemId + '::' + legacy.id;
    const authoredQuestion = quizQRows.find((question) => question.id === questionId);
    const authoredChoices = choiceRows
      .filter((choice) => choice.questionId === questionId)
      .sort((a, b) => a.sort - b.sort);
    if (!authoredQuestion || authoredChoices.length !== legacy.labels.length) {
      throw new Error('Quiz correction lacks authored content: ' + questionId);
    }
    const oldChoiceChecks = legacy.labels.map((label, index) =>
      [
        'exists (select 1 from public.quiz_choices as choice',
        'where choice.id = ' + q(questionId + '#' + index),
        'and choice.question_id = questions.id',
        'and choice.label = ' + q(label),
        'and choice.is_correct = ' + bool(index === legacy.correctIndex) + ')',
      ].join(' '),
    );
    const newChoices = authoredChoices.map(
      (choice) => '(' + q(choice.id) + ', ' + q(choice.label) + ', ' + bool(choice.correct) + ')',
    );
    L.push(
      [
        'with eligible as (',
        '  select questions.id from public.quiz_questions as questions',
        '  where questions.id = ' + q(questionId),
        '    and questions.problem_id = ' + q(group.problemId),
        '    and questions.prompt = ' + q(legacy.prompt),
        '    and questions.explain = ' + q('explain' in legacy ? legacy.explain : group.explain),
        '    and (select count(*) from public.quiz_choices as choice where choice.question_id = questions.id) = ' +
          legacy.labels.length,
        '    and ' + oldChoiceChecks.join('\n    and '),
        '), updated_question as (',
        '  update public.quiz_questions as questions',
        '  set prompt = ' + q(authoredQuestion.prompt) + ',',
        '      explain = ' + q(authoredQuestion.explain),
        '  from eligible',
        '  where questions.id = eligible.id',
        '  returning questions.id',
        ')',
        'update public.quiz_choices as choices',
        'set label = authored.label,',
        '    is_correct = authored.is_correct',
        'from (values ' + newChoices.join(', ') + ') as authored(id, label, is_correct),',
        '     updated_question',
        'where choices.id = authored.id',
        '  and choices.question_id = updated_question.id;',
      ].join('\n'),
    );
    L.push('');
  }
}

const sourceManagedItem = `not exists (
        select 1 from public.content_item_revisions r
        where r.item_id = items.id and r.action not in ('created', 'source-sync')
      )`;

const sourceManagedItemDiff = `row(
      items.course_id, items.topic_id, items.problem_id, items.kind, items.title,
      items.summary, items.difficulty, items.estimated_minutes, items.prereqs,
      items.curriculum_role, items.required_for_completion, items.skill_ids,
      items.learning_objectives, items.content_version, items.pass_pct, items.sort_order,
      items.lesson_body
    ) is distinct from row(
      excluded.course_id, excluded.topic_id, excluded.problem_id, excluded.kind, excluded.title,
      excluded.summary, excluded.difficulty, excluded.estimated_minutes, excluded.prereqs,
      excluded.curriculum_role, excluded.required_for_completion, excluded.skill_ids,
      excluded.learning_objectives, excluded.content_version, excluded.pass_pct, excluded.sort_order,
      excluded.lesson_body
    )`;

const sourceAuthoredBodyBackfill = `items.kind in ('reading', 'quiz')
      and items.lesson_body is null
      and excluded.lesson_body is not null`;

insert(
  'public.items',
  'id, course_id, topic_id, problem_id, kind, title, summary, difficulty, estimated_minutes, prereqs, curriculum_role, required_for_completion, skill_ids, learning_objectives, content_version, pass_pct, lesson_body, published_at, sort_order',
  itemRows.map(
    (it) =>
      `(${q(it.id)}, ${q(it.courseId)}, ${q(it.topicId)}, ${q(it.problemId)}, ${q(it.kind)}, ${q(it.title)}, ${q(it.summary)}, ${q(it.difficulty)}, ${num(it.estimatedMinutes)}, ${idArr(it.prereqs)}, ${q(it.curriculumRole)}, ${bool(it.requiredForCompletion)}, ${idArr(it.skillIds)}, ${textArr(it.learningObjectives)}, ${q(it.contentVersion)}, ${num(it.passPct)}, ${it.lessonBody == null ? 'null' : jsonb(it.lessonBody)}, now(), ${num(it.sort)})`,
  ),
  'id',
  `do update set
  title = case
    when ${sourceManagedItem} then excluded.title
    else items.title
  end,
  summary = case
    when ${sourceManagedItem} then excluded.summary
    else items.summary
  end,
  difficulty = case
    when ${sourceManagedItem} then excluded.difficulty
    else items.difficulty
  end,
  estimated_minutes = case
    when ${sourceManagedItem} then excluded.estimated_minutes
    else items.estimated_minutes
  end,
  prereqs = case
    when ${sourceManagedItem} then excluded.prereqs
    else items.prereqs
  end,
  lesson_body = case
    when ${sourceAuthoredBodyBackfill} then excluded.lesson_body
    when ${sourceManagedItem} then excluded.lesson_body
    else items.lesson_body
  end,
  sort_order = case
    when ${sourceManagedItem} then excluded.sort_order
    else items.sort_order
  end,
  curriculum_role = case
    when ${sourceManagedItem} then excluded.curriculum_role
    when items.kind = 'problem'
      and (
        coalesce(items.topic_id, '') like '%-reference'
        or coalesce(items.topic_id, '') like 'prep-%-all'
      )
      then 'reference'
    when items.curriculum_role is null then excluded.curriculum_role
    when items.kind = 'problem'
      and items.curriculum_role = 'core'
      and excluded.curriculum_role in ('practice', 'reference')
      and coalesce(items.required_for_completion, true)
      and cardinality(coalesce(items.skill_ids, '{}'::text[])) = 0
      and cardinality(coalesce(items.learning_objectives, '{}'::text[])) = 0
      and coalesce(nullif(btrim(items.content_version), ''), '1') = '1'
      and items.pass_pct is null
      and not exists (
        select 1 from public.content_item_revisions r
        where r.item_id = items.id and r.action not in ('created', 'source-sync')
      )
      then excluded.curriculum_role
    else items.curriculum_role
  end,
  required_for_completion = case
    when ${sourceManagedItem} then excluded.required_for_completion
    when items.kind = 'problem'
      and (
        coalesce(items.topic_id, '') like '%-reference'
        or coalesce(items.topic_id, '') like 'prep-%-all'
      )
      then false
    when items.required_for_completion is null then excluded.required_for_completion
    when items.kind = 'problem'
      and items.curriculum_role in ('core', 'reference')
      and excluded.curriculum_role = 'reference'
      and coalesce(items.required_for_completion, true)
      and cardinality(coalesce(items.skill_ids, '{}'::text[])) = 0
      and cardinality(coalesce(items.learning_objectives, '{}'::text[])) = 0
      and coalesce(nullif(btrim(items.content_version), ''), '1') = '1'
      and items.pass_pct is null
      and not exists (
        select 1 from public.content_item_revisions r
        where r.item_id = items.id and r.action not in ('created', 'source-sync')
      )
      then excluded.required_for_completion
    else items.required_for_completion
  end,
  skill_ids = case
    when ${sourceManagedItem} then excluded.skill_ids
    when cardinality(coalesce(items.skill_ids, '{}'::text[])) = 0
      and cardinality(excluded.skill_ids) > 0
      then excluded.skill_ids
    else items.skill_ids
  end,
  learning_objectives = case
    when ${sourceManagedItem} then excluded.learning_objectives
    when cardinality(coalesce(items.learning_objectives, '{}'::text[])) = 0
      and cardinality(excluded.learning_objectives) > 0
      then excluded.learning_objectives
    else items.learning_objectives
  end,
  content_version = case
    when ${sourceManagedItem} then excluded.content_version
    when btrim(items.content_version) = '' then excluded.content_version
    when items.content_version = '1'
      and excluded.content_version <> '1'
      and not exists (
        select 1 from public.content_item_revisions r
        where r.item_id = items.id and r.action not in ('created', 'source-sync')
      )
      then excluded.content_version
    else items.content_version
  end,
  pass_pct = case
    when ${sourceManagedItem} then excluded.pass_pct
    else coalesce(items.pass_pct, excluded.pass_pct)
  end
where items.extension_pack_id is null and (
  (${sourceManagedItem} and ${sourceManagedItemDiff})
  or (${sourceAuthoredBodyBackfill})
  or (
    items.kind = 'problem'
    and (
      coalesce(items.topic_id, '') like '%-reference'
      or coalesce(items.topic_id, '') like 'prep-%-all'
    )
    and (
      items.curriculum_role is distinct from 'reference'
      or items.required_for_completion is distinct from false
    )
  )
  or (items.curriculum_role is null and excluded.curriculum_role is not null)
  or (
    items.kind = 'problem'
    and items.curriculum_role = 'core'
    and excluded.curriculum_role in ('practice', 'reference')
    and coalesce(items.required_for_completion, true)
    and cardinality(coalesce(items.skill_ids, '{}'::text[])) = 0
    and cardinality(coalesce(items.learning_objectives, '{}'::text[])) = 0
    and coalesce(nullif(btrim(items.content_version), ''), '1') = '1'
    and items.pass_pct is null
    and not exists (
      select 1 from public.content_item_revisions r
      where r.item_id = items.id and r.action not in ('created', 'source-sync')
    )
  )
  or (
    items.required_for_completion is null
    and excluded.required_for_completion is not null
  )
  or (
    items.kind = 'problem'
    and items.curriculum_role in ('core', 'reference')
    and excluded.curriculum_role = 'reference'
    and coalesce(items.required_for_completion, true)
    and cardinality(coalesce(items.skill_ids, '{}'::text[])) = 0
    and cardinality(coalesce(items.learning_objectives, '{}'::text[])) = 0
    and coalesce(nullif(btrim(items.content_version), ''), '1') = '1'
    and items.pass_pct is null
    and not exists (
      select 1 from public.content_item_revisions r
      where r.item_id = items.id and r.action not in ('created', 'source-sync')
    )
  )
  or (
    cardinality(coalesce(items.skill_ids, '{}'::text[])) = 0
    and cardinality(excluded.skill_ids) > 0
  )
  or (
    cardinality(coalesce(items.learning_objectives, '{}'::text[])) = 0
    and cardinality(excluded.learning_objectives) > 0
  )
  or (
    btrim(items.content_version) = ''
    and items.content_version is distinct from excluded.content_version
  )
  or (
    items.content_version = '1'
    and excluded.content_version <> '1'
    and not exists (
      select 1 from public.content_item_revisions r
      where r.item_id = items.id and r.action not in ('created', 'source-sync')
    )
  )
  or (items.pass_pct is null and excluded.pass_pct is not null)
)`,
);

const twoPointerArrayItems = itemRows
  .filter((item) => item.id.startsWith('prep-arrays-') && item.skillIds?.includes('two-pointers'))
  .map((item) => item.id);
if (twoPointerArrayItems.length) {
  L.push(`update public.items as items
set skill_ids = array_append(items.skill_ids, 'two-pointers')
where items.id in (${twoPointerArrayItems.map(q).join(', ')})
  and items.kind = 'problem'
  and items.skill_ids = array['arrays', 'array']::text[];`);
}

const reviewedSkillCorrections: Record<string, readonly string[]> = {
  'imp-56-squares-of-a-sorted-array': ['binary-search', 'two-pointers'],
  'prep-design-amount-of-new-area-painted-each-day': ['design', 'array'],
  'prep-design-dot-product-of-two-sparse-vectors': ['design'],
  'prep-hash-maps-remove-duplicate-contacts': ['hash-maps', 'hash-map'],
  'prep-linked-lists-find-intersection-of-two-lists': ['linked-lists', 'linked-list'],
  'prep-linked-lists-merge-two-sorted-lists': ['linked-lists', 'linked-list'],
  'prep-math-is-strobogrammatic-number': ['math'],
  'prep-math-log-two': ['math'],
  'prep-math-next-greater-element-iii': ['math'],
  'prep-matrices-min-distance-of-meeting-point': ['matrices', 'grid'],
  'prep-stacks-queues-trapping-rain-water': ['stacks-queues', 'stack'],
  'prep-streams-io-reverse-content-of-file-in-place': ['streams-io', 'design'],
  'prep-strings-longest-palindromic-substring': ['strings', 'string'],
  'prep-strings-reverse-words': ['strings', 'string'],
  'prep-strings-reverse-words-in-a-string': ['strings', 'string'],
  'prep-strings-shortest-way-to-form-string': ['strings', 'string', 'greedy'],
  'prep-strings-swap-adjacent-in-lr-string': ['strings', 'string'],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': ['trees', 'tree', 'linked-list'],
};
for (const [id, priorSkills] of Object.entries(reviewedSkillCorrections)) {
  const item = itemRows.find((row) => row.id === id);
  if (!item) throw new Error(`Missing reviewed skill correction item: ${id}`);
  const addedSkills = (item.skillIds ?? []).filter((skill) => !priorSkills.includes(skill));
  if (!addedSkills.length) throw new Error(`No reviewed skills added for ${id}`);
  L.push(`update public.items as items
set skill_ids = items.skill_ids || array[${addedSkills.map(q).join(', ')}]::text[]
where items.id = ${q(id)}
  and items.kind = 'problem'
  and items.skill_ids = array[${priorSkills.map(q).join(', ')}]::text[];`);
}

const historicalLessonBlocksMd5: Record<string, readonly string[]> = {
  'arrays-fixed-window': [
    '323bbd8416b1e0b8a891f6903c4b00a2',
    '35bac2372df5e714960a404bf3c58b4b',
    '55dc88a34ddec96aeade7b83b0b91a1d',
  ],
  'arrays-sliding-window-invariant': [
    '64aa24f88fbe242d927c5a20ca837a95',
    '7479e7df7c174329a526d8e55c3231a3',
    'a3d3e66cbbad19851d5a1a9531306888',
    'b23c79f84004ba115eacaca6f0286aa0',
  ],
  'arrays-sorting-invariants': [
    '4159deac8857bac60307b941bdde87e5',
    'c7e406785360821ce7bbb01317c055f1',
  ],
  'arrays-two-pointer-sorted': [
    '19ef016bb199a1495de99872eb3784dd',
    '20d9b660e634c1e8d76d664373289156',
    '42e431547fd8f0c345fd1f1cae4489ef',
    'efeddeaa17f7d5a5964fc90939332ce5',
    'f9db4a75b9d98ae3d0c3bb2c446e4050',
  ],
  'backtracking-choose-explore-unchoose': ['55a5f99a683eeb3b719538493d2f0c96'],
  'backtracking-pruning': ['90078e6952292a84d4e2339846332802'],
  'backtracking-recursion-tree': [
    '18d280dc8ce7a7b253e03b2f367ce67e',
    '6ec9f715bb2123d763da988a03c71b56',
    '70f78c94ae85722085cae8d8ebf7061e',
    'b8ac6e141d3907819c81e55817cfcf0b',
  ],
  'binary-search-boundaries-without-off-by-one': [
    '328d651dfb44f940c2b8d16af9e1aaa3',
    '5956a09d428929087b9f75e65ed4bfde',
    '6309f34e3242b44b3a8b4eec8435bc96',
    'c73e79280d986b5100ec44bd0b5136e8',
  ],
  'binary-search-monotonic-predicate': [
    '1ac25898a7049942d6a8fb067f834562',
    'a4ff92b1dd6bb1ebf3648847814043a6',
  ],
  'binary-search-on-the-answer': [
    '10168626f1058327f20c7bf59761c4bd',
    '6c979483d6de67f8a06963da96acf72e',
    '8e13b5037d2a6f109da029d4806aa0ab',
    '997db36f7bd1f428b0f85b9f2bcb1047',
    '99af899e7aadec34d6b25c292b30710c',
  ],
  'database-ranking-within-groups': [
    '1aac89d446a25394af63918644232394',
    '8027969fad92e760ce53a66e5d0cb0c4',
  ],
  'design-cache-invalidation': ['8c70f9354995121a1f8afa226efd9436'],
  'design-capacity-estimates': ['84781bc1f04a1b25177fc60c16e65b15'],
  'design-consistent-hashing': ['29a3822e902f4c956b65b824b5f3460e'],
  'design-constant-time-state': ['49d9b3bb2e4a9feeba5b7e660e887a9a'],
  'design-rate-limiters': ['38a98370bc670f4d1c9120b285c915ec'],
  'design-replication-quorums': ['393b864ac67c9e38734961b24a03da7e'],
  'design-token-buckets': ['6a8401a216c7e1af98857b87983f5198'],
  'dp-1d-tables': [
    '47e323c7c29e87d91ac2da265414ca6f',
    '591e640b637e38d91bc22f8a3ff74d78',
    'b0340dc25f7dc534291cc44f16dcb6fb',
    'd145f92ac1a6df251d3793a3610aff5f',
  ],
  'dp-2d-reconstruction': ['0731e381964393970110849becb780a3', '2b8543a2d9f931bad496db24a6a21e7c'],
  'dp-overlapping-subproblems': [
    '7f7ec5248c8480cf14adc0cf0652fe76',
    'b4b1ad204da9f1ae143e73a18c77f966',
    'c3096ce02964447976bef1efb16c4236',
    'f0e8757d67b1e0764f563cab427d86b9',
  ],
  'graphs-bfs-vs-dfs': [
    '4f7ec6f3d4dd0ffe29a8b2671088e07f',
    'a6d74781f04d2f92340688644da94bea',
    'b71f455536da671f260fe68539d68eed',
    'e35b214ca7893aa138f90ea62a7ea764',
  ],
  'graphs-cycles-topo': [
    '0a6a8b7e02a3b642b95fd18385135888',
    '43b097be4a434840d08084bbb2c50eb1',
    '8d9bd435dce96364601a417505b2c729',
    'a214d172a1f97dbbb8bd2966a4324670',
    'a5ee6b237d23e79997740bfd67546e00',
  ],
  'graphs-modeling': ['dbf36517cb0d2f23fc94fee0843c1112', 'e69aabf30543aa1569a7663eb66d074d'],
  'graphs-weighted-paths-and-trees': [
    '113db8d2659461a616f55c4cf6d857b1',
    '17cbd5a6aab3731f3d25734de708ad66',
    '7de8b9e9c8c0fb63abe0fa8e4aa1cc45',
    '7f48c043d258f3c42c8e12fa6842486b',
  ],
  'greedy-exchange-argument': [
    '290e684ea2e2e57bb078bb540778a23b',
    '7a62f1b6c11a352e55c74181a2242ff2',
    '9322041e8441cb87ee32997679bb1fb1',
    'dd1f5eca951522ed6c0aa1a7b5242abb',
  ],
  'greedy-interval-scheduling': [
    '255280198adc678822eddd0b9bb1ea57',
    '40bff6793ce40a4b0612f5afa82be3c1',
    'b3e4ce17fd690a27b27a0fe862e73385',
  ],
  'greedy-scheduling-wrong-heuristics': [
    '27c3a8a74f15c37340cd0228e95b75c9',
    'c49b347d30c9bdfc028d372fda608d29',
  ],
  'hash-maps-frequency-table': [
    '2f3ae5659c36392be56c8c0289ae3d47',
    'ba8b894493e487ef847f1da100fa030e',
  ],
  'heaps-invariant-sift': ['34ea193e1594d287a2bff477909e833a', 'eba8b707802550ac897a716d5213a08f'],
  'heaps-priority-queue-top-k': [
    '56c6d7467d1bcfa697e0ae122ed02e7c',
    '5d84facffc2ab119026062db18fa5cd0',
  ],
  'heaps-streaming-median': [
    '10d28ca9df608c5817bc99b689145af3',
    'f06c249674773db18fb42afaed8212c8',
  ],
  'intervals-sort-merge': ['36f54c7b3bb89611646da0f1ba2ebc9d', '65d90625b3f959e200cbe4c2093aab91'],
  'linked-lists-cycle-detection': [
    '3e344f7f03e573959f5142785a6479d9',
    '9166bbdb4b4f063e3a4f3b9d8bc3757c',
    'bec15067ca04e175b5e20342c196301f',
  ],
  'linked-lists-find-middle': [
    '907049030eec25c700a5bd00f78c218d',
    'd451cfa4c238265da3205d6329a1e35e',
    'dc80bfdbddf2bed453084a68263a3094',
    'ecd0eb347427c64862cf94435274bd3a',
  ],
  'linked-lists-save-next-first': [
    'bb3037ffa51a0b75995504af5ca60bce',
    'c3e9fdc68eaaa6b2947946f9b02d6b69',
  ],
  'math-binary-exponentiation': [
    '0575f2d17e6d6c5f931e989f29ca3e63',
    '37a2896544db035f9e41f71175af4e20',
    'adaf25f0b27951b21a2ed62f9b31612e',
  ],
  'matrices-staircase-elimination': [
    '459919a538d272dcbec731941f6e12ee',
    '80b4d7f303e0db3079761058c3d1833c',
  ],
  'pattern-2-coloring': ['7527f2aef07bdc4673d711d30df60998', 'e99102840bb111f329ca3f4ea5689a08'],
  'pattern-backtracking': ['2596a986a349614cda7779f32043746f', 'd957e4dce0e73a546e26532a5587f58a'],
  'pattern-bfs': ['c4973d4a81139471cf4ed62abbe1fb46', 'd496e041144384795f15b6e4f2b41fad'],
  'pattern-binary-search': ['22a09a5ee7e3aa157e1ae0fb9e2fa9a2', '613e5a4204a861872cb3742bbeddf561'],
  'pattern-bit-manipulation': [
    'c18a9510b9dd58c289b5c1e510ad1a91',
    'fec36c5e1831bb7c43f63d87f2611d0e',
  ],
  'pattern-cycle-detection': [
    '22063b44b6e354fcc6320bfc5e7c70ff',
    '5f7f022e00586db9619a60bfd6beef0c',
  ],
  'pattern-dfs': ['6efe6ae96391947ad1c8b78b3c04c4bf', '877cd33fa00b41bac14c8bacdee68897'],
  'pattern-dijkstra': [
    '2bfeb075be4666e00711ec50de679893',
    '997e1e05823913d9f41c9f61b5e6da45',
    'a5e880f1362a18252053cafb438571d4',
  ],
  'pattern-divide-and-conquer': [
    'a1df6f1ee4cad9719af3698eb8a52934',
    'de9c7a22fbfe16389801be89b27d96c6',
  ],
  'pattern-dp': [
    '224a5d1960d1efe78da61ed0d1e1994c',
    'ea62026f3a85703e3b5bd3012a67add7',
    'f62f6102fa6555100aa66da095f96500',
  ],
  'pattern-greedy': ['9831b08e98886a6271e4bd5f584ed327', 'b61caad958d4c806d16ee1e33782fc06'],
  'pattern-hash-map': ['0215322b3ab923e98483eafb98398eea', '0412d5fed7e92d94cc8a381807e66f9c'],
  'pattern-heap-top-k': [
    '314c344263dcd2d148c0f107ee218056',
    '43621557e3714704b55e1e0823555e9d',
    'b4dd4d40a06058c4dbe3c152c46ddf06',
  ],
  'pattern-intervals': ['04073d232b8c668eb2fcc19fe8dce902', '861724c4833fc1affa9bcd85e18a071e'],
  'pattern-linked-list-reversal': [
    '94e8f9a8d78dc6c58901b2e77d9c01b6',
    'c72448c9747334a6ee5f8bd8acce7b90',
  ],
  'pattern-monotonic-stack': [
    '6088cdd1ca3acffe66327db1935c3075',
    'da6aa8ededbaa08c12fccac02686be8d',
  ],
  'pattern-mst': ['1a0c3984b2f6e6667ca77d47094d207a', '5645ec091b2e46cadefed38826b14771'],
  'pattern-prefix-sum': ['4417ec7fce5630439930c586f08b419f', '712e620647509645efa2db7d31c1ccfb'],
  'pattern-sliding-window': [
    '37bc4cdf12f705c900f5f7d401824d9f',
    '51ceae7d3a636dd0b61f5f7286a39ecc',
    'a66c2edd748f635383566de2a0c32c08',
    'b0abf6309dd6833cfd96533ce4291ab3',
  ],
  'pattern-sorting': ['893b03e473ff29fcf62ec91b3af87e2b', 'ba29f11ec30df02ecd3d846e7d210017'],
  'pattern-topological-sort': [
    '503a5035f5929b1066593ae93f4878e7',
    '7f4f6ed06c68faecdd8e5d6b820e2f3e',
  ],
  'pattern-trie': ['3ffa3b2fa51dc2e829d2c8c9aaaf3629', 'c5a9da12a20b2f84bfb63ff6c3e1d927'],
  'pattern-two-pointers': ['37448b8e7e3da43b793f766a52152fce', 'e26fb828254f2dedf8d87325b2b4708a'],
  'pattern-union-find': ['10ded5155a42b8377b446ac41addf36c', 'ecce87564741caed0661c8221e6f3635'],
  'pointer-memory-level-one': [
    '328eb6c2d8ffb9b7df9e8f1a11fb8020',
    'b623924b9135f24319f8a504c22cf049',
  ],
  'pointer-memory-level-three': [
    '72a54cc1e0e70ab6f5c59053168d2855',
    'fa9585bf8235e6d571006d13009f2bf1',
  ],
  'pointer-memory-level-two': [
    '496cfb8e8c96c0d3f6447f998c08300e',
    'd329a790d0956bb279f5014550e81b3a',
  ],
  'pointer-memory-switching-paths': [
    '9d5c05abbd6bb9a5a805e63fd74a35f9',
    'da8768794e2e25dcec19ef1037b53f2e',
  ],
  'prefix-sum-running-history': [
    '779893e3d81484b5450a55ac7c4ba9ab',
    'ca9ef975b3c412ab4fa086bf44a37f58',
    'cb19e0ed889325d14959afc4a2180a28',
  ],
  'sliding-window-expand-contract': [
    '47f7375426e709bddb75b74c491c09bf',
    'd2bc76b365bda60ef88fb771a00ccd8f',
  ],
  'sorting-sort-scan-deduplicate': [
    '07a005270b3404926aaf25b249d3232f',
    'b7049961c2164525cfc652fdbba22603',
  ],
  'stacks-queues-lifo-invariants': [
    '2ba0293da8eba90278426ec26dbfe054',
    '6e9e69ee567b393dada12e866de0aa51',
    'e6c546467a769c13deca99b8c6fb948a',
  ],
  'streams-io-lazy-iteration': [
    '86f61cd180a6d4d68d2763c34b942af9',
    'd1dba38c4b3738831b8013ffa2e6c0e8',
  ],
  'strings-two-pointer-invariant': [
    '01ef99171d19540c6ea4bb757d577318',
    '86d6829cab5ab268912b2a450ac0a1d2',
  ],
  'trees-four-traversals': [
    '19690df6a99e537d108e8104a33e8f05',
    '49d1b9e35e15fc0ae9e4075eda281c40',
    '870a86c6d76865d698ad4b27bab4c69d',
    '9743948b368419ab0dad1088289ce5d5',
  ],
  'trees-recursion-subtree': [
    '528330f23c6d8dc50ef9871c1f509121',
    '9d888882dacaf5140de24b6cc1b593bd',
    'ab805a5c27fd92f94415d9c04e20ddaf',
  ],
  'trees-trie-tree-of-characters': [
    '43fcbd30c03e61c529f6f33b9dce95a5',
    'c188acd03c41e11a64615f56ac8af8f4',
  ],
  'tries-prefix-paths': ['00db23e80acddca1b2bd3d1c11dd3123', '2f739af2fbba3ed644c5a3be829976e5'],
};
const historicalLessonBlockRows = Object.entries(historicalLessonBlocksMd5).flatMap(
  ([id, digests]) => {
    const body = itemRows.find((row) => row.id === id)?.lessonBody;
    if (!body || typeof body !== 'object' || !('blocks' in body) || !Array.isArray(body.blocks)) {
      return [];
    }
    return [{ id, digests, blocks: body.blocks }];
  },
);
if (historicalLessonBlockRows.length) {
  L.push('with historical_lesson_blocks(item_id, prior_md5s, next_blocks) as (values');
  historicalLessonBlockRows.forEach((row, index) => {
    L.push(
      `  (${q(row.id)}, array[${row.digests.map(q).join(', ')}]::text[], ${jsonb(row.blocks)})${index === historicalLessonBlockRows.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{blocks}', historical_lesson_blocks.next_blocks, true),
    updated_at = now()
from historical_lesson_blocks
where items.id = historical_lesson_blocks.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and md5((items.lesson_body->'blocks')::text) = any(historical_lesson_blocks.prior_md5s);`);
  L.push('');
}

const notebookComicRows = itemRows.flatMap((item) => {
  const comic = NOTEBOOK_LESSON_AUTHORING_CONTENT[item.id]?.comic;
  if (!comic || item.kind !== 'reading') return [];
  const body = item.lessonBody;
  const blocks = body && typeof body === 'object' && 'blocks' in body ? body.blocks : undefined;
  if (!Array.isArray(blocks)) throw new Error(`Notebook comic has no lesson body: ${item.id}`);
  const warnings = blocks.filter((block) => block?.kind === 'callout' && block.tone === 'warn');
  if (warnings.length !== 1) {
    throw new Error(`Notebook comic requires one warning callout: ${item.id}`);
  }
  return [{ id: item.id, warning: warnings[0], comic }];
});
if (notebookComicRows.length) {
  L.push('with authored_notebook_comics(item_id, source_warning, comic) as (values');
  notebookComicRows.forEach((row, index) => {
    L.push(
      `  (${q(row.id)}, ${jsonb(row.warning)}, ${jsonb(row.comic)})${index === notebookComicRows.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}', authored_notebook_comics.comic, true),
    updated_at = now()
from authored_notebook_comics
where items.id = authored_notebook_comics.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and (
    select coalesce(jsonb_agg(block), '[]'::jsonb)
    from jsonb_array_elements(
      case
        when jsonb_typeof(items.lesson_body->'blocks') = 'array'
          then items.lesson_body->'blocks'
        else '[]'::jsonb
      end
    ) as block
    where block->>'kind' = 'callout' and block->>'tone' = 'warn'
  ) = jsonb_build_array(authored_notebook_comics.source_warning)
  and not (items.lesson_body ? 'notebookComic');`);
  L.push('');
}

const slidingWindowComic = NOTEBOOK_LESSON_AUTHORING_CONTENT['pattern-sliding-window']?.comic;
if (!slidingWindowComic) {
  throw new Error('Sliding-window lesson correction is missing its authored content');
}
const oldBinaryBoundaryCode = authoredLessonField('binary-search-boundaries-without-off-by-one', [
  'blocks',
  4,
  'code',
])
  .replace(
    '// boundary, including len(a), stays in [lo, hi]',
    '// invariant: answer is in [lo, hi)',
  )
  .replace('// lo <= mid < hi for slice indices', '// lo <= mid < hi, no overflow')
  .replace(
    '// first index with a[i] >= target, or len(a)',
    '// lo == hi: first index with a[i] >= target',
  );
const firstTrueCode = authoredLessonField('binary-search-monotonic-predicate', [
  'blocks',
  4,
  'code',
]);
const oldFirstTrueCode = firstTrueCode.replace(
  '// Requires 0 <= lo <= hi so midpoint arithmetic stays in range.\n',
  '',
);
if (oldFirstTrueCode === firstTrueCode) {
  throw new Error('Missing firstTrue precondition in authored lesson');
}
const exactLessonFieldCorrections = [
  {
    itemId: 'pattern-sliding-window',
    path: ['blocks', 1, 'text'],
    previous:
      'Whenever you measure the answer the window is valid — expand freely, but shrink from the left until the constraint holds before `best` is allowed to look.',
    guardPath: ['blocks', 1, 'title'],
    guardValue: 'The invariant',
  },
  {
    itemId: 'arrays-two-pointer-sorted',
    path: ['blocks', 6, 'items', 0],
    previous:
      '**Converging** — pointers start at opposite ends and move toward each other. Needs sorted (or otherwise ordered) data: pair sums, palindrome checks, container-with-most-water.',
    guardPath: ['blocks', 6, 'kind'],
    guardValue: 'list',
  },
  {
    itemId: 'arrays-sliding-window-invariant',
    path: ['blocks', 5, 'text'],
    previous:
      'The shrink condition decides the problem you are solving. Shrink _while invalid_ to find the **longest** valid window; shrink _while still valid_ to find the **shortest** one. Getting this backwards is the classic sliding-window bug.',
    guardPath: ['blocks', 5, 'title'],
    guardValue: 'Which direction do you shrink?',
  },
  {
    itemId: 'arrays-sliding-window-invariant',
    path: ['blocks', 7, 'items', 1],
    previous:
      '**Shortest / smallest** — grow until _P_ first holds, then shrink as far as it still holds, measuring each step.',
    guardPath: ['blocks', 7, 'kind'],
    guardValue: 'list',
  },
  {
    itemId: 'arrays-sliding-window-invariant',
    path: ['blocks', 8, 'points', 2],
    previous:
      'Shrink-while-invalid finds the longest window; shrink-while-valid finds the shortest.',
    guardPath: ['blocks', 8, 'kind'],
    guardValue: 'keyPoints',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['summary'],
    previous: 'One loop invariant kills every off-by-one: the answer always lives in [lo, hi).',
    guardPath: ['kind'],
    guardValue: 'lesson',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['blocks', 2, 'text'],
    previous:
      'Use `[lo, hi)` — `lo` included, `hi` excluded. Start with `lo, hi := 0, len(a)`. The invariant you protect on every iteration: _the answer is somewhere in `[lo, hi)`_. When `lo == hi` the window is empty, the loop ends, and `lo` **is** the answer.',
    guardPath: ['blocks', 2, 'kind'],
    guardValue: 'prose',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['blocks', 3, 'items', 0],
    previous: '**`mid := lo + (hi-lo)/2`** — biased low, so `lo <= mid < hi`; never overflows.',
    guardPath: ['blocks', 3, 'kind'],
    guardValue: 'list',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['blocks', 3, 'items', 2],
    previous: '**Answer could be `mid`?** move `hi = mid` (keep `mid`, `hi` is excluded anyway).',
    guardPath: ['blocks', 3, 'kind'],
    guardValue: 'list',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['blocks', 4, 'code'],
    previous: oldBinaryBoundaryCode,
    guardPath: ['blocks', 4, 'kind'],
    guardValue: 'code',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['blocks', 9, 'points', 0],
    previous: 'Commit to `[lo, hi)` and state the invariant "answer is in `[lo, hi)`" out loud.',
    guardPath: ['blocks', 9, 'kind'],
    guardValue: 'keyPoints',
  },
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    path: ['blocks', 9, 'points', 1],
    previous:
      '`mid = lo + (hi-lo)/2` is biased low and overflow-safe; pair it with `lo = mid+1` / `hi = mid`.',
    guardPath: ['blocks', 9, 'kind'],
    guardValue: 'keyPoints',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['summary'],
    previous: 'Any question that flips from no to yes exactly once can be binary searched.',
    guardPath: ['kind'],
    guardValue: 'lesson',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['blocks', 0, 'text'],
    previous:
      'Most people learn binary search as "find a number in a sorted array." That is the smallest, least interesting case. The real idea: if you can ask a **yes/no question** whose answer flips from _no_ to _yes_ exactly once as you scan an ordered domain, you can find that flip point in `O(log n)` questions.',
    guardPath: ['blocks', 0, 'kind'],
    guardValue: 'prose',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['blocks', 2, 'text'],
    previous:
      'Call the question `pred(x)`. The one requirement is **monotonicity**: once `pred` becomes true it stays true. So the domain looks like `false false false | true true true`, and your whole job is to find the boundary — the **first** `x` where `pred(x)` is true.',
    guardPath: ['blocks', 2, 'kind'],
    guardValue: 'prose',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['blocks', 3, 'title'],
    previous: 'The only precondition',
    guardPath: ['blocks', 3, 'kind'],
    guardValue: 'callout',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['blocks', 3, 'text'],
    previous:
      'Binary search needs a monotonic predicate, not a sorted array. Sortedness is just the most common way to hand you monotonicity for free.',
    guardPath: ['blocks', 3, 'kind'],
    guardValue: 'callout',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['blocks', 4, 'code'],
    previous: oldFirstTrueCode,
    guardPath: ['blocks', 4, 'kind'],
    guardValue: 'code',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    path: ['blocks', 8, 'points', 2],
    // The authored lesson gained a warning callout before its key points.
    authoredPath: ['blocks', 9, 'points', 2],
    previous: 'Write the boundary finder once; every problem becomes "what is my `pred`?".',
    guardPath: ['blocks', 8, 'kind'],
    guardValue: 'keyPoints',
  },
] as const;
function authoredLessonField(itemId: string, path: readonly (string | number)[]): string {
  let value: unknown = itemRows.find((item) => item.id === itemId)?.lessonBody;
  for (const part of path) {
    if (!value || typeof value !== 'object') {
      throw new Error(`Missing authored lesson field: ${itemId} ${path.join('.')}`);
    }
    value = (value as Record<string, unknown>)[String(part)];
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Missing authored lesson field: ${itemId} ${path.join('.')}`);
  }
  return value;
}
for (const correction of exactLessonFieldCorrections) {
  const path = `{${correction.path.join(',')}}`;
  const guardPath = `{${correction.guardPath.join(',')}}`;
  L.push(`update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '${path}', ${jsonb(authoredLessonField(correction.itemId, 'authoredPath' in correction ? correction.authoredPath : correction.path))}, false),
    updated_at = now()
where items.id = ${q(correction.itemId)}
  and items.kind = 'reading'
  and items.lesson_body #>> '${guardPath}' = ${q(correction.guardValue)}
  and items.lesson_body #>> '${path}' = ${q(correction.previous)};`);
  L.push('');
}
for (const correction of [
  {
    itemId: 'binary-search-boundaries-without-off-by-one',
    previous: 'One loop invariant kills every off-by-one: the answer always lives in [lo, hi).',
  },
  {
    itemId: 'binary-search-monotonic-predicate',
    previous: 'Any question that flips from no to yes exactly once can be binary searched.',
  },
]) {
  L.push(
    [
      'update public.items as items',
      'set summary = ' + q(authoredLessonField(correction.itemId, ['summary'])) + ',',
      '    updated_at = now()',
      'where items.id = ' + q(correction.itemId),
      "  and items.kind = 'reading'",
      '  and items.summary = ' + q(correction.previous) + ';',
    ].join('\n'),
  );
  L.push('');
}
const oldSlidingWindowComic = {
  title: 'The greedy window',
  panels: [
    {
      speaker: 'a',
      mood: 'smug',
      code: 'sum += nums[right]',
      output: 'window=[2 1 5 1] sum=9',
      bubble: 'Grow only! Bigger window, bigger best — the limit can wait until the end.',
    },
    {
      speaker: 'b',
      mood: 'worried',
      code: 'best = right - left + 1',
      output: 'best=6 (sum=14, limit=7)',
      bubble: 'My champion window is illegal — I never evicted when sum blew past 7!',
    },
  ],
};
L.push(`update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}', ${jsonb(slidingWindowComic)}, false),
    updated_at = now()
where items.id = 'pattern-sliding-window'
  and items.kind = 'reading'
  and items.lesson_body->'notebookComic' = ${jsonb(oldSlidingWindowComic)};`);
L.push('');

const oldNotebookComicCorrections = [
  {
    itemId: 'pattern-bit-manipulation',
    previous: {
      title: 'The midpoint wrap',
      panels: [
        {
          speaker: 'a',
          mood: 'smug',
          code: 'mid := (lo + hi) / 2',
          output: 'mid=5',
          bubble: 'Average of two indexes — sixth-grade math, nothing can go wrong!',
        },
        {
          speaker: 'b',
          mood: 'worried',
          code: 'lo, hi = 2, math.MaxInt',
          output: 'mid=-4611686018427387903',
          bubble: 'lo+hi wrapped negative! lo + (hi-lo)/2 never overflows.',
        },
      ],
    },
  },
  {
    itemId: 'pattern-union-find',
    previous: {
      title: 'The tall-tree trap',
      panels: [
        {
          speaker: 'a',
          mood: 'smug',
          code: 'parent[find(b)] = find(a)',
          output: 'merged!',
          bubble: 'Skipped the size check — union still merges fine without it!',
        },
        {
          speaker: 'b',
          mood: 'worried',
          code: 'find(n - 1)',
          output: '999999 parent hops later…',
          bubble: 'Every union hung the big tree under the small one — find is O(n) now!',
        },
      ],
    },
  },
  {
    itemId: 'pattern-dijkstra',
    previous: {
      title: 'The negative edge',
      panels: [
        {
          speaker: 'a',
          mood: 'smug',
          code: 'addEdge(2, 3, -5)',
          output: 'dist[3] = 4',
          bubble: 'Dijkstra is greedy and fast — one little negative edge cannot hurt!',
        },
        {
          speaker: 'b',
          mood: 'worried',
          code: 'bellmanFord(g, 0)',
          output: 'dist[3] = -1',
          bubble: 'Node 3 settled before the -5 edge was seen — Dijkstra never rechecks!',
        },
      ],
    },
  },
] as const;
for (const correction of oldNotebookComicCorrections) {
  const nextComic = NOTEBOOK_LESSON_AUTHORING_CONTENT[correction.itemId]?.comic;
  if (!nextComic) throw new Error(`Notebook comic correction is missing: ${correction.itemId}`);
  L.push(`update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}', ${jsonb(nextComic)}, false),
    updated_at = now()
where items.id = ${q(correction.itemId)}
  and items.kind = 'reading'
  and items.lesson_body->'notebookComic' = ${jsonb(correction.previous)};`);
  L.push('');
}

const notebookContentRows = itemRows.flatMap((item) => {
  const body = item.lessonBody;
  if (!body || typeof body !== 'object' || !('notebookContent' in body)) return [];
  if (!('blocks' in body) || !Array.isArray(body.blocks)) {
    throw new Error(`Notebook content has no lesson blocks: ${item.id}`);
  }
  return [{ id: item.id, blocks: body.blocks, content: body.notebookContent }];
});
if (notebookContentRows.length) {
  L.push('with authored_notebook_content(item_id, source_blocks, content) as (values');
  notebookContentRows.forEach((row, index) => {
    L.push(
      `  (${q(row.id)}, ${jsonb(row.blocks)}, ${jsonb(row.content)})${index === notebookContentRows.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookContent}', authored_notebook_content.content, true),
    updated_at = now()
from authored_notebook_content
where items.id = authored_notebook_content.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and items.lesson_body->'blocks' = authored_notebook_content.source_blocks
  and not (items.lesson_body ? 'notebookContent');`);
  L.push('');
}

const lessonBookRows = itemRows.flatMap((item) => {
  const body = item.lessonBody;
  if (!body || typeof body !== 'object' || !('lessonBook' in body)) return [];
  if (!('blocks' in body) || !Array.isArray(body.blocks)) {
    throw new Error(`Lesson book has no lesson blocks: ${item.id}`);
  }
  return [{ id: item.id, blocks: body.blocks, book: body.lessonBook }];
});
if (lessonBookRows.length) {
  L.push('with authored_lesson_book(item_id, source_blocks, book) as (values');
  lessonBookRows.forEach((row, index) => {
    L.push(
      `  (${q(row.id)}, ${jsonb(row.blocks)}, ${jsonb(row.book)})${index === lessonBookRows.length - 1 ? '' : ','}`,
    );
  });
  L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{lessonBook}', authored_lesson_book.book, true),
    updated_at = now()
from authored_lesson_book
where items.id = authored_lesson_book.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and items.lesson_body->'blocks' = authored_lesson_book.source_blocks
  and items.lesson_body->'lessonBook' is distinct from authored_lesson_book.book;`);
  L.push('');
}

// Deliberately NOT gated on `sourceManagedItem`. That guard stops the seed
// overwriting an admin's *content* edit, but these ids are duplicate routes the
// catalog maps away to a curated twin — retiring one is not an edit to keep. It
// also never held: an import writes an `updated` revision milliseconds after
// `created`, so the guard tripped on every imported duplicate and this statement
// retired nothing. That is how the trailing-hyphen twin of
// `prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation`
// stayed published (see db/migrations/205).
L.push(`update public.items as items
set archived_at = coalesce(archived_at, now()),
    published_at = null
where items.id = any(${idArr(Object.keys(LEGACY_ITEM_ALIASES))});`);
L.push('');

// The built-in packs' navigation aliases, for the API's alias resolver
// (backend/internal/platform/itemalias/foundation.go pins these rows).
insert(
  'public.item_aliases',
  'retired_id, canonical_id',
  Object.entries(FOUNDATION_ITEM_ALIASES)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([retired, canonical]) => `(${q(retired)}, ${q(canonical)})`),
  'retired_id',
  `do update set canonical_id = excluded.canonical_id
where item_aliases.canonical_id is distinct from excluded.canonical_id`,
);

const monorepoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(monorepoRoot, 'backend');
const embedPath = join(backendRoot, 'db', 'seeds', 'content_seed.sql');
L.push(
  ...retiredItemsStatement(
    retiredBuiltInItems(
      existsSync(embedPath) ? readFileSync(embedPath, 'utf8') : '',
      itemRows.map((item) => item.id),
      Object.keys(LEGACY_ITEM_ALIASES),
    ),
  ),
);

const solutionLanguages = new Map<string, Set<string>>();
for (const solution of solRows) {
  const languages = solutionLanguages.get(solution.problemId) ?? new Set<string>();
  languages.add(solution.lang);
  solutionLanguages.set(solution.problemId, languages);
}
const incompleteLanguagePorts = problemRows.flatMap((problem) => {
  const languages = solutionLanguages.get(problem.id);
  return languages?.has('java') && languages.has('python') ? [] : [problem.id];
});
if (incompleteLanguagePorts.length) {
  throw new Error(`Missing Java/Python solutions: ${incompleteLanguagePorts.join(', ')}`);
}

L.push(`do $$
begin
  if exists (
    select 1
    from unnest(${idArr(problemRows.map((problem) => problem.id))}) as seeded(problem_id)
    where not exists (
      select 1 from public.solutions
      where problem_id = seeded.problem_id and language = 'java'
    )
    or not exists (
      select 1 from public.solutions
      where problem_id = seeded.problem_id and language = 'python'
    )
  ) then
    raise exception 'content seed requires Java and Python solutions for every seeded problem';
  end if;
end $$;`);
L.push('');
L.push(`-- Default non-Easy seeded problems to Pro read-tier preview on fresh insert,
-- preserving existing paywalls and manual overrides on previously present problems.
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
select 'problem', p.id, 'premium_content', true
from public.problems p
where p.extension_pack_id is null
  and lower(btrim(coalesce(p.difficulty, ''))) <> 'easy'
  and not exists (select 1 from pg_temp._pre_seed_problems pre where pre.id = p.id)
on conflict (ref_type, ref_id) do nothing;

drop table if exists pg_temp._pre_seed_problems;`);
L.push('');
L.push('commit;');
L.push('');

const sql = L.join('\n');

const { check } = parseArgs(process.argv.slice(2), ['--check']);
const counts =
  `${courseRows.length} courses, ${storyRegionRows.length} story regions, ${topicRows.length} topics, ` +
  `${problemRows.length} problems, ${animRows.length} animation variants, ${solRows.length} solutions, ` +
  `${quizQRows.length} quiz questions, ${choiceRows.length} choices, ${itemRows.length} items, ${tagSet.size} tags`;

emit([[embedPath, sql, 'backend/db/seeds/content_seed.sql']], {
  check,
  runCommand: 'export-content-sql',
  summary: check
    ? `✓ content seed up to date (${counts}).`
    : `✓ wrote backend/db/seeds/content_seed.sql — ${counts}.`,
});
