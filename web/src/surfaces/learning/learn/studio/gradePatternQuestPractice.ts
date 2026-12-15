import { checkPatternQuestAnswer } from '@/platform/api/contentApi';

type Question = {
  id: string;
  choices: readonly object[];
};

function offersChoice(question: Question, choiceId: string): boolean {
  return question.choices.some(
    (choice) => 'id' in choice && typeof choice.id === 'string' && choice.id === choiceId,
  );
}

type CheckResult = Awaited<ReturnType<typeof checkPatternQuestAnswer>> | null;

/** One request per question, so a long quest is graded a few at a time. */
const GRADE_CONCURRENCY = 4;
const RATE_LIMIT_RETRIES = 2;
const RATE_LIMIT_BACKOFF_MS = 500;

async function checkWithRetry(
  checkpointId: string,
  answer: Parameters<typeof checkPatternQuestAnswer>[1],
): Promise<CheckResult> {
  for (let attempt = 0; ; attempt++) {
    const result = await checkPatternQuestAnswer(checkpointId, answer).catch(() => null);
    if (result?.ok !== false || result.status !== 429 || attempt >= RATE_LIMIT_RETRIES) {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_BACKOFF_MS * 2 ** attempt));
  }
}

export type PatternQuestPracticeGrade =
  | {
      kind: 'graded';
      correct: number;
      total: number;
      pct: number;
      passed: boolean;
      correctQuestionIds: string[];
      verdicts: Record<string, { correctChoiceId: string; explain: string }>;
    }
  | { kind: 'changed' }
  | { kind: 'locked'; reason: 'sign-in' | 'plan' }
  | { kind: 'failed' };

export async function gradePatternQuestPractice(input: {
  checkpointId: string;
  questions: readonly Question[];
  answers: Record<string, string>;
  contentVersion: string;
  passPct: number;
}): Promise<PatternQuestPracticeGrade> {
  const { checkpointId, questions, answers, contentVersion, passPct } = input;
  if (!contentVersion || !questions.length || Object.keys(answers).length !== questions.length) {
    return { kind: 'failed' };
  }
  for (const question of questions) {
    if (!offersChoice(question, answers[question.id]!)) {
      return { kind: 'failed' };
    }
  }

  const results: CheckResult[] = [];
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(GRADE_CONCURRENCY, questions.length) }, async () => {
      while (nextIndex < questions.length) {
        const index = nextIndex++;
        const question = questions[index]!;
        results[index] = await checkWithRetry(checkpointId, {
          questionId: question.id,
          choiceId: answers[question.id]!,
          expectedContentVersion: contentVersion,
        });
      }
    }),
  );
  if (results.some((result) => result && !result.ok && result.status === 409)) {
    return { kind: 'changed' };
  }
  if (results.some((result) => result && !result.ok && result.status === 401)) {
    return { kind: 'locked', reason: 'sign-in' };
  }
  if (results.some((result) => result && !result.ok && [402, 403].includes(result.status))) {
    return { kind: 'locked', reason: 'plan' };
  }

  const correctQuestionIds: string[] = [];
  const verdicts: Record<string, { correctChoiceId: string; explain: string }> = {};
  for (const [index, question] of questions.entries()) {
    const result = results[index];
    if (!result?.ok || !result.data) return { kind: 'failed' };
    const verdict = result.data;
    if (verdict.contentVersion !== contentVersion) return { kind: 'changed' };
    if (
      !offersChoice(question, verdict.correctChoiceId) ||
      verdict.correct !== (verdict.correctChoiceId === answers[question.id])
    ) {
      return { kind: 'failed' };
    }
    if (verdict.correct) correctQuestionIds.push(question.id);
    verdicts[question.id] = {
      correctChoiceId: verdict.correctChoiceId,
      explain: verdict.explain,
    };
  }
  const correct = correctQuestionIds.length;
  const total = questions.length;
  const pct = Math.floor((correct * 100) / total);
  return {
    kind: 'graded',
    correct,
    total,
    pct,
    passed: pct >= passPct,
    correctQuestionIds,
    verdicts,
  };
}
