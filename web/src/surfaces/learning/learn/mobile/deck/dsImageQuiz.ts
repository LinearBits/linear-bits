/**
 * Builds the cabin-memory recognition quiz dealt at the front of a
 * data-structure swipe deck: every suitable still (canonical room, gallery
 * metaphor, and catalog alternative) becomes one MCQ.
 */
import type { Item } from '@/content/types';
import { buildShuffledChoices } from '@/lib/quiz';
import {
  allDataStructureSceneChoiceLabels,
  dataStructureSceneChoiceLabel,
  dataStructureTopicQuizMedia,
} from '@/surfaces/learning/learn/data-structures/dataStructureTopicMedia';
import type { DataStructureTopicSceneId } from '@/lib/memory/palaceMemorySceneAssets';

const DS_IMAGE_QUIZ_ITEM_PREFIX = 'ds-image-quiz:';

export const DS_IMAGE_QUIZ_PROMPT = 'Which data structure is this an example of?';

type DsImageQuizChoice = Readonly<{
  label: string;
  correct: boolean;
}>;

export type DsImageQuizQuestion = Readonly<{
  id: string;
  imageUrl: string;
  sceneId: DataStructureTopicSceneId;
  prompt: string;
  choices: readonly DsImageQuizChoice[];
  explain: string;
}>;

export function isDataStructureImageQuizItemId(itemId: string): boolean {
  return itemId.startsWith(DS_IMAGE_QUIZ_ITEM_PREFIX);
}

export function dataStructureImageQuizItemId(courseId: string): string {
  return `${DS_IMAGE_QUIZ_ITEM_PREFIX}${courseId}`;
}

/** Synthetic catalog row for the prepended image-quiz learn block. */
export function dataStructureImageQuizItem(
  courseId: string,
  topicTitle: string,
  topicId: string,
): Item {
  return {
    id: dataStructureImageQuizItemId(courseId),
    kind: 'quiz',
    title: `${topicTitle} memory scenes`,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId,
    topicId,
    curriculumRole: 'practice',
    requiredForCompletion: false,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

function explainFor(sceneId: DataStructureTopicSceneId): string {
  const label = dataStructureSceneChoiceLabel(sceneId).toLowerCase();
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return `This scene is a metaphor for ${article} ${label}.`;
}

/**
 * One question per quiz still for the course (canonical cabin room, gallery
 * metaphors, and any catalog alternative still for those scenes).
 */
export function buildDataStructureImageQuiz(
  courseId: string,
  label: string,
  seed = 0,
): readonly DsImageQuizQuestion[] {
  const stills = dataStructureTopicQuizMedia(courseId, label);
  if (stills.length === 0) return [];

  const pool = allDataStructureSceneChoiceLabels();
  return stills.map((still, index) => {
    const correctLabel = dataStructureSceneChoiceLabel(still.sceneId);
    const labels = buildShuffledChoices(correctLabel, pool, seed + index, 3);
    return {
      id: `${courseId}:${still.imageUrl}`,
      imageUrl: still.imageUrl,
      sceneId: still.sceneId,
      prompt: DS_IMAGE_QUIZ_PROMPT,
      choices: labels.map((choiceLabel) => ({
        label: choiceLabel,
        correct: choiceLabel === correctLabel,
      })),
      explain: explainFor(still.sceneId),
    };
  });
}
