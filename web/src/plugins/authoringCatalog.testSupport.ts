import type { PackCurriculum, PackLesson } from '@linearbits/sdk/plugin';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { attachPatternQuests } from '@/content/attachPatternQuests';
import { buildCatalog, LEGACY_ITEM_ALIASES, type BuildCatalogOptions } from '@/content/catalog';
import { packCourseMoves } from '@/lib/content/courseContinuity';
import { curatedCourses } from '@/content/courses';
import { omitPromotedReferenceProblems } from '@/content/foundationCourses';
import { mergeCourses } from '@/content/mergeCourses';
import type { CourseDef, ItemDef } from '@/content/types';
import { IMPORTED_COURSES, PREP_COURSES } from './_generated/courses';
import { DISCOVERED_PACK_CURRICULA } from './_generated/discoveredCurricula';

const installedPackCurricula: readonly PackCurriculum[] = DISCOVERED_PACK_CURRICULA.map(
  ({ curriculum }) => curriculum,
);

export const packCourses: CourseDef[] = installedPackCurricula.flatMap((curriculum) =>
  curriculum.courses.map<CourseDef>((course) => ({
    ...course,
    topics: course.topics.map((topic) => ({
      id: topic.id,
      title: topic.title,
      ...(topic.summary === undefined ? {} : { summary: topic.summary }),
      items: [
        ...(topic.lessons ?? []).map<ItemDef>((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          ...(lesson.summary ? { summary: lesson.summary } : {}),
          ...(lesson.estimatedMinutes !== undefined
            ? { estimatedMinutes: lesson.estimatedMinutes }
            : {}),
          kind: 'reading',
          prereqs: [...(lesson.prereqs ?? [])],
          contentVersion: lesson.contentVersion,
          ...(lesson.learningObjectives?.length
            ? { learningObjectives: [...lesson.learningObjectives] }
            : {}),
        })),
        ...topic.problems.map<ItemDef>(({ id, prereqs, requiredForCompletion }) => ({
          id,
          kind: 'problem',
          pluginId: id,
          prereqs: [...(prereqs ?? [])],
          ...(requiredForCompletion === undefined ? {} : { requiredForCompletion }),
        })),
        ...(topic.checkpoints ?? []).map<ItemDef>(({ id, title, prereqs, contentVersion }) => ({
          id,
          title,
          kind: 'quiz',
          prereqs: [...(prereqs ?? [])],
          contentVersion,
        })),
      ],
    })),
  })),
);

const packTopics = installedPackCurricula.flatMap(({ courses }) =>
  courses.flatMap(({ topics }) => topics),
);
export const packLessons: readonly PackLesson[] = packTopics.flatMap(
  ({ lessons }) => lessons ?? [],
);
export const packLessonById: ReadonlyMap<string, PackLesson> = new Map(
  packLessons.map((lesson) => [lesson.id, lesson]),
);
const packLessonIds: ReadonlySet<string> = new Set(packLessons.map(({ id }) => id));
const packCheckpointIds: ReadonlySet<string> = new Set(
  packTopics.flatMap(({ checkpoints }) => (checkpoints ?? []).map(({ id }) => id)),
);
export const mathLessonIds = packLessonIds;
export const mathCheckpointIds = packCheckpointIds;

export const legacyDraftMoves = packCourseMoves.flatMap(({ drafts }) => drafts ?? []);
const legacyDraftIds = new Set(legacyDraftMoves.map(({ from }) => from));
export const catalogItemAliasEntries = Object.entries(LEGACY_ITEM_ALIASES).filter(
  ([legacyId]) => !legacyDraftIds.has(legacyId),
);

const authoringCourses = attachPatternQuests([
  ...mergeCourses(curatedCourses, IMPORTED_COURSES),
  ...omitPromotedReferenceProblems(PREP_COURSES),
]);

/**
 * Bundled authoring corpus. Keeps retired same-problem twins because their room
 * art, scenes and generated indexes are still authored under those ids.
 */
export const authoringCatalog = buildCatalog(
  authoringCourses,
  undefined,
  { getPluginMeta },
  { keepAliasedItems: true },
);

/**
 * The same corpus as a learner sees it: an aliased id (a retired twin) is no
 * item of its own, and getItem resolves it to the item it merged into.
 */
export const learnerCatalog = buildCatalog(authoringCourses, undefined, { getPluginMeta });

/** Catalog fixture with all API-installed course packs. */
export function buildCatalogWithPacks(options?: BuildCatalogOptions) {
  return buildCatalog([...authoringCourses, ...packCourses], undefined, { getPluginMeta }, options);
}

export const buildCatalogWithMath = buildCatalogWithPacks;
