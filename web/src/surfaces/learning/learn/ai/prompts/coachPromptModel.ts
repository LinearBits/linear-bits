import type { TemplateDefinition, TemplateSegment } from '@linearbits/shared/templates';
import type { TextTemplatePayload } from '@linearbits/shared/templates/ui';

/** One message to the coach, under the key `prompt`. */
export type CoachPrompt = TemplateDefinition<TextTemplatePayload>;

export const COACH_PROMPT_SURFACE = 'coach-prompts';

/** The gaps a filled prompt still has, as they stand in its text: `[[Topic]]`. */
export const promptBlanks = (segments: readonly TemplateSegment[]): readonly string[] =>
  segments.flatMap(({ kind, text }) => (kind === 'missing' ? [text] : []));

/** The first blank an inserted prompt left that is still in the message. */
export function openPromptBlank(message: string, blanks: readonly string[]) {
  const [first] = blanks
    .map((text) => ({ text, at: message.indexOf(text), name: text.slice(2, -2) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at);
  return first;
}
