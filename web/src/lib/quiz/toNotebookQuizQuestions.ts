import type { QuizQuestion } from '@linear-anim/runtime/core/types';

import { trueFalseChoices } from './quizCorrectness';

/** Clean-run notebook quiz shape (prompt + labeled choices + answer index). */
export type NotebookQuizQuestion = {
  prompt: string;
  choices: string[];
  answerIndex: number;
  explanation: string;
};

function choiceLabel(choice: QuizQuestion['choices'][number]): string {
  const label = choice.label?.trim() ?? '';
  if (label) return label;
  return choice.code?.trim() ?? '';
}

function promptWithCode(q: QuizQuestion): string {
  const prompt = q.prompt.trim();
  const code = q.promptCode?.trim();
  if (!code) return prompt;
  return prompt ? `${prompt}\n\n${code}` : code;
}

/**
 * Map a studio/DB quiz bank into the notebook "Check your knowledge" shape.
 * Only single-answer MCQ / true-false questions convert; multi-select and
 * fill-blank are skipped so the clean-run dialog stays simple.
 */
export function toNotebookQuizQuestions(
  quiz: QuizQuestion[] | null | undefined,
): NotebookQuizQuestion[] {
  if (!quiz?.length) return [];

  const out: NotebookQuizQuestion[] = [];
  for (const q of quiz) {
    const kind = q.kind ?? 'mcq';
    if (kind === 'fill-blank') continue;
    if (q.multiSelect) continue;

    const choices = kind === 'true-false' ? trueFalseChoices(q) : q.choices;
    const labels = choices.map(choiceLabel);
    if (labels.length < 2 || labels.some((label) => !label)) continue;

    const answerIndex = choices.findIndex((c) => c.correct === true);
    if (answerIndex < 0) continue;

    out.push({
      prompt: promptWithCode(q),
      choices: labels,
      answerIndex,
      explanation: q.explain?.trim() ?? '',
    });
  }
  return out;
}
