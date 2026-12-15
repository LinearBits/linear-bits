import type { ApiBrowseCategory, ApiBrowseTrack } from '@linearbits/shared/api/contentApi';

export type ItemMode = NonNullable<ApiBrowseCategory['itemMode']>;
export type CurriculumContract = NonNullable<ApiBrowseCategory['curriculumContract']>;

export const emptyTrackDraft = {
  id: '',
  title: '',
  summary: '',
  icon: 'Network',
  sortOrder: '',
  categoryIds: '',
};

export type TrackDraft = typeof emptyTrackDraft;

export const emptyCategoryDraft = {
  id: '',
  title: '',
  summary: '',
  description: '',
  icon: 'Table',
  itemMode: 'problems' as ItemMode,
  curriculumContract: 'teach-practice-assess' as CurriculumContract,
  sortOrder: '',
  sources: '',
};

export type BrowseCategoryDraft = typeof emptyCategoryDraft;

/**
 * Splits the Sources textarea into what the write path can store and what it
 * cannot. `:topic` parses to an empty courseId, which used to be stored as a
 * source pointing at no course — and then silently dropped, so the operator only
 * found out by noticing the line was gone after the post-save reload. A course
 * listed twice is reported too: the API refuses the whole save for it.
 */
export function parseSources(raw: string) {
  const ignored: string[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();
  const sources = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap((part) => {
      const [courseId = '', topics] = part.split(':');
      const id = courseId.trim();
      if (!id) {
        ignored.push(part);
        return [];
      }
      if (seen.has(id) && !duplicates.includes(id)) duplicates.push(id);
      seen.add(id);
      return [
        {
          courseId: id,
          ...(topics
            ? {
                topicIds: topics
                  .split('|')
                  .map((t) => t.trim())
                  .filter(Boolean),
              }
            : {}),
        },
      ];
    });
  return { sources, ignored, duplicates };
}

export function trackToDraft(track: ApiBrowseTrack): TrackDraft {
  return {
    id: track.id,
    title: track.title,
    summary: track.summary ?? '',
    icon: track.icon ?? '',
    sortOrder: String(track.sortOrder ?? 0),
    categoryIds: (track.categoryIds ?? []).join(', '),
  };
}

export function categoryToDraft(category: ApiBrowseCategory): BrowseCategoryDraft {
  return {
    id: category.id,
    title: category.title,
    summary: category.summary ?? '',
    description: category.description ?? '',
    icon: category.icon ?? '',
    // An older API omitted both; an undefined select value left the control
    // uncontrolled and the save then sent no mode at all.
    itemMode: category.itemMode ?? 'problems',
    curriculumContract: category.curriculumContract ?? 'teach-practice-assess',
    sortOrder: String(category.sortOrder ?? 0),
    sources: (category.sources ?? [])
      .map((source) =>
        source.topicIds?.length
          ? `${source.courseId}:${source.topicIds.join('|')}`
          : source.courseId,
      )
      .join(', '),
  };
}
