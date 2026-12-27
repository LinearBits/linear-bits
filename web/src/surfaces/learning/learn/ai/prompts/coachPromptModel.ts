import type { TemplateDefinition } from '@linearbits/shared/templates';
import type { TextTemplatePayload } from '@linearbits/shared/templates/ui';

/** One message to the coach, under the key `prompt`. */
export type CoachPrompt = TemplateDefinition<TextTemplatePayload>;

export const COACH_PROMPT_SURFACE = 'coach-prompts';
