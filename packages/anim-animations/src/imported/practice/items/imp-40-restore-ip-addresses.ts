import type { PracticeBundle } from '@linear-anim/runtime';
import { backtrackingPracticeQuiz } from '../backtrackingPracticeQuizzes';

export const bundle: PracticeBundle = {
  quiz: backtrackingPracticeQuiz('imp-40-restore-ip-addresses'),
};
