import type { CourseDef, ItemDef } from '../types';
import type { LessonDef } from '../lessons/types';
import type { CheckpointDef } from '../checkpoints/types';

export interface CommunityCourseItemsContribution {
  kind: 'items';
  courseId: string;
  topicId?: string;
  topicTitle?: string;
  topicSummary?: string;
  items: readonly ItemDef[];
  lessons?: readonly LessonDef[];
  checkpoints?: readonly CheckpointDef[];
}

export interface CommunityCourseContribution {
  kind: 'course';
  course: CourseDef;
  lessons?: readonly LessonDef[];
  checkpoints?: readonly CheckpointDef[];
}

export type CommunityContribution = CommunityCourseItemsContribution | CommunityCourseContribution;

export function defineCommunityItems(
  input: Omit<CommunityCourseItemsContribution, 'kind'>,
): CommunityCourseItemsContribution {
  return { kind: 'items', ...input };
}

export function defineCommunityCourse(course: CourseDef): CommunityCourseContribution {
  return { kind: 'course', course };
}
