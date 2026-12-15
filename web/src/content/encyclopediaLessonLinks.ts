import { LESSON_LINKS } from '@linearbits/encyclopedia/course-links';

export interface EncyclopediaEntryName {
  readonly id: string;
  readonly name: string;
}

const lessonIdsByEntry = new Map(LESSON_LINKS.map((link) => [link.entryId, link.lessonIds]));

/** Lesson item ids the Tech Encyclopedia links to an entry, in its curated order. */
export function lessonIdsForEntry(entryId: string): readonly string[] {
  return lessonIdsByEntry.get(entryId) ?? [];
}

/**
 * The Tech Encyclopedia entries that link to a lesson, with their names. The
 * encyclopedia itself loads only when the lesson has links.
 */
export async function encyclopediaEntriesForLesson(
  lessonId: string,
): Promise<readonly EncyclopediaEntryName[]> {
  const entryIds = LESSON_LINKS.filter((link) => link.lessonIds.includes(lessonId)).map(
    (link) => link.entryId,
  );
  if (!entryIds.length) return [];
  const { TECH_SKILLS } = await import('@linearbits/encyclopedia');
  const names = new Map(TECH_SKILLS.map((skill) => [skill.id, skill.name]));
  return entryIds.flatMap((id) => {
    const name = names.get(id);
    return name ? [{ id, name }] : [];
  });
}
