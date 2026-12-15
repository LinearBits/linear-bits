import type { PracticeBundle } from '@linear-anim/runtime';
import { binarySearchPracticeQuiz } from '../binarySearchPracticeQuizzes';

export const bundle: PracticeBundle = {
  quiz: binarySearchPracticeQuiz('imp-48-find-smallest-letter-greater-than-target'),
};
