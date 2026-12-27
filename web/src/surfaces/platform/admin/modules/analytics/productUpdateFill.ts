import {
  renderTemplatePayload,
  templateReferences,
  templateVariables,
  type TemplateDefinition,
  type TemplateValues,
  type TemplateVariable,
} from '@linearbits/shared/templates';
import type { ProductUpdateStarter } from './productUpdateTemplates';

export type ProductUpdateText = { readonly subject: string; readonly body: string };
export type ProductUpdateTemplate = TemplateDefinition<ProductUpdateText>;

const APP_URL_KEY = 'APP_URL';

const picks = (...values: string[]) => values.map((value) => ({ value }));

/** Described once by key: a stored starter keeps its text only. */
export const PRODUCT_UPDATE_VARIABLES: readonly TemplateVariable[] = [
  { key: APP_URL_KEY, label: 'App address', type: 'url' },
  { key: 'feature', label: 'Feature', placeholder: 'Code replay' },
  { key: 'course', label: 'Course', placeholder: 'Graphs from zero' },
  { key: 'topic', label: 'Topic', placeholder: 'how to talk through a system design round' },
  { key: 'challenge', label: 'Challenge name', placeholder: 'Seven days of binary search' },
  { key: 'policy', label: 'What is changing', placeholder: 'the price of the yearly plan' },
  { key: 'app', label: 'App', placeholder: 'the Study Journal extension' },
  { key: 'version', label: 'Version', placeholder: '1.4' },
  {
    key: 'period',
    label: 'Period',
    defaultValue: 'month',
    options: picks('week', 'month', 'quarter'),
  },
  {
    key: 'change_one',
    label: 'First change',
    type: 'longText',
    placeholder: 'You can fold long solutions line by line.',
  },
  {
    key: 'change_two',
    label: 'Second change',
    type: 'longText',
    placeholder: 'Study plans now show how many problems are left today.',
  },
  {
    key: 'change_three',
    label: 'Third change',
    type: 'longText',
    optional: true,
    placeholder: 'The print view keeps your notes.',
  },
  {
    key: 'what_it_does',
    label: 'What it does',
    type: 'longText',
    placeholder: 'It plays your solution back step by step and shows each variable.',
  },
  {
    key: 'who_it_helps',
    label: 'Who it helps',
    placeholder: 'people preparing for a first coding interview',
  },
  {
    key: 'outcome_one',
    label: 'First outcome',
    placeholder: 'Tell a tree problem from a graph problem',
  },
  {
    key: 'outcome_two',
    label: 'Second outcome',
    placeholder: 'Write a breadth-first search without notes',
  },
  { key: 'lesson_count', label: 'Number of lessons', type: 'number', placeholder: '12' },
  { key: 'event_date', label: 'Date', type: 'date' },
  { key: 'start_date', label: 'Start date', type: 'date' },
  { key: 'maintenance_date', label: 'Maintenance date', type: 'date' },
  { key: 'incident_date', label: 'Date of the problem', type: 'date' },
  { key: 'effective_date', label: 'Starts on', type: 'date' },
  { key: 'end_date', label: 'Last day', type: 'date' },
  { key: 'reply_by', label: 'Sign up by', type: 'date' },
  { key: 'start_time', label: 'Start time', type: 'time' },
  {
    key: 'time_zone',
    label: 'Time zone',
    placeholder: 'UTC',
    remember: true,
    options: picks('UTC', 'CET', 'EET', 'ET', 'PT'),
  },
  {
    key: 'duration',
    label: 'How long',
    placeholder: '45 minutes',
    options: picks('5 minutes', '30 minutes', '1 hour', '2 hours', '7 days'),
  },
  { key: 'host', label: 'Host', placeholder: 'The LinearBits course team' },
  {
    key: 'recording',
    label: 'We will send a recording',
    type: 'toggle',
    optional: true,
  },
  {
    key: 'how_it_works',
    label: 'How it works',
    type: 'longText',
    placeholder: 'You get one problem each morning and one hint each evening.',
  },
  { key: 'question_count', label: 'Number of questions', type: 'number', placeholder: '3' },
  {
    key: 'impact',
    label: 'What people will notice',
    type: 'longText',
    placeholder: 'You will not be able to sign in or run code until it is done.',
  },
  {
    key: 'what_happened',
    label: 'What happened',
    type: 'longText',
    placeholder: 'code runs failed for about 40 minutes.',
    help: 'It follows the date in the same sentence, so start with a small letter.',
  },
  {
    key: 'cause',
    label: 'Cause',
    type: 'longText',
    placeholder: 'A change to the run queue used more memory than we expected.',
  },
  {
    key: 'fix',
    label: 'Fix',
    type: 'longText',
    placeholder: 'We undid the change and ran the failed jobs again.',
  },
  {
    key: 'next_step',
    label: 'Next step',
    type: 'longText',
    optional: true,
    placeholder: 'An alert now tells us when the queue slows down.',
  },
  {
    key: 'what_changes',
    label: 'What is different',
    type: 'longText',
    placeholder: 'New yearly plans cost more. A plan you already have keeps its price.',
  },
  {
    key: 'action_needed',
    label: 'What people need to do',
    type: 'longText',
    placeholder: 'Nothing. Your plan renews as before.',
  },
  {
    key: 'reason',
    label: 'Reason',
    type: 'longText',
    placeholder: 'Few people used it, and the new planner does the same job.',
  },
  {
    key: 'replacement',
    label: 'Replacement',
    optional: true,
    placeholder: 'the planner on the Practice page',
  },
  {
    key: 'data_plan',
    label: 'What happens to saved work',
    type: 'longText',
    placeholder: 'You can export it until the last day. After that we delete it.',
  },
  {
    key: 'link',
    label: 'Link',
    type: 'url',
    placeholder: 'https://example.com/learn',
  },
];

/** The gallery's groups; a badge is one or two words for a single starter. */
const BADGE_GROUPS: Readonly<Record<string, string>> = {
  Update: 'News',
  New: 'News',
  Course: 'News',
  Release: 'News',
  Event: 'Take part',
  Challenge: 'Take part',
  Research: 'Take part',
  Beta: 'Take part',
  Service: 'Service and account',
  Account: 'Service and account',
};

export function productUpdateTemplate(starter: ProductUpdateStarter): ProductUpdateTemplate {
  return {
    id: starter.id,
    title: starter.label,
    category: BADGE_GROUPS[starter.badge] ?? 'Feature tours',
    tags: [starter.badge],
    payload: { subject: starter.subject, body: starter.bodyTemplate ?? starter.body },
    variables: PRODUCT_UPDATE_VARIABLES,
  };
}

export function productUpdateContext(appUrl: string): TemplateValues {
  return { [APP_URL_KEY]: appUrl.trim().replace(/\/+$/, '') };
}

/** True when a person has to answer something before the text is finished. */
export function productUpdateAsks(template: ProductUpdateTemplate): boolean {
  return templateVariables(template).some((variable) => variable.key !== APP_URL_KEY);
}

/** The text the composer shows and posts. A blank stays as it was written. */
export function fillProductUpdate(
  template: Pick<ProductUpdateTemplate, 'payload' | 'variables'>,
  values: TemplateValues,
): ProductUpdateText {
  const { subject, body } = renderTemplatePayload(template.payload, values, {
    variables: templateVariables(template),
    missing: 'keep',
  });
  return { subject, body };
}

/** Names of the blanks still in a finished text, which nobody should receive. */
export function productUpdateBlanks(text: ProductUpdateText): string[] {
  const known = new Map(PRODUCT_UPDATE_VARIABLES.map((variable) => [variable.key, variable.label]));
  return templateReferences(text).map((item) => known.get(item.key) ?? item.label);
}
