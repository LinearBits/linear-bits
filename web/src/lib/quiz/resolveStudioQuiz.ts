import type { QuizQuestion } from '@linear-anim/runtime/core/types';

/** True when a quiz ships code-first content (prompt block or code-sample choices). */
export function isCodeFirstQuiz(quiz: QuizQuestion[] | null | undefined): boolean {
  if (!quiz?.length) return false;
  return quiz.some((q) => !!q.promptCode?.trim() || q.choices.some((c) => !!c.code?.trim()));
}

/** True when a quiz is conceptual (no prompt/choice code snippets). */
export function isConceptualQuiz(quiz: QuizQuestion[] | null | undefined): boolean {
  if (!quiz?.length) return false;
  return !isCodeFirstQuiz(quiz);
}

/**
 * Resolve the quiz learners see in studio/mobile.
 * Prefer conceptual quizzes (no promptCode / choice.code); fall back to whichever
 * non-empty bank exists (including legacy code-first until regenerated).
 */
export function resolveStudioQuiz(
  dbQuiz: QuizQuestion[] | null | undefined,
  pluginQuiz: QuizQuestion[] | null | undefined,
): QuizQuestion[] | null {
  const db = dbQuiz?.length ? dbQuiz : null;
  const plugin = pluginQuiz?.length ? pluginQuiz : null;
  if (db && isConceptualQuiz(db)) return db;
  if (plugin && isConceptualQuiz(plugin)) return plugin;
  return db ?? plugin;
}
