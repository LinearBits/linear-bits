import type { QuizQuestion } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { DATABASE_INTERVIEW_CONFIGS } from '../databaseInterviewCases';
import { makeDatabaseInterviewSimulator } from '../databaseInterviewSimulator';

export const manifestId = 'prep-database-second-highest-distinct-salary';
const definition = DATABASE_INTERVIEW_CONFIGS[manifestId]!;
const practiceQuiz: QuizQuestion[] = definition.quiz;
export const simulator: ProblemSimulator = {
  ...makeDatabaseInterviewSimulator(definition),
  practice: { quiz: practiceQuiz },
};
