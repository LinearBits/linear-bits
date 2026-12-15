import type { PatternQuestDef, PatternQuestQuestion } from '@/content/patternQuests/types';
import { newQuizRunSeed, quizQuestionSeed, shuffleSeeded } from '@/lib/quiz';

/** Return the complete authored bank in memorization order, with choices shuffled per question. */
export function drawQuestQuestions(
  quest: PatternQuestDef,
  runSeed: number = newQuizRunSeed(),
): PatternQuestQuestion[] {
  return quest.questions.map((question, index) => ({
    ...question,
    choices: shuffleSeeded(question.choices, quizQuestionSeed(runSeed, index)),
  }));
}

export function scoreQuest(correctCount: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((100 * correctCount) / total);
}
