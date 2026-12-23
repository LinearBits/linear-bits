import {
  BookOpenIcon,
  BookOpenCheckIcon,
  BugIcon,
  CalendarDaysIcon,
  FlaskConicalIcon,
  GitCompareArrowsIcon,
  LightbulbIcon,
  ListChecksIcon,
  MessageCircleQuestionIcon,
  MessageSquareQuoteIcon,
  ScanSearchIcon,
  SparklesIcon,
  TimerIcon,
  WaypointsIcon,
  WorkflowIcon,
} from 'lucide-react';
import type { Item } from '@/content/types';
import type { LearnerAiMode } from '@/platform/api/learningAi';

export type AiCoachContext = 'lesson' | 'problem' | 'checkpoint';

export interface AiCoachWrongAnswer {
  questionId: string;
  questionNumber: number;
  selectedChoiceIndex: number | null;
}

export interface AiCoachTestEvidence {
  passed: number;
  total: number;
  latest: 'idle' | 'passed' | 'failed' | 'error' | 'unverified';
}

export interface AiCoachPanelProps {
  item: Item;
  context: AiCoachContext;
  wrongAnswers?: readonly AiCoachWrongAnswer[];
  testEvidence?: AiCoachTestEvidence;
  compact?: boolean;
  className?: string;
  /** Show answers inline instead of an anchored popup (for floating panels). */
  inlineAnswer?: boolean;
}

export interface CoachAction {
  mode: Exclude<LearnerAiMode, 'socratic_hint'>;
  label: string;
  icon: typeof SparklesIcon;
}

export const ACTIONS: Record<AiCoachContext, CoachAction[]> = {
  lesson: [
    { mode: 'quiz_me', label: 'Quiz me', icon: MessageCircleQuestionIcon },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheckIcon },
  ],
  problem: [
    { mode: 'test_feedback', label: 'Test feedback', icon: FlaskConicalIcon },
    { mode: 'quiz_me', label: 'Quiz me', icon: MessageCircleQuestionIcon },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheckIcon },
  ],
  checkpoint: [
    { mode: 'wrong_answer_explanation', label: 'Explain a miss', icon: LightbulbIcon },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheckIcon },
  ],
};

const ALL_CONTEXTS: readonly AiCoachContext[] = ['lesson', 'problem', 'checkpoint'];

export const DEEP_DIVE_ACTIONS: (CoachAction & { contexts: readonly AiCoachContext[] })[] = [
  {
    mode: 'concept_explanation',
    label: 'Explain simply',
    icon: BookOpenIcon,
    contexts: ALL_CONTEXTS,
  },
  {
    mode: 'worked_example',
    label: 'Walk through an example',
    icon: WorkflowIcon,
    contexts: ['lesson', 'problem'],
  },
  {
    mode: 'invariant_check',
    label: 'Find the invariant',
    icon: WaypointsIcon,
    contexts: ['problem'],
  },
  {
    mode: 'edge_case_probe',
    label: 'Explore edge cases',
    icon: ScanSearchIcon,
    contexts: ['problem'],
  },
  {
    mode: 'complexity_coach',
    label: 'Reason about complexity',
    icon: TimerIcon,
    contexts: ['problem'],
  },
  {
    mode: 'approach_compare',
    label: 'Compare approaches',
    icon: GitCompareArrowsIcon,
    contexts: ['problem'],
  },
  { mode: 'debug_strategy', label: 'Plan a debug pass', icon: BugIcon, contexts: ['problem'] },
  { mode: 'recall_drill', label: 'Recall drill', icon: ListChecksIcon, contexts: ALL_CONTEXTS },
  {
    mode: 'teach_back',
    label: 'Teach it back',
    icon: MessageSquareQuoteIcon,
    contexts: ALL_CONTEXTS,
  },
  { mode: 'study_plan', label: 'Next study steps', icon: CalendarDaysIcon, contexts: ALL_CONTEXTS },
];

function wrongAnswerPrompt(answer: AiCoachWrongAnswer | undefined): string | undefined {
  if (!answer) return undefined;
  const questionId = answer.questionId.replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 100);
  const selected =
    answer.selectedChoiceIndex == null ? 'none' : String(Math.max(0, answer.selectedChoiceIndex));
  return `Question id ${questionId}; selected option index ${selected}. Explain the misconception without revealing unrelated answers.`;
}

function testPrompt(evidence: AiCoachTestEvidence | undefined): string | undefined {
  if (!evidence) return undefined;
  const total = Math.max(0, Math.round(evidence.total));
  const passed = Math.max(0, Math.min(total, Math.round(evidence.passed)));
  return `Canonical test summary: ${passed} of ${total} passed; latest status ${evidence.latest}. Give test-grounded guidance without requesting or reconstructing source code.`;
}

export function promptFor(
  mode: LearnerAiMode,
  answer: AiCoachWrongAnswer | undefined,
  evidence: AiCoachTestEvidence | undefined,
  learnerNote?: string,
): string | undefined {
  const cleanNote = learnerNote?.trim().slice(0, 320) ?? '';
  let base: string | undefined;
  if (mode === 'wrong_answer_explanation') base = wrongAnswerPrompt(answer);
  else if (mode === 'test_feedback' || mode === 'debug_strategy') base = testPrompt(evidence);
  if (!cleanNote) return base;
  return base ? `${base} Learner note: ${cleanNote}` : cleanNote;
}

export function usesTestEvidence(mode: LearnerAiMode | undefined): boolean {
  return mode === 'test_feedback' || mode === 'debug_strategy';
}
