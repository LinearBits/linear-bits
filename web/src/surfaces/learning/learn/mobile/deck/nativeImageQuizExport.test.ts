import { describe, expect, it } from 'vitest';
import { buildDataStructureImageQuiz } from './dsImageQuiz';
import {
  DATA_STRUCTURE_TOPIC_COURSE_IDS,
  dataStructureTopicQuizMedia,
} from '../../data-structures/dataStructureTopicMedia';
import {
  importNativeGeneratedModule,
  nativeLearnAppFile,
} from '@/lib/utils/importNativeGeneratedModule.testSupport';
// The native app lives in the sibling linear-mobile checkout, loaded at test
// time; a static import would make the hub image typecheck fail.
const nativeQuizzesFile = nativeLearnAppFile('src/data/dataStructureImageQuizzes.ts');

describe.skipIf(!nativeQuizzesFile)('native data-structure image quiz parity', () => {
  it('covers every canonical course and every published recognition picture', async () => {
    const { DATA_STRUCTURE_IMAGE_QUIZZES } = await importNativeGeneratedModule<{
      DATA_STRUCTURE_IMAGE_QUIZZES: Readonly<Record<string, readonly unknown[]>>;
    }>(nativeQuizzesFile!);
    expect(Object.keys(DATA_STRUCTURE_IMAGE_QUIZZES)).toEqual(DATA_STRUCTURE_TOPIC_COURSE_IDS);
    for (const courseId of DATA_STRUCTURE_TOPIC_COURSE_IDS) {
      const media = dataStructureTopicQuizMedia(courseId, courseId);
      const canonical = buildDataStructureImageQuiz(courseId, courseId);
      expect(DATA_STRUCTURE_IMAGE_QUIZZES[courseId], courseId).toEqual(
        canonical.map((question, index) => {
          const still = media[index]!;
          const path = `/catalog/${still.imageAssetKey.replace(/^\/+/, '')}`;
          return {
            ...question,
            id: `${courseId}:${path}`,
            imageUrl: `https://linearbits.com${path}`,
            imageWidth: still.imageWidth,
            imageHeight: still.imageHeight,
          };
        }),
      );
    }
  });
});
