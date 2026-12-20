import type { CourseStudyApi } from '@linearbits/sdk';
import { BUILT_IN_BROWSE_SOURCES, PACK_BROWSE_NAVIGATION } from '@/lib/_generated/catalogBoot';
import { DISCOVERED_STUDY_KITS } from '@/lib/_generated/discoveredStudyKits';
import { createCourseStudyApi } from './courseStudy';

/**
 * `host.courseStudy` for every platform host: the installed packs' study kits,
 * each with its course's browse categories. It lives apart from
 * installedPackContent because build-plugin-meta imports that registry to write
 * catalogBoot.
 */
export const courseStudyApi: CourseStudyApi = createCourseStudyApi(
  DISCOVERED_STUDY_KITS,
  new Map([
    ...BUILT_IN_BROWSE_SOURCES.map(({ track }) => [track.id, track.categoryIds] as const),
    ...PACK_BROWSE_NAVIGATION.map(
      ({ courseId, chapters }) => [courseId, chapters.map(({ id }) => id)] as const,
    ),
  ]),
);
