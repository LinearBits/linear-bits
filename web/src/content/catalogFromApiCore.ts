import type { ApiContentCourse } from '@/lib/content/apiTypes';
import {
  buildCatalog,
  problemContentIdForItem,
  type Catalog,
  type CatalogContentResolvers,
} from './catalog';
import { liveCourseGroups, type CourseGroup } from './courseGrouping';
import type { CourseDef, CurriculumRole, Difficulty, ItemDef, ItemKind } from './types';

function asDifficulty(value: string | undefined): Difficulty | undefined {
  return value === 'Easy' || value === 'Medium' || value === 'Hard' ? value : undefined;
}

function asKind(value: string): ItemKind | null {
  return value === 'reading' || value === 'quiz' || value === 'problem' ? value : null;
}

function asCurriculumRole(value: string | undefined): CurriculumRole | undefined {
  return value === 'core' || value === 'practice' || value === 'reference' || value === 'assessment'
    ? value
    : undefined;
}

function checkpointMetadata(body: unknown): {
  passPct?: number;
  contentVersion?: string;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const value = body as { passPct?: unknown; contentVersion?: unknown };
  return {
    ...(typeof value.passPct === 'number' && Number.isFinite(value.passPct)
      ? { passPct: value.passPct }
      : {}),
    ...(typeof value.contentVersion === 'string' && value.contentVersion.trim()
      ? { contentVersion: value.contentVersion }
      : {}),
  };
}

export function courseDefsFromApi(courses: ApiContentCourse[]): CourseDef[] {
  return courses.map((course) => ({
    id: course.id,
    ...(course.courseGroupId ? { courseGroupId: course.courseGroupId } : {}),
    title: course.title,
    ...(course.summary ? { summary: course.summary } : {}),
    ...(course.icon ? { icon: course.icon } : {}),
    topics: (course.topics ?? []).map((topic) => ({
      id: topic.id,
      title: topic.title,
      ...(topic.summary ? { summary: topic.summary } : {}),
      items: (topic.items ?? []).flatMap((item): ItemDef[] => {
        const kind = asKind(item.kind);
        if (!kind) return [];
        const difficulty = asDifficulty(item.difficulty);
        const definition: ItemDef = { id: item.id, kind };
        // An untitled row leaves `title` unset so buildCatalog can inherit the
        // plugin / lesson / checkpoint title before falling back to the id.
        const title = item.title?.trim();
        if (title) definition.title = title;
        if (item.summary) definition.summary = item.summary;
        if (difficulty) definition.difficulty = difficulty;
        if (item.estimatedMinutes != null) definition.estimatedMinutes = item.estimatedMinutes;
        if (item.prereqs?.length) definition.prereqs = item.prereqs;
        if (item.svg) definition.svg = item.svg;
        if (item.icon) definition.icon = item.icon;
        if (item.gist) definition.gist = item.gist;
        if (item.lessonBody != null) definition.lessonBody = item.lessonBody;
        const bodyMetadata = kind === 'quiz' ? checkpointMetadata(item.lessonBody) : {};
        const curriculumRole = asCurriculumRole(item.curriculumRole);
        if (curriculumRole) definition.curriculumRole = curriculumRole;
        if (typeof item.requiredForCompletion === 'boolean') {
          definition.requiredForCompletion = item.requiredForCompletion;
        }
        if (item.skillIds?.length) definition.skillIds = item.skillIds;
        if (item.learningObjectives?.length) {
          definition.learningObjectives = item.learningObjectives;
        }
        const contentVersion = item.contentVersion ?? bodyMetadata.contentVersion;
        if (contentVersion) definition.contentVersion = contentVersion;
        const passPct = item.passPct ?? bodyMetadata.passPct;
        if (passPct != null) definition.passPct = passPct;
        if (item.locked) definition.locked = true;
        if (item.unlock) definition.unlock = item.unlock;
        if (item.accessTier === 'free' || item.accessTier === 'pro') {
          definition.accessTier = item.accessTier;
        }
        if (kind === 'problem') {
          definition.pluginId = problemContentIdForItem({
            id: item.id,
            ...(item.pluginId || item.problemId
              ? { pluginId: item.pluginId || item.problemId }
              : {}),
          });
        } else {
          definition.lessonId = item.id;
        }
        return [definition];
      }),
    })),
  }));
}

export function catalogFromApi(
  courses: ApiContentCourse[] | null | undefined,
  groups: readonly CourseGroup[] = liveCourseGroups(),
  content: CatalogContentResolvers = {},
): Catalog | null {
  if (courses == null) return null;
  return buildCatalog(courseDefsFromApi(courses), groups, content);
}
