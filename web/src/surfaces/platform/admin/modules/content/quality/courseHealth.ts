import {
  LEARNING_CONTRACT_VERSION,
  type ContentValidationIssue,
  type ContentValidationResult,
} from '@linearbits/shared/api/learningContracts';
import { type ApiContentCourse, type ApiContentItem } from '@linearbits/shared/api/types';

function activeItems(course: ApiContentCourse): ApiContentItem[] {
  return course.topics
    .filter((topic) => !topic.archived)
    .flatMap((topic) => topic.items.filter((item) => !item.archived));
}

function itemRole(item: ApiContentItem) {
  if (item.curriculumRole) return item.curriculumRole;
  if (item.kind === 'reading') return 'core';
  if (item.kind === 'quiz') return 'assessment';
  return 'practice';
}

function isRequired(item: ApiContentItem): boolean {
  if (typeof item.requiredForCompletion === 'boolean') return item.requiredForCompletion;
  const role = itemRole(item);
  return role === 'core' || role === 'assessment';
}

function passThreshold(item: ApiContentItem): number | undefined {
  if (typeof item.passPct === 'number') return item.passPct;
  if (typeof item.lessonBody !== 'object' || item.lessonBody === null) return undefined;
  const value = (item.lessonBody as { passPct?: unknown }).passPct;
  return typeof value === 'number' ? value : undefined;
}

function isCuratedPractice(item: ApiContentItem): boolean {
  const role = itemRole(item);
  if (role !== 'core' && role !== 'practice') return false;
  if (item.kind === 'problem') return true;
  if (item.kind !== 'reading' || typeof item.lessonBody !== 'object' || item.lessonBody === null) {
    return false;
  }
  const blocks = (item.lessonBody as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks)) return false;
  return blocks.some((block) => {
    if (typeof block !== 'object' || block === null) return false;
    const candidate = block as { kind?: unknown; run?: unknown };
    if (candidate.kind !== 'code' || typeof candidate.run !== 'object' || candidate.run === null) {
      return false;
    }
    const challenge = (candidate.run as { challenge?: unknown }).challenge;
    return typeof challenge === 'string' && challenge.trim().length > 0;
  });
}

export function validateCourseHealth(
  course: ApiContentCourse,
  generatedAt = new Date().toISOString(),
  availableItems = new Map(activeItems(course).map((item) => [item.id, item])),
): ContentValidationResult {
  const items = activeItems(course);
  const publishedItems = items.filter((item) => item.published !== false);
  const issues: ContentValidationIssue[] = [];
  const add = (
    code: ContentValidationIssue['code'],
    severity: ContentValidationIssue['severity'],
    message: string,
    item?: ApiContentItem,
  ) => {
    issues.push({
      code,
      severity,
      courseId: course.id,
      ...(item ? { itemId: item.id } : {}),
      message,
    });
  };

  if (!publishedItems.some((item) => item.kind === 'reading' && itemRole(item) === 'core')) {
    add('missing_foundation_lesson', 'error', 'Add at least one required foundation lesson.');
  }
  if (!publishedItems.some(isCuratedPractice)) {
    add('missing_core_practice', 'error', 'Add curated core practice for this course.');
  }
  if (!publishedItems.some((item) => item.kind === 'quiz' && itemRole(item) === 'assessment')) {
    add('missing_checkpoint', 'error', 'Add a published assessment checkpoint.');
  }

  for (const item of items) {
    const role = itemRole(item);
    if (isRequired(item) && item.published === false) {
      add(
        'unpublished_required_item',
        'error',
        `${item.title} is required but still a draft.`,
        item,
      );
    }
    if (
      (role === 'core' || role === 'assessment') &&
      (item.learningObjectives?.filter(Boolean).length ?? 0) === 0
    ) {
      add(
        'missing_learning_objectives',
        'warning',
        `${item.title} needs a measurable learning objective.`,
        item,
      );
    }
    if (
      (role === 'core' || role === 'assessment') &&
      (item.skillIds?.filter(Boolean).length ?? 0) === 0
    ) {
      add('missing_skill_binding', 'warning', `${item.title} is not mapped to a skill.`, item);
    }
    for (const prerequisite of item.prereqs ?? []) {
      const prerequisiteItem = availableItems.get(prerequisite);
      if (!prerequisiteItem || prerequisiteItem.published === false) {
        add(
          'broken_prerequisite',
          'error',
          `${item.title} references unavailable prerequisite ${prerequisite}.`,
          item,
        );
      }
    }
    if (item.kind === 'quiz') {
      const threshold = passThreshold(item);
      if (threshold !== 100) {
        add('invalid_pass_threshold', 'error', `${item.title} must pass at 100%.`, item);
      }
    }
  }

  return {
    contractVersion: LEARNING_CONTRACT_VERSION,
    generatedAt,
    courseId: course.id,
    status: issues.some((issue) => issue.severity === 'error')
      ? 'blocked'
      : issues.length > 0
        ? 'needs_attention'
        : 'healthy',
    requiredItems: items.filter(isRequired).length,
    issues,
  };
}

export function validateCatalogHealth(
  courses: ApiContentCourse[],
  generatedAt = new Date().toISOString(),
): ContentValidationResult[] {
  const activeCourses = courses.filter((course) => !course.archived);
  const availableItems = new Map(activeCourses.flatMap(activeItems).map((item) => [item.id, item]));
  return activeCourses.map((course) => validateCourseHealth(course, generatedAt, availableItems));
}

export function orderDraftsByPrerequisites(
  ids: string[],
  courses: ApiContentCourse[],
): string[] | null {
  const items = new Map(
    courses
      .filter((course) => !course.archived)
      .flatMap(activeItems)
      .map((item) => [item.id, item]),
  );
  const remaining = new Set(ids);
  const ordered: string[] = [];
  while (remaining.size > 0) {
    const ready = [...remaining].find((id) =>
      (items.get(id)?.prereqs ?? []).every((prerequisite) => !remaining.has(prerequisite)),
    );
    if (!ready) return null;
    ordered.push(ready);
    remaining.delete(ready);
  }
  return ordered;
}
