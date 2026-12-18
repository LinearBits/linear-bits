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
import { existsSync, readFileSync } from 'node:fs';
import { emit, parseArgs } from '../lib/generated.mjs';
import { assertContentSiblingsPinned } from '../../../scripts/lib/siblingPins.mjs';
import { retiredBuiltInItems, retiredItemsStatement } from './contentSeedRetiredItems.mjs';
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
import {
  bool,
  cleanText,
  compactStrings,
  familyOf,
  groupOf,
  idArr,
  jsonb,
  num,
  q,
  solutionLanguage,
  textArr,
  type ChoiceRow,
  type ItemRow,
  type QRow,
  type SolRow,
} from './lib/exportContentSqlHelpers.mts';
import { emitSolutionReconciliationSql } from './lib/exportContentSqlSolutions.mts';
import { emitLegacyQuizCorrectionsSql } from './lib/exportContentSqlQuizCorrections.mts';
import { emitLessonAndSkillReconciliationSql } from './lib/exportContentSqlLessonCorrections.mts';

assertContentSiblingsPinned('export-content-sql');

const prepComplexity = new Map(
  PREP_DATA.map((p) => [p.id, { time: p.time ?? null, space: p.space ?? null }]),
);

// External source URLs are not product content; retain only product-owned URLs during reconciliation.
const EXTERNAL_SOURCE_URL_PATTERN = "'^https?://'";
const OWN_SOURCE_URL_PATTERN = "'^https?://(linearpad\\.linearbits\\.com|linearbits\\.com)(/|$)'";

// ---- Collect problems from every plugin group (first registration wins) ----
// The simulator-backed corpus: a prep simulator's own quiz replaces the sync
// scene plugin's fallback quiz, and the seed must carry what learners see.
const plugins = await loadRunnerCompatibilityPlugins();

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

const itemRows: ItemRow[] = catalog.items.map((it) => {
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
          const item = question as {
            id: string;
            prompt: string;
            explain?: string;
            highlights?: string[];
            choices: Array<{ label: string; correct?: boolean; icon?: string }>;
          };
          return {
            id: item.id,
            prompt: item.prompt,
            explain: item.explain ?? '',
            ...(item.highlights?.length ? { highlights: item.highlights } : {}),
            choices: item.choices.map((choice) => ({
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

emitSolutionReconciliationSql(L, solRows);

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

emitLegacyQuizCorrectionsSql(L, quizQRows, choiceRows);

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

emitLessonAndSkillReconciliationSql(L, itemRows);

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
