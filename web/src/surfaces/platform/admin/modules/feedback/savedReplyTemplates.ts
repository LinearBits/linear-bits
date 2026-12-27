import type {
  TemplateDefinition,
  TemplateValues,
  TemplateVariable,
} from '@linearbits/shared/templates';
import { renderTemplate, templateVariables } from '@linearbits/shared/templates';
import type { AdminFeedbackRecord, FeedbackSavedReply } from '@linearbits/shared/feedback/types';

type SavedReplyPayload = { readonly body: string };
export type SavedReplyTemplate = TemplateDefinition<SavedReplyPayload>;

/** What every report can answer by itself. */
export const SAVED_REPLY_REPORT_VARIABLES: readonly TemplateVariable[] = [
  { key: 'name', label: 'First name', placeholder: 'Ada' },
  { key: 'reference', label: 'Reference', placeholder: 'FB-7K2QMX' },
];

/** Shared by key: a stored reply keeps its text only, so the fields are described here. */
export const SAVED_REPLY_VARIABLES: readonly TemplateVariable[] = [
  ...SAVED_REPLY_REPORT_VARIABLES,
  {
    key: 'reply_by',
    label: 'Next reply by',
    type: 'date',
    defaultValue: '@today+2b',
    help: 'Two working days from today, unless you change it.',
  },
  {
    key: 'what_changed',
    label: 'What changed',
    type: 'longText',
    placeholder: 'The code editor keeps your draft when you switch tabs.',
  },
  {
    key: 'workaround',
    label: 'What to do for now',
    type: 'longText',
    placeholder: 'Open the problem in a private window and sign in again.',
  },
  {
    key: 'explanation',
    label: 'How it works',
    type: 'longText',
    placeholder: 'A plan keeps its order, so new problems go to the end.',
  },
  {
    key: 'amount',
    label: 'Amount and currency',
    // The report does not say what the person paid in, so nothing here may guess it.
    type: 'text',
    placeholder: 'US$19.00',
    help: 'Write the currency too: the reply shows this as you type it.',
  },
  {
    key: 'arrival',
    label: 'When it arrives',
    placeholder: '5 to 10 business days',
    options: ['3 to 5 business days', '5 to 10 business days'].map((value) => ({ value })),
  },
  {
    key: 'topic',
    label: 'What the report is about',
    placeholder: 'the print view of a study plan',
  },
];

const reply = (
  id: string,
  title: string,
  when: string,
  lines: readonly string[],
): SavedReplyTemplate => ({
  id: `ready-${id}`,
  title,
  when,
  payload: { body: lines.join('\n') },
  variables: SAVED_REPLY_VARIABLES,
});

/** Ready to send, or to copy into the team list and change. */
export const READY_REPLIES: readonly SavedReplyTemplate[] = [
  reply('looking-into-it', 'We are looking into it', 'First answer to a new report', [
    'Hi {{name}},',
    '',
    'Thank you for telling us about this. We have your report as {{reference}} and we are looking into it.',
    '',
    'You will hear from us again by {{reply_by}}.',
  ]),
  reply('more-details', 'Ask for details', 'You cannot tell what happened yet', [
    'Hi {{name}},',
    '',
    'Thank you for the report. To find the cause of {{reference}}, we need a little more from you:',
    '',
    '- The page you were on',
    '- What you did just before it happened',
    '- What you expected to see',
    '- A screenshot, if you have one',
  ]),
  reply('browser-and-device', 'Ask for browser and device', 'You cannot make it happen yourself', [
    'Hi {{name}},',
    '',
    'We tried to make this happen on our side and could not. Which browser and device do you use, and does it still happen in a private window?',
    '',
    'Your answer goes straight to {{reference}}.',
  ]),
  reply('fix-is-live', 'The fix is live', 'The change has shipped', [
    'Hi {{name}},',
    '',
    'The problem you reported in {{reference}} is fixed. {{what_changed}}',
    '',
    'Please reload the page and try again. If it still happens, reply here and we will look again.',
  ]),
  reply('workaround', 'A way around it for now', 'The fix will take a while', [
    'Hi {{name}},',
    '',
    'We found the cause of {{reference}} and we are working on a fix. Until it is ready, this works:',
    '',
    '{{workaround}}',
    '',
    'We will write to you when the fix is live.',
  ]),
  reply('known-problem', 'We already know this one', 'Someone else reported it first', [
    'Hi {{name}},',
    '',
    'Thank you for writing. Other people reported the same problem, and we are already working on it. We added {{reference}} to that work, so you will hear from us when it is fixed.',
  ]),
  reply('idea-noted', 'Thank you for the idea', 'A request for something new', [
    'Hi {{name}},',
    '',
    'Thank you for the idea about {{topic}}. We read every request, and yours is saved as {{reference}}.',
    '',
    'I cannot promise a date. What would it help you do? A short example from your own work helps us decide.',
  ]),
  reply('works-as-planned', 'This works as planned', 'It looks wrong but is not', [
    'Hi {{name}},',
    '',
    'Thank you for checking with us. This is how it is meant to work: {{explanation}}',
    '',
    'If that does not fit what you are trying to do, tell us more and we will look at it again.',
  ]),
  reply('refund-sent', 'The refund is on its way', 'You already sent the refund', [
    'Hi {{name}},',
    '',
    'We sent your refund of {{amount}}. It goes back to the way you paid and usually takes {{arrival}} to arrive.',
    '',
    'If it is not there after that, reply here and mention {{reference}}.',
  ]),
  reply('closing-quiet', 'Closing a quiet report', 'No answer to your last question', [
    'Hi {{name}},',
    '',
    'We have not heard back from you, so we are closing {{reference}} for now.',
    '',
    'If you still need help, reply to this message and we will pick it up again.',
  ]),
];

export function savedReplyContext(
  record: Pick<AdminFeedbackRecord, 'profileName' | 'reference'>,
): TemplateValues {
  return {
    name: record.profileName?.trim().split(/\s+/)[0] || 'there',
    reference: record.reference,
  };
}

// Between backticks, `{{ }}` and `[[ ]]` are code. Both rules match `replies.go`.
const CODE = /```[\s\S]*?```|`[^`\n]*`/g;
const BLANK = /\{\{([^{}\n]*)\}\}|\[\[([^[\]\n]+)\]\]/;

/** The first blank nobody filled in, by its label; the reporter would get it as an email. */
export function savedReplyBlank(text: string): string | undefined {
  const match = BLANK.exec(text.replace(CODE, ' '));
  if (!match) return undefined;
  const key = (match[1] ?? match[2] ?? '').trim();
  return SAVED_REPLY_VARIABLES.find((variable) => variable.key === key)?.label ?? match[0];
}

/** A stored reply as a template: its text, and a description of each blank in it. */
export function savedReplyTemplate(
  row: Pick<FeedbackSavedReply, 'id' | 'title' | 'body'>,
): SavedReplyTemplate {
  return {
    id: row.id,
    title: row.title,
    payload: { body: row.body },
    variables: SAVED_REPLY_VARIABLES,
  };
}

/** True when the report alone cannot fill the reply. */
export function savedReplyHasBlanks(
  template: Pick<SavedReplyTemplate, 'payload' | 'variables'>,
): boolean {
  return templateVariables(template).some(
    (variable) => !SAVED_REPLY_REPORT_VARIABLES.some((known) => known.key === variable.key),
  );
}

/**
 * Fills what the report knows. Any other tag stays as it was written, which is
 * how a reply stored before templates had more variables has always read.
 */
export function fillSavedReply(
  body: string,
  record: Pick<AdminFeedbackRecord, 'profileName' | 'reference'>,
): string {
  return renderTemplate(body, savedReplyContext(record), {
    variables: SAVED_REPLY_REPORT_VARIABLES,
    missing: 'keep',
  });
}
