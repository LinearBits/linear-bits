import type { CourseDef, ItemDef } from '../types';
import type { LessonDef } from '../lessons/types';
import type { CheckpointDef } from '../checkpoints/types';
import type { CommunityContribution } from './types';

export { defineCommunityCourse, defineCommunityItems, type CommunityContribution } from './types';

type ContributionModule = {
  default?: CommunityContribution;
  contribution?: CommunityContribution;
};

const discoveredModules = import.meta.glob<ContributionModule>('./entries/*.ts', {
  eager: true,
});

export function loadCommunityContributions(): CommunityContribution[] {
  const fromFiles = Object.entries(discoveredModules)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, mod]) => {
      const entry = mod.contribution ?? mod.default;
      return entry ? [entry] : [];
    });
  return fromFiles;
}

export function loadCommunityLessons(): LessonDef[] {
  return loadCommunityContributions().flatMap((entry) => entry.lessons ?? []);
}

export function loadCommunityCheckpoints(): CheckpointDef[] {
  return loadCommunityContributions().flatMap((entry) => entry.checkpoints ?? []);
}

function cloneCourse(course: CourseDef): CourseDef {
  return {
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      items: topic.items.map((item) => ({ ...item })),
    })),
  };
}

/**
 * Merge drop-in community courses and topic items into the curated course list
 * without requiring contributors to edit central manifest files.
 */
export function mergeCommunityContributions(
  baseCourses: readonly CourseDef[],
  contributions: readonly CommunityContribution[],
): CourseDef[] {
  if (contributions.length === 0) return [...baseCourses];

  const courses = baseCourses.map(cloneCourse);
  const byCourseId = new Map(courses.map((course) => [course.id, course]));
  const knownItemIds = new Set<string>();
  for (const course of courses) {
    for (const topic of course.topics) {
      for (const item of topic.items) knownItemIds.add(item.id);
    }
  }

  for (const contribution of contributions) {
    if (contribution.kind !== 'course') continue;
    if (byCourseId.has(contribution.course.id)) continue;
    const cloned = cloneCourse(contribution.course);
    for (const topic of cloned.topics) {
      topic.items = topic.items.filter((item) => {
        if (knownItemIds.has(item.id)) return false;
        knownItemIds.add(item.id);
        return true;
      });
    }
    courses.push(cloned);
    byCourseId.set(cloned.id, cloned);
  }

  for (const contribution of contributions) {
    if (contribution.kind !== 'items') continue;
    const target = byCourseId.get(contribution.courseId);
    if (!target) throw new Error(`Unknown community course: ${contribution.courseId}`);
    const topicId = contribution.topicId ?? `${contribution.courseId}-community`;
    const newItems: ItemDef[] = [];
    for (const item of contribution.items) {
      if (knownItemIds.has(item.id)) continue;
      knownItemIds.add(item.id);
      newItems.push({ ...item });
    }
    if (newItems.length === 0) continue;

    const existingTopic = target.topics.find((topic) => topic.id === topicId);
    if (existingTopic) {
      existingTopic.items.push(...newItems);
    } else {
      target.topics.push({
        id: topicId,
        title: contribution.topicTitle ?? 'Community problems',
        ...(contribution.topicSummary ? { summary: contribution.topicSummary } : {}),
        items: newItems,
      });
    }
  }

  return courses;
}
