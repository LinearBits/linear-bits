import type { QuizChoice, QuizQuestion } from '@linear-anim/runtime/core/types';

/** Structural invariants every quiz question must satisfy. */
export function quizCorrectnessIssues(q: QuizQuestion): string[] {
  const issues: string[] = [];
  if (!q.id.trim()) issues.push('missing question id');
  if (!q.prompt.trim()) issues.push('missing question prompt');
  if (!q.explain.trim()) issues.push('missing explanation');

  const kind = q.kind ?? 'mcq';

  if (kind === 'fill-blank') {
    const correct = q.choices.filter((c) => c.correct === true);
    if (correct.length !== 1) {
      issues.push(`fill-blank expected exactly 1 correct answer string, got ${correct.length}`);
    }
    const answer = correct[0]?.label.trim() ?? '';
    if (!answer) issues.push('fill-blank correct answer is blank');
    return issues;
  }

  if (kind === 'true-false') {
    // Allow authoring with 0–2 choices; UI synthesizes True/False when needed.
    if (q.choices.length === 0) return issues;
    if (q.choices.length !== 2) issues.push('true-false expected 0 or 2 choices');
    const correct = q.choices.filter((c) => c.correct === true);
    if (correct.length !== 1) {
      issues.push(`true-false expected 1 correct choice, got ${correct.length}`);
    }
    return issues;
  }

  if (q.choices.length < 2) issues.push('fewer than 2 choices');
  const correct = q.choices.filter((c) => c.correct === true);
  if (q.multiSelect) {
    if (correct.length < 1) issues.push('multi-select expected at least 1 correct choice');
  } else if (correct.length !== 1) {
    issues.push(`expected 1 correct choice, got ${correct.length}`);
  }
  const labels = q.choices.map((c) => c.label.trim());
  if (labels.some((label) => label.length === 0)) issues.push('blank choice label');
  const unique = new Set(labels);
  if (unique.size !== labels.length) issues.push('duplicate choice labels');
  if (!q.multiSelect) {
    const correctLabel = correct[0]?.label.trim();
    if (correctLabel) {
      for (const c of q.choices) {
        if (!c.correct && c.label.trim() === correctLabel) {
          issues.push('non-correct choice matches correct label');
          break;
        }
      }
    }
  }
  return issues;
}

/** Normalize true/false choices for rendering. */
export function trueFalseChoices(q: QuizQuestion): QuizChoice[] {
  if (q.choices.length >= 2) return q.choices.slice(0, 2);
  const correctTrue = q.choices.some((c) => c.correct && /^true$/i.test(c.label.trim()));
  const correctFalse = q.choices.some((c) => c.correct && /^false$/i.test(c.label.trim()));
  // Neither side marked: do not invent False as the answer.
  if (!correctTrue && !correctFalse) {
    return [
      { label: 'True', correct: false },
      { label: 'False', correct: false },
    ];
  }
  return [
    { label: 'True', correct: correctTrue },
    { label: 'False', correct: correctFalse && !correctTrue },
  ];
}
