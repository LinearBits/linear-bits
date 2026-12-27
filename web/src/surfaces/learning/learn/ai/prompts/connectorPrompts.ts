import type { AiCoachContextKind, AiCoachStatusResponse } from '@/platform/api/aiCoachChatApi';

export type ConnectorPrompt = NonNullable<AiCoachStatusResponse['prompts']>[number];

type AreaId = 'learn' | 'jobs' | 'erp' | 'other' | 'external';

export interface ConnectorPromptArea {
  readonly id: AreaId;
  readonly label: string;
  readonly prompts: readonly ConnectorPrompt[];
}

const AREA_LABELS: Record<AreaId, string> = {
  learn: 'Learn',
  jobs: 'Jobs',
  erp: 'Business',
  other: 'More from LinearBits',
  external: 'Connected servers',
};

const AREA_ORDER = Object.keys(AREA_LABELS) as readonly AreaId[];

/**
 * The server sends a prompt's name but not the tools it needs, so the name says
 * which area it is for. A name that is missing here still shows, under "More".
 */
const AREA_BY_NAME: Readonly<Record<string, AreaId>> = {
  continue_learning: 'learn',
  debug_problem: 'learn',
  build_study_plan: 'learn',
  weekly_learning_recap: 'learn',
  recall_quiz: 'learn',
  explain_concept: 'learn',
  compare_problems: 'learn',
  mock_interview: 'learn',
  lesson_flashcards: 'learn',
  plan_job_search: 'jobs',
  find_roles: 'jobs',
  tailor_application: 'jobs',
  prepare_for_role: 'jobs',
  prepare_interview_stage: 'jobs',
  draft_follow_up: 'jobs',
  thank_you_note: 'jobs',
  weekly_pipeline_review: 'jobs',
  negotiation_notes: 'jobs',
  daily_business_check: 'erp',
  overdue_invoices: 'erp',
  low_stock_reorder: 'erp',
  month_end_checklist: 'erp',
  customer_call_brief: 'erp',
};

const LINEARBITS_SOURCE = 'linearbits';

function areaOf(prompt: ConnectorPrompt): AreaId {
  if (prompt.source !== LINEARBITS_SOURCE) return 'external';
  return Object.hasOwn(AREA_BY_NAME, prompt.name) ? AREA_BY_NAME[prompt.name]! : 'other';
}

/** The server's prompts by area, in its own order, with the area the person is in first. */
export function connectorPromptAreas(
  prompts: readonly ConnectorPrompt[],
  context: AiCoachContextKind,
): readonly ConnectorPromptArea[] {
  const order = [...AREA_ORDER].sort((a, b) => Number(b === context) - Number(a === context));
  return order
    .map((id) => ({
      id,
      label: AREA_LABELS[id],
      prompts: prompts.filter((prompt) => areaOf(prompt) === id),
    }))
    .filter((area) => area.prompts.length > 0);
}
