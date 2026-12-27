import type { TemplateDefinition } from '@linearbits/shared/templates';
import { useTemplateLibrary } from '@/lib/templates';
import { MAX_OPTION, MAX_OPTIONS, isPollKind, type PollKind } from './pollsLogic';
import { POLL_TEMPLATES } from './pollTemplates';

export interface PollPayload {
  kind: PollKind;
  question: string;
  options: string[];
  multi: boolean;
  anonymous: boolean;
}

const POLL_DEFINITIONS: readonly TemplateDefinition<PollPayload>[] = POLL_TEMPLATES.filter(
  // An empty poll is what the composer already starts from.
  (template) => template.question,
).map(({ id, kind, label, category, question, options, multi, anonymous }) => ({
  id,
  title: label,
  category,
  when: question,
  payload: { kind, question, options, multi: !!multi, anonymous: !!anonymous },
}));

/** A usable poll from stored data, whatever version of the app wrote it. */
export function readPollPayload(raw: unknown): PollPayload {
  const poll = (raw ?? {}) as Partial<PollPayload>;
  return {
    kind: isPollKind(poll.kind) ? poll.kind : 'custom',
    question: typeof poll.question === 'string' ? poll.question : '',
    options: (Array.isArray(poll.options) ? poll.options : [])
      .filter((option): option is string => typeof option === 'string' && !!option.trim())
      .map((option) => option.slice(0, MAX_OPTION))
      .slice(0, MAX_OPTIONS),
    multi: poll.multi === true,
    anonymous: poll.anonymous === true,
  };
}

export function usePollLibrary() {
  return useTemplateLibrary<PollPayload>('learn', 'interview-polls', POLL_DEFINITIONS);
}
