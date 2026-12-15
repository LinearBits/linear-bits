import type { QuizQuestion } from '@linear-anim/runtime';

export function quizChoices(
  problemId: string,
  questionIndex: number,
  answer: string,
  distractors: readonly string[],
): QuizQuestion['choices'] {
  const hash = [...problemId].reduce(
    (value, char) => (value * 33 + char.charCodeAt(0)) >>> 0,
    5381,
  );
  const choices: QuizQuestion['choices'] = distractors.map((label) => ({ label }));
  choices.splice((hash + questionIndex) % (distractors.length + 1), 0, {
    label: answer,
    correct: true,
  });
  return choices;
}
