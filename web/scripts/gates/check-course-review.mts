import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import variants from '@linear-anim/animations/problemVariants.json';
import type { PackCurriculum, PackLesson } from '@linearbits/sdk/plugin';
import { builtInCourseSources } from '@/content/builtInCourseSources';
import type { LessonDef } from '@/content/lessons/types';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { installedPluginPacks, packCourseNavigation } from '@/lib/extensions/installedPackContent';
import { learnerCatalog } from '@/plugins/authoringCatalog.testSupport';
import { DISCOVERED_PACK_CURRICULA } from '@/plugins/_generated/discoveredCurricula';
import { lessonBookProblems } from '../lib/packLessonBookChecks.mts';

type ReviewItem = { id: string; assets: string[]; similarIds: string[] };
type ReviewProblem = ReviewItem & { owner: 'course' | 'library'; animationIds: string[] };
type CourseReview = {
  schema: 1;
  packId: string;
  lessons: ReviewItem[];
  problems: ReviewProblem[];
  checkpoints: string[];
};

const require = createRequire(import.meta.url);
const assetNames = new Set([
  'animate',
  'brief',
  'comic',
  'definition',
  'doodles',
  'game',
  'memory-card',
  'memory-room',
  'quiz',
  'reference',
  'solution',
]);
const ownedLessonAssets = ['animate', 'comic', 'definition', 'doodles', 'game', 'quiz'];
const ownedProblemAssets = ['animate', 'brief', 'doodles', 'reference', 'solution'];
const builtInPackIds = ['data-structures', 'algorithms', 'design'];
const animationVariants = variants.variants as Record<string, { animations: string[] }>;
const animationsByVariant = new Map(
  Object.values(animationVariants).flatMap(({ animations }) =>
    animations.map((id) => [id, animations] as const),
  ),
);
const curriculaById = new Map<string, PackCurriculum>(
  DISCOVERED_PACK_CURRICULA.map(({ curriculum }) => [curriculum.packId, curriculum]),
);
const extensionPackIds = installedPluginPacks
  .filter(({ id }) => curriculaById.has(id))
  .map(({ id }) => id);

function readPackJson<T>(packId: string, entry: string): T {
  return JSON.parse(
    readFileSync(require.resolve(`@linearbits/course-${packId}/${entry}`), 'utf8'),
  ) as T;
}

function unique(values: readonly string[], label: string): void {
  assert.ok(Array.isArray(values), label);
  assert.ok(
    values.every((value) => typeof value === 'string' && value.trim() === value && value),
    label,
  );
  assert.equal(new Set(values).size, values.length, label);
}

function sameIds(actual: readonly string[], expected: Iterable<string>, label: string): void {
  assert.deepEqual([...actual].sort(), [...new Set(expected)].sort(), label);
}

const reviews = [...builtInPackIds, ...extensionPackIds].map((packId) => {
  const review = readPackJson<CourseReview>(packId, 'review');
  assert.equal(review.schema, 1, packId);
  assert.equal(review.packId, packId, 'review must belong to its package');
  unique(
    [...review.lessons, ...review.problems].map(({ id }) => id).concat(review.checkpoints),
    `${packId}: duplicate or invalid item ID`,
  );
  for (const entry of [...review.lessons, ...review.problems]) {
    const label = `${packId}/${entry.id}`;
    unique(entry.assets, `${label}: assets`);
    unique(entry.similarIds, `${label}: Similar targets`);
    assert.ok(
      entry.assets.every((asset) => assetNames.has(asset)),
      `${label}: unknown asset kind`,
    );
    assert.ok(!entry.similarIds.includes(entry.id), `${label}: self-referencing Similar link`);
  }
  return review;
});
const reviewedIds = new Set(
  reviews.flatMap(({ lessons, problems, checkpoints }) => [
    ...lessons.map(({ id }) => id),
    ...problems.map(({ id }) => id),
    ...checkpoints,
  ]),
);
const reviewedProblemIds = new Set(
  reviews.flatMap(({ problems }) => problems.map(({ id }) => learnerCatalog.getItem(id)?.id ?? id)),
);
for (const { packId, lessons, problems } of reviews) {
  for (const { id, similarIds } of [...lessons, ...problems]) {
    for (const related of similarIds) {
      assert.ok(
        reviewedIds.has(related) || learnerCatalog.getItem(related),
        `${packId}/${id}: unknown Similar target ${related}`,
      );
    }
  }
}

function checkBuiltIn(review: CourseReview): void {
  const { packId, lessons, problems, checkpoints } = review;
  const source = builtInCourseSources.find(({ track }) => track.id === packId);
  assert.ok(source, `${packId}: missing course source`);
  const authoredLessons = readPackJson<{ entries: LessonDef[] }>(packId, 'lessons').entries;
  const notebooks = readPackJson<Record<string, Record<string, unknown>>>(packId, 'notebooks');
  const lessonGames = readPackJson<Record<string, string>>(packId, 'lesson-games');
  const lessonStudy = readPackJson<
    Record<
      string,
      {
        animation?: NonNullable<PackLesson['book']>['animation'];
        doodles?: NonNullable<PackLesson['book']>['doodles'];
      }
    >
  >(packId, 'lesson-study');
  sameIds(
    lessons.map(({ id }) => id),
    authoredLessons.map(({ id }) => id),
    `${packId}: lessons`,
  );
  sameIds(
    checkpoints,
    ['checkpoints', 'quests'].flatMap((entry) =>
      readPackJson<{ entries: { id: string }[] }>(packId, entry).entries.map(({ id }) => id),
    ),
    `${packId}: checkpoints and quests`,
  );
  const authoredById = new Map(authoredLessons.map((lesson) => [lesson.id, lesson]));
  const builtInItemIds = new Set([
    ...lessons.map(({ id }) => id),
    ...problems.map(({ id }) => id),
    ...checkpoints,
  ]);
  for (const { id, assets, similarIds } of lessons) {
    const label = `${packId}/${id}`;
    for (const asset of ownedLessonAssets) {
      assert.ok(assets.includes(asset), `${label}: missing ${asset}`);
    }
    const rawLesson = authoredById.get(id);
    assert.ok(rawLesson, `${label}: missing authored lesson`);
    const nb = (notebooks[id] ?? {}) as {
      definition?: NonNullable<PackLesson['book']>['definition'];
      anatomy?: NonNullable<PackLesson['book']>['anatomy'];
      nestedCircles?: NonNullable<PackLesson['book']>['nestedCircles'];
      verbFlow?: NonNullable<PackLesson['book']>['verbFlow'];
      comic?: NonNullable<PackLesson['book']>['comic'];
      quiz?: { questions?: NonNullable<PackLesson['book']>['quiz'] };
    };
    const study = lessonStudy[id];
    assert.ok(
      study?.animation && study?.doodles,
      `${label}: missing lesson-study animation or doodles`,
    );
    assert.ok(lessonGames[id], `${label}: missing lesson-games entry`);
    const assembled: PackLesson = {
      id: rawLesson.id,
      title: rawLesson.title,
      ...(rawLesson.summary !== undefined ? { summary: rawLesson.summary } : {}),
      ...(rawLesson.estimatedMinutes !== undefined
        ? { estimatedMinutes: rawLesson.estimatedMinutes }
        : {}),
      contentVersion: '1.0.0',
      blocks: rawLesson.blocks.filter(
        (
          block,
        ): block is Exclude<
          (typeof rawLesson.blocks)[number],
          { kind: 'problemRef' | 'media' | 'embed' | 'html' }
        > =>
          block.kind !== 'problemRef' &&
          block.kind !== 'media' &&
          block.kind !== 'embed' &&
          block.kind !== 'html',
      ),
      book: {
        ...(nb.definition ? { definition: nb.definition } : {}),
        ...(nb.anatomy ? { anatomy: nb.anatomy } : {}),
        ...(nb.nestedCircles ? { nestedCircles: nb.nestedCircles } : {}),
        ...(nb.verbFlow ? { verbFlow: nb.verbFlow } : {}),
        ...(nb.comic ? { comic: nb.comic } : {}),
        ...(nb.quiz?.questions ? { quiz: nb.quiz.questions } : {}),
        animation: study.animation,
        doodles: study.doodles,
        game: lessonGames[id],
        ...(similarIds.length ? { similar: similarIds.slice(0, 6) } : {}),
      },
    };
    const errs = lessonBookProblems(assembled, builtInItemIds);
    assert.deepEqual(errs, [], `${label}: ${errs.join('; ')}`);
  }
  const referenced = authoredLessons.flatMap(({ blocks }) =>
    blocks.flatMap((block) => (block.kind === 'problemRef' ? [block.itemId] : [])),
  );
  const placed = [
    ...source.courses.map(({ id }) => ({ courseId: id, topicIds: undefined })),
    ...source.categories.flatMap(({ sources }) => sources),
  ].flatMap(({ courseId, topicIds }) =>
    (learnerCatalog.getCourse(courseId)?.topics ?? [])
      .filter(({ id }) => !topicIds || topicIds.includes(id))
      .flatMap(({ items }) => items.filter(({ kind }) => kind === 'problem').map(({ id }) => id)),
  );
  const canonicalProblemId = (id: string) => {
    const problem = learnerCatalog.getItem(id);
    assert.ok(problem?.kind === 'problem', `${packId}: invalid practice reference ${id}`);
    return problem.id;
  };
  const placedIds = new Set(placed.map(canonicalProblemId));
  const expected = new Set([...placedIds, ...referenced.map(canonicalProblemId)]);
  const reviewed = new Set(problems.map(({ id }) => learnerCatalog.getItem(id)?.id));
  // A lesson may link a problem another installed course places and reviews.
  const reviewedElsewhere = (id: string) => !placedIds.has(id) && reviewedProblemIds.has(id);
  assert.deepEqual(
    [...expected].filter((id) => !reviewed.has(id) && !reviewedElsewhere(id)),
    [],
    `${packId}: unreviewed practice placements`,
  );
  for (const { id, owner, animationIds, assets } of problems) {
    const label = `${packId}/${id}`;
    const item = learnerCatalog.getItem(id);
    assert.ok(item?.kind === 'problem', `${label}: unavailable practice problem`);
    assert.equal(owner, 'library', `${label}: shared problem must use its library identity`);
    if (assets.includes('animate')) assert.ok(animationIds.length > 0, `${label}: missing replay`);
    unique(animationIds, `${label}: animation IDs`);
    if (item.pluginId && getPluginMeta(item.pluginId)) {
      assert.deepEqual(
        animationIds,
        animationVariants[item.pluginId]?.animations ??
          animationsByVariant.get(item.pluginId) ?? [item.pluginId],
        `${label}: animation manifest differs from the running library`,
      );
    }
  }
}

function checkExtension(review: CourseReview): void {
  const { packId, lessons, problems, checkpoints } = review;
  const pack = installedPluginPacks.find(({ id }) => id === packId);
  const curriculum = curriculaById.get(packId);
  assert.ok(pack && curriculum, `${packId}: missing Learn registration`);
  assert.equal(curriculum.version, pack.version, `${packId}: curriculum version`);
  for (const { id } of curriculum.courses)
    assert.ok(packCourseNavigation.has(id), `${packId}: missing navigation for ${id}`);
  const topics = curriculum.courses.flatMap((course) => course.topics);
  const authoredLessons = topics.flatMap((topic) => topic.lessons ?? []);
  sameIds(
    lessons.map(({ id }) => id),
    authoredLessons.map(({ id }) => id),
    `${packId}: lessons`,
  );
  sameIds(
    problems.map(({ id }) => id),
    topics.flatMap(({ problems }) => problems.map(({ id }) => id)),
    `${packId}: practice`,
  );
  sameIds(
    checkpoints,
    topics.flatMap(({ checkpoints }) => (checkpoints ?? []).map(({ id }) => id)),
    `${packId}: checkpoints`,
  );
  const lessonById = new Map(authoredLessons.map((lesson) => [lesson.id, lesson]));
  for (const { id, assets, similarIds } of lessons) {
    for (const asset of ownedLessonAssets)
      assert.ok(assets.includes(asset), `${id}: missing ${asset}`);
    assert.deepEqual(
      similarIds,
      lessonById.get(id)?.book?.similar ?? [],
      `${id}: Similar differs from the course source`,
    );
  }
  const registered = new Map((pack.problems ?? []).map((entry) => [entry.meta.id, entry]));
  for (const { id, owner, animationIds, assets, similarIds } of problems) {
    const registration = registered.get(id);
    assert.ok(
      registration && owner === 'course',
      `${id}: missing course-owned practice registration`,
    );
    for (const asset of ownedProblemAssets)
      assert.ok(assets.includes(asset), `${id}: missing ${asset}`);
    assert.deepEqual(
      similarIds,
      registration.study?.similar ?? [],
      `${id}: Similar differs from the runtime registry`,
    );
    const registeredIds: readonly string[] = pack.variants?.find(
      ({ problemId }) => problemId === id,
    )?.animations ?? [id];
    assert.deepEqual(animationIds, registeredIds, `${id}: replay registration`);
    for (const animationId of animationIds) {
      assert.ok(registered.has(animationId), `${animationId}: missing registered animation`);
    }
  }
}

for (const review of reviews) {
  if (extensionPackIds.includes(review.packId)) checkExtension(review);
  else checkBuiltIn(review);
  console.log(
    `${review.packId}: ${review.lessons.length} lessons, ${review.problems.length} problems, ${review.checkpoints.length} checkpoints`,
  );
}
