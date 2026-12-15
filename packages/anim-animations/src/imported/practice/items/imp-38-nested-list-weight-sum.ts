import type { PracticeBundle } from '@linear-anim/runtime';
import { backtrackingPracticeQuiz } from '../backtrackingPracticeQuizzes';

export const bundle: PracticeBundle = {
  quiz: backtrackingPracticeQuiz('imp-38-nested-list-weight-sum'),
};
