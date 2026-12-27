import type { CoachPrompt } from './coachPromptModel';
import { LEARN_PROMPTS } from './coachPromptsLearn';
import {
  BUSINESS_PROMPTS,
  CAREER_PROMPTS,
  INTERVIEW_PROMPTS,
  PLAN_PROMPTS,
} from './coachPromptsWork';

export const COACH_PROMPT_CATEGORIES = [
  { id: 'understand', label: 'Understand' },
  { id: 'practice', label: 'Practice' },
  { id: 'debug', label: 'Your code' },
  { id: 'interview', label: 'Interviews' },
  { id: 'plan', label: 'Plan' },
  { id: 'career', label: 'Career' },
  { id: 'business', label: 'Business' },
] as const;

export const COACH_PROMPTS: readonly CoachPrompt[] = [
  ...LEARN_PROMPTS,
  ...INTERVIEW_PROMPTS,
  ...PLAN_PROMPTS,
  ...CAREER_PROMPTS,
  ...BUSINESS_PROMPTS,
];
