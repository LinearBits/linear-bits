import type { QuizChoice, QuizQuestion } from '@/core/types';
import type { ApiContentQuestion } from '@/lib/content/apiTypes';

/** Map DB content quiz rows into the plugin QuizQuestion shape learners consume. */
export function quizFromApi(questions: ApiContentQuestion[] | null | undefined): QuizQuestion[] {
  if (!questions?.length) return [];
  return questions
    .filter((q) => !q.archived)
    .map((q) => ({
      id: q.id,
      prompt: q.prompt,
      explain: q.explain ?? '',
      ...(q.difficulty ? { difficulty: q.difficulty } : {}),
      ...(q.promptCode?.trim() ? { promptCode: q.promptCode } : {}),
      ...(q.language?.trim() ? { language: q.language.trim() } : {}),
      choices: (q.choices ?? []).map((c): QuizChoice => ({
        label: c.label,
        ...(c.isCorrect ? { correct: true } : {}),
        ...(c.code?.trim() ? { code: c.code } : {}),
      })),
    }))
    .filter((q) => q.choices.length >= 2);
}
