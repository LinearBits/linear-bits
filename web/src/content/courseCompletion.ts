import type { Course, Item } from './types';

export function isRequiredCurriculumItem(
  item: Pick<Item, 'requiredForCompletion' | 'curriculumRole'>,
): boolean {
  return item.requiredForCompletion && item.curriculumRole !== 'reference';
}

export function courseCompletionProgress(
  course: Pick<Course, 'topics'>,
  isComplete: (itemId: string) => boolean,
): number {
  const required = course.topics.flatMap((topic) => topic.items).filter(isRequiredCurriculumItem);
  if (!required.length) return 0;
  return required.filter((item) => isComplete(item.id)).length / required.length;
}
