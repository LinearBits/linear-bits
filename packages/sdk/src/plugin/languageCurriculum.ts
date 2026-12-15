import { buildAuthoredCourseCurriculum, withChapterCheckpoints } from './courseAuthoring.js';
import { withCourseLessonStudy, withCoursePractice } from './course-practice.js';
import type { PackCurriculum } from './packCurriculum.js';

type PracticeArgs = Parameters<typeof withCoursePractice>;
type Source = Omit<Parameters<typeof buildAuthoredCourseCurriculum>[0], 'packId' | 'version'>;

export interface LanguageCurriculumOptions {
  packId: string;
  version: string;
  source: Source & { notebooks: NonNullable<PracticeArgs[4]> };
  migrations: NonNullable<PackCurriculum['migrations']>;
  language: PracticeArgs[3];
  chapterCheckpoints: Parameters<typeof withChapterCheckpoints>[1];
  chapterOptions?: Parameters<typeof withChapterCheckpoints>[2];
  practice: PracticeArgs[1];
  practiceReferences: PracticeArgs[2];
  lessonStudy: Parameters<typeof withCourseLessonStudy>[1];
}

export function buildLanguageCurriculum(options: LanguageCurriculumOptions): PackCurriculum {
  const { packId, version, source, chapterCheckpoints, chapterOptions, migrations } = options;
  const curriculum = withChapterCheckpoints(
    buildAuthoredCourseCurriculum({ packId, version, ...source }),
    chapterCheckpoints,
    chapterOptions,
  );
  return withCourseLessonStudy(
    withCoursePractice(
      { ...curriculum, migrations },
      options.practice,
      options.practiceReferences,
      options.language,
      source.notebooks,
    ),
    options.lessonStudy,
  );
}
