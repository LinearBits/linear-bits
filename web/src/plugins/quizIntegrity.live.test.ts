import { describe, expect, it } from 'vitest';
import { listCurated } from '@linear-anim/animations/authoring';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import { defaultPrepQuiz } from '@linear-anim/animations/src/imported/prepQuiz';
import { loadPrepSimulator } from '@linear-anim/animations/src/imported/prepSimulators/runtime';
import { quizCorrectnessIssues } from '@/lib/quiz/quizCorrectness';
import { quizLabelIssues } from '@/lib/quiz/quizChoiceFormat';
import { NOTEBOOK_LESSON_AUTHORING_CONTENT } from '@/surfaces/learning/learn/studio/notebook/notebookLessonAuthoringContent.testSupport';

/**
 * Label debt the prep simulator quizzes carried when the label rule stopped
 * requiring "headline — detail". Each budget is today's count plus a little
 * room for an in-flight edit; lower them as labels are fixed, never raise them.
 */
const PREP_LABEL_DEBT: readonly { name: string; matches: RegExp; budget: number }[] = [
  { name: 'labels over 72 characters', matches: /\(label exceeds 72 chars\)$/, budget: 0 },
  { name: 'markdown in a label', matches: /: markdown in label$/, budget: 0 },
  { name: 'duplicate choice headlines', matches: /: duplicate choice headline /, budget: 0 },
];

/** Worked examples walk a concrete input, so their prompt carries code by design. */
function isWorkedExample(questionId: string): boolean {
  return questionId.startsWith('worked-example');
}

function assertConceptualQuiz(
  ownerId: string,
  quiz: {
    id: string;
    difficulty?: 'Easy' | 'Medium' | 'Hard';
    promptCode?: string;
    language?: string;
    choices: { label: string; code?: string; correct?: boolean }[];
    explain: string;
    prompt: string;
  }[],
  failures: string[],
) {
  if (!quiz.length) return;
  if (quiz.length < 2 || quiz.length > 5) {
    failures.push(`${ownerId}: expected 2–5 questions, got ${quiz.length}`);
  }
  const diffs = new Set<string>();
  for (const q of quiz) {
    if (q.promptCode?.trim() && !isWorkedExample(q.id)) {
      failures.push(`${ownerId}/${q.id}: promptCode not allowed`);
    }
    if (q.language && !isWorkedExample(q.id)) {
      failures.push(`${ownerId}/${q.id}: language not allowed`);
    }
    if (!q.difficulty || !['Easy', 'Medium', 'Hard'].includes(q.difficulty)) {
      failures.push(`${ownerId}/${q.id}: missing Easy|Medium|Hard difficulty`);
    } else {
      diffs.add(q.difficulty);
    }
    if (q.choices.some((c) => c.code?.trim())) {
      failures.push(`${ownerId}/${q.id}: choice.code not allowed`);
    }
    const issues = quizCorrectnessIssues(q as never);
    if (issues.length) failures.push(`${ownerId}/${q.id}: ${issues.join('; ')}`);
    const headlines = new Set<string>();
    for (const c of q.choices) {
      const labelIssue = quizLabelIssues(c.label);
      if (labelIssue) failures.push(`${ownerId}/${q.id}: ${c.label} (${labelIssue.reason})`);
      if (/\*\*|`/.test(c.label)) failures.push(`${ownerId}/${q.id}: markdown in label`);
      const headline =
        c.label
          .split(/\s+[—–]\s+/)[0]
          ?.trim()
          .toLowerCase() ?? '';
      if (headline) {
        if (headlines.has(headline)) {
          failures.push(`${ownerId}/${q.id}: duplicate choice headline "${headline}"`);
        }
        headlines.add(headline);
      }
    }
  }
  if (quiz.length >= 2 && (!diffs.has('Easy') || !diffs.has('Medium'))) {
    failures.push(`${ownerId}: quiz must include Easy and Medium tiers`);
  }
}

/**
 * Live gate: every quiz question shipped with curated plugins (and a PREP_DATA
 * sample via defaultPrepQuiz) must satisfy conceptual correctness invariants.
 */
describe('quiz integrity (live)', () => {
  it('curated plugins with quizzes have no correctness issues', () => {
    const failures: string[] = [];
    for (const plugin of listCurated()) {
      const quiz = plugin.quiz ?? [];
      for (const q of quiz) {
        const issues = quizCorrectnessIssues(q);
        if (issues.length) {
          failures.push(`${plugin.meta.id}/${q.id}: ${issues.join('; ')}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('curated quizzes are conceptual Easy/Medium/Hard with clean labels', () => {
    const failures: string[] = [];
    for (const plugin of listCurated()) {
      assertConceptualQuiz(plugin.meta.id, plugin.quiz ?? [], failures);
    }
    expect(failures).toEqual([]);
  });

  it('all prep simulator quizzes are conceptual when present', async () => {
    const failures: string[] = [];
    const sims = await Promise.all(PREP_DATA.map((p) => loadPrepSimulator(p)));
    let checked = 0;
    for (let i = 0; i < PREP_DATA.length; i++) {
      const quiz = sims[i]?.practice?.quiz;
      if (!quiz?.length) continue;
      checked++;
      assertConceptualQuiz(PREP_DATA[i]!.id, quiz, failures);
    }
    expect(checked).toBe(PREP_DATA.length);
    let unbudgeted = failures;
    for (const debt of PREP_LABEL_DEBT) {
      const known = unbudgeted.filter((failure) => debt.matches.test(failure));
      expect(known.length, debt.name).toBeLessThanOrEqual(debt.budget);
      unbudgeted = unbudgeted.filter((failure) => !debt.matches.test(failure));
    }
    expect(unbudgeted).toEqual([]);
  });

  it('defaultPrepQuiz for every PREP_DATA entry has no correctness issues', () => {
    const failures: string[] = [];
    for (const p of PREP_DATA) {
      const quiz = defaultPrepQuiz(p, PREP_DATA);
      assertConceptualQuiz(p.id, quiz, failures);
      for (const q of quiz) {
        const issues = quizCorrectnessIssues(q);
        if (issues.length) {
          failures.push(`${p.id}/${q.id}: ${issues.join('; ')}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('notebook lesson quizzes (e.g. the Algorithm Patterns course) have no correctness issues', () => {
    const failures: string[] = [];
    let checked = 0;
    for (const [lessonId, content] of Object.entries(NOTEBOOK_LESSON_AUTHORING_CONTENT)) {
      const questions = content.quiz?.questions ?? [];
      for (const [index, q] of questions.entries()) {
        checked++;
        if (q.answerIndex < 0 || q.answerIndex >= q.choices.length) {
          failures.push(`${lessonId}/q${index}: answerIndex ${q.answerIndex} out of range`);
          continue;
        }
        const adapted = {
          id: `${lessonId}-q${index}`,
          prompt: q.prompt,
          explain: q.explanation,
          choices: q.choices.map((label, choiceIndex) => ({
            label,
            correct: choiceIndex === q.answerIndex,
          })),
        };
        const issues = quizCorrectnessIssues(adapted as never);
        if (issues.length) failures.push(`${lessonId}/q${index}: ${issues.join('; ')}`);
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });
});
