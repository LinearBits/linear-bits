import type { PracticeBundle } from '@linear-anim/runtime';
import { binarySearchPracticeQuiz } from '../binarySearchPracticeQuizzes';

export const bundle: PracticeBundle = {
  quiz: binarySearchPracticeQuiz('imp-55-leftmost-column-with-at-least-a-one'),
};
