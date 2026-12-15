import type { PracticeBundle } from '@linear-anim/runtime';
import { backtrackingPracticeQuiz } from '../backtrackingPracticeQuizzes';

export const bundle: PracticeBundle = {
  quiz: backtrackingPracticeQuiz('imp-36-letter-combinations-of-a-phone-number'),
};
