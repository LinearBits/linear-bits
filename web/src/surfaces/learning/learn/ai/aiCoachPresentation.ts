import type {
  LearnerAiMode,
  LearningAIConfirmedTool,
  LearningAiResult,
} from '@/platform/api/learningAi';

export function safeCitationHref(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function fallbackLabel(result: LearningAiResult): string | null {
  if (!result.fallback) return null;
  switch (result.fallbackReason) {
    case 'quota_exceeded':
      return 'Cloud quota reached · local guidance';
    case 'not_grounded':
      return 'Grounding check failed · local guidance';
    case 'solution_leakage':
      return 'Full solution withheld · local guidance';
    case 'not_opted_in':
      return 'AI off · local guidance';
    default:
      return 'Cloud unavailable · local guidance';
  }
}

export function readableAuditTime(value: string | undefined): string {
  if (!value) return 'After request';
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? value : time.toLocaleString();
}

export function actionLabel(mode: LearnerAiMode): string {
  switch (mode) {
    case 'socratic_hint':
      return 'Socratic hint';
    case 'wrong_answer_explanation':
      return 'Wrong-answer explanation';
    case 'quiz_me':
      return 'Retrieval question';
    case 'test_feedback':
      return 'Test feedback';
    case 'review_brief':
      return 'Review brief';
    case 'concept_explanation':
      return 'Plain-language explanation';
    case 'worked_example':
      return 'Worked example';
    case 'invariant_check':
      return 'Invariant check';
    case 'edge_case_probe':
      return 'Edge-case probe';
    case 'complexity_coach':
      return 'Complexity coach';
    case 'approach_compare':
      return 'Approach comparison';
    case 'debug_strategy':
      return 'Debug strategy';
    case 'recall_drill':
      return 'Recall drill';
    case 'teach_back':
      return 'Teach-back prompt';
    case 'study_plan':
      return 'Study plan';
    case 'solution_review':
      return 'Solution review';
  }
}

export function countCompletedHints(hints: readonly LearningAiResult[]): number {
  return hints.filter((hint) => !hint.fallback && !hint.pendingConfirmation).length;
}

export function mergeSocraticHintResult(
  hints: readonly LearningAiResult[],
  result: LearningAiResult,
  forceRefresh: boolean,
  confirmedTool?: LearningAIConfirmedTool,
): LearningAiResult[] {
  const kept = hints.filter(
    (hint) => !hint.fallback && !(confirmedTool && hint.pendingConfirmation),
  );
  return forceRefresh && kept.length > 0 ? [...kept.slice(0, -1), result] : [...kept, result];
}

export function toConfirmedTool(tool: {
  source: string;
  name: string;
  arguments?: unknown;
}): LearningAIConfirmedTool {
  return {
    source: tool.source,
    name: tool.name,
    ...(tool.arguments !== undefined ? { arguments: tool.arguments } : {}),
  };
}
