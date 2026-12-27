/** Ready objectives and run-of-show plans for interview prep. */
import type { TemplateDefinition, TemplateVariable } from '@linearbits/shared/templates';
import type { TextTemplatePayload } from '@linearbits/shared/templates/ui';
import type { InterviewAgendaItem } from '@/lib/interview/interviewLaunch';

export const PREP_CATEGORIES = [
  { id: 'engineering', label: 'Engineering' },
  { id: 'people', label: 'People and behavioral' },
  { id: 'other', label: 'Other roles' },
  { id: 'practice', label: 'Practice' },
] as const;

const ROLE: TemplateVariable = {
  key: 'role',
  label: 'Role',
  placeholder: 'Backend engineer',
};
const CANDIDATE: TemplateVariable = {
  key: 'candidate',
  label: 'Candidate',
  placeholder: 'Priya Shah',
};
const COMPANY: TemplateVariable = {
  key: 'company',
  label: 'Company or team',
  placeholder: 'Payments team at Northwind',
};
const LEVEL: TemplateVariable = {
  key: 'level',
  label: 'Level',
  type: 'choice',
  defaultValue: 'senior',
  options: [
    { value: 'junior', label: 'Junior' },
    { value: 'mid-level', label: 'Mid-level' },
    { value: 'senior', label: 'Senior' },
    { value: 'staff', label: 'Staff' },
  ],
};
const SKILL: TemplateVariable = {
  key: 'skill',
  label: 'Skill in question',
  placeholder: 'designing for failure',
  options: [
    { value: 'writing correct code under time pressure' },
    { value: 'designing for failure' },
    { value: 'explaining technical choices to non-engineers' },
    { value: 'leading without authority' },
  ],
};
const DOUBT: TemplateVariable = {
  key: 'open_question',
  label: 'What is still open',
  placeholder: 'whether they have run a service in production',
};
const DAY_ONE: TemplateVariable = {
  key: 'first_project',
  label: 'First project',
  placeholder: 'move card payments to the new ledger',
};
const TOPIC: TemplateVariable = {
  key: 'topic',
  label: 'Topic',
  placeholder: 'sliding window',
  options: [
    { value: 'sliding window' },
    { value: 'graph search' },
    { value: 'dynamic programming' },
    { value: 'rate limiter design' },
  ],
};

/** Offered in the editor when someone writes their own. */
export const PREP_VARIABLES: readonly TemplateVariable[] = [
  ROLE,
  CANDIDATE,
  COMPANY,
  LEVEL,
  SKILL,
  TOPIC,
];

const objective = (
  id: string,
  title: string,
  category: string,
  when: string,
  text: string,
  variables: readonly TemplateVariable[],
): TemplateDefinition<TextTemplatePayload> => ({
  id,
  title,
  category,
  when,
  payload: { objective: text },
  variables,
});

export const OBJECTIVE_TEMPLATES: readonly TemplateDefinition<TextTemplatePayload>[] = [
  objective(
    'level-check',
    'Set the level',
    'engineering',
    'You like the candidate but not the title',
    'Decide whether to offer the {{role}} role at the {{level}} level or one level down. Look for {{#if level is "junior"}}how fast they pick things up{{else}}work they led without being told how{{/if}}.',
    [ROLE, LEVEL],
  ),
  objective(
    'one-skill',
    'Settle one skill',
    'engineering',
    'Earlier rounds agree on everything but this',
    'Find out if {{candidate}} is strong enough at {{skill}} for the {{role}} role. Leave the other areas to the rounds that already covered them.',
    [CANDIDATE, SKILL, ROLE],
  ),
  objective(
    'first-screen',
    'First screen',
    'engineering',
    'The first technical conversation',
    'Decide if a full loop for {{role}} is worth everyone’s time: working code, clear thinking out loud, and a real interest in {{company}}.',
    [ROLE, COMPANY],
  ),
  objective(
    'day-one',
    'Ready for the first project',
    'engineering',
    'A role with work already waiting',
    'Decide whether {{candidate}} could {{first_project}} in the first three months, and what help they would need to do it.',
    [CANDIDATE, DAY_ONE],
  ),
  objective(
    'system-design-depth',
    'Design depth',
    'engineering',
    'An architecture round',
    'See how {{candidate}} takes an unclear problem to a design that holds up: what they ask, what they leave out, and what they do when a part fails.',
    [CANDIDATE],
  ),
  objective(
    'open-question',
    'Close an open question',
    'people',
    'A last round before the decision',
    'The panel is split on one point: {{open_question}}. Get enough evidence to settle it, with examples we can quote in the debrief.',
    [DOUBT],
  ),
  objective(
    'works-with-us',
    'How they work with others',
    'people',
    'A behavioral round',
    'Learn how {{candidate}} handles disagreement, feedback and a plan that changed, using real stories and their own part in each.',
    [CANDIDATE],
  ),
  objective(
    'manager-hire',
    'Hire a manager',
    'people',
    'First-line and senior managers',
    'Decide if {{candidate}} would make the people at {{company}} better at their work: who they have grown, what they did when someone struggled, and how they deliver.',
    [CANDIDATE, COMPANY],
  ),
  objective(
    'customer-role',
    'A customer-facing role',
    'other',
    'Sales, support and success',
    'Decide whether a customer would trust {{candidate}} after ten minutes. Watch how they listen, what they promise, and how they say no.',
    [CANDIDATE],
  ),
  objective(
    'mock-practice',
    'Practice with a goal',
    'practice',
    'A mock interview with a friend',
    'Practice {{topic}} under real conditions. By the end, {{candidate}} knows one thing to keep doing and one thing to study before the next round.',
    [TOPIC, { ...CANDIDATE, label: 'Who is practicing' }],
  ),
];

export const AGENDA_MAX_ITEMS = 16;

export interface AgendaPayload {
  items: Omit<InterviewAgendaItem, 'id'>[];
}

type Step = readonly [label: string, minutes: number, detail: string];

const agenda = (
  id: string,
  title: string,
  category: string,
  when: string,
  steps: readonly Step[],
  variables?: readonly TemplateVariable[],
): TemplateDefinition<AgendaPayload> => ({
  id,
  title,
  category,
  when,
  payload: { items: steps.map(([label, minutes, detail]) => ({ label, minutes, detail })) },
  variables,
});

export const AGENDA_TEMPLATES: readonly TemplateDefinition<AgendaPayload>[] = [
  agenda('one-problem', 'One problem, done well', 'engineering', 'A 45-minute coding round', [
    ['Hello and plan', 4, 'Names, how the hour runs, thinking out loud is welcome'],
    ['Understand the problem', 7, 'They restate it and ask for limits and edge cases'],
    ['Write the solution', 22, 'Hint after three quiet minutes, and write down which hint'],
    ['Test and improve', 7, 'Their own cases first, then the time and space cost'],
    ['Their questions', 5, 'Stop coding on time so this never gets cut'],
  ]),
  agenda(
    'two-stage-coding',
    'Warm-up, then the real one',
    'engineering',
    'A 60-minute round for a nervous candidate',
    [
      ['Hello and plan', 5, 'One easy question about recent work'],
      ['Warm-up problem', 12, 'Short and winnable. It calms the room and shows habits'],
      ['Main problem', 30, 'Same data as the warm-up, one harder requirement'],
      ['Look back', 6, 'What would they clean up before a review?'],
      ['Their questions', 7, 'About the {{role}} role and {{company}}'],
    ],
    [ROLE, COMPANY],
  ),
  agenda(
    'design-hour',
    'System design hour',
    'engineering',
    'Senior and staff architecture rounds',
    [
      ['Set the problem', 5, 'Say what you care about: scale, cost or correctness'],
      ['Requirements', 8, 'Reads, writes, size, and what may be a little out of date'],
      ['First design', 15, 'The whole path before any one box gets detail'],
      ['Go deep on {{deep_dive}}', 17, 'What breaks first, and how would they notice?'],
      ['Change one thing', 8, 'Ten times the traffic, or a region goes down'],
      ['Their questions', 7, 'How decisions like this get made here'],
    ],
    [
      {
        key: 'deep_dive',
        label: 'Part to go deep on',
        placeholder: 'the write path',
        options: [
          { value: 'the write path' },
          { value: 'the data model' },
          { value: 'caching' },
          { value: 'failure and recovery' },
        ],
      },
    ],
  ),
  agenda(
    'review-a-change',
    'Review a pull request',
    'engineering',
    'Reading code, not writing it',
    [
      ['Hello and context', 5, 'What the change is for and who asked for it'],
      ['Read alone', 8, 'Say nothing. Notes are fine'],
      ['Walk through it', 17, 'Most important comment first, and why it matters'],
      ['Fix one together', 9, 'They choose which. You type if they prefer'],
      ['Their questions', 6, 'How reviews work on this team'],
    ],
  ),
  agenda('phone-screen', 'Phone screen', 'engineering', 'The first 30 minutes', [
    ['Hello', 3, 'Can they hear and see the editor?'],
    ['Recent work', 6, 'One project, their part in it'],
    ['One small problem', 15, 'Something with a clean answer and one trap'],
    ['Their questions', 6, 'Say when they will hear from you, with a date'],
  ]),
  agenda(
    'three-stories',
    'Three stories',
    'people',
    'A 45-minute behavioral round',
    [
      ['Hello and plan', 4, 'Three stories, about ten minutes each. Pauses are fine'],
      ['A thing you owned', 11, 'Situation, their part, the result, and what they would change'],
      ['A disagreement', 11, 'What did the other person want, and why was it reasonable?'],
      ['A time about {{value}}', 11, 'Ask for the date, the names and the numbers'],
      ['Their questions', 8, 'Answer honestly, including the hard parts'],
    ],
    [
      {
        key: 'value',
        label: 'Value to explore',
        placeholder: 'learning from a mistake',
        options: [
          { value: 'learning from a mistake' },
          { value: 'helping someone grow' },
          { value: 'working with little direction' },
          { value: 'putting the customer first' },
        ],
      },
    ],
  ),
  agenda('manager-hour', 'Engineering manager hour', 'people', 'People, delivery and judgment', [
    ['Hello and plan', 5, 'What the team is like today'],
    ['Growing someone', 14, 'Who, what they saw early, and where that person is now'],
    ['A hard conversation', 12, 'Ask them to say the first two sentences as they said them'],
    ['A plan that slipped', 14, 'What they cut, who they told, and when'],
    ['Your team, your problem', 8, 'Give them a real one and think together'],
    ['Their questions', 7, 'Leave the room to them'],
  ]),
  agenda('product-case', 'Product case', 'other', 'Product and design roles', [
    ['Hello and the prompt', 5, 'Read it together and answer questions about it'],
    ['Who is it for', 12, 'One group of people and the moment that hurts most'],
    ['Three routes', 15, 'Quantity first. No judging yet'],
    ['One small release', 15, 'What ships, what waits, and why'],
    ['How we would know', 6, 'One number and the point to stop'],
    ['Their questions', 7, 'How ideas become work here'],
  ]),
  agenda('sales-roleplay', 'Discovery call role-play', 'other', 'Sales and success roles', [
    ['Set the scene', 5, 'You are the buyer. Give one page of background'],
    ['The call', 15, 'Stay in character. Raise one honest objection'],
    ['Look back together', 8, 'Ask what they would change before you say anything'],
    ['Same call, again', 7, 'Only the first five minutes. Did the feedback land?'],
    ['A real deal', 5, 'One they lost, and when they knew'],
    ['Their questions', 5, 'Territory, targets, support'],
  ]),
  agenda(
    'mock-with-feedback',
    'Mock with feedback',
    'practice',
    'Practice before the real thing',
    [
      ['Agree the rules', 3, 'Topic: {{topic}}. Real timing, hints only when asked'],
      ['The problem', 27, 'Treat it as the real interview, camera on'],
      ['Self-review', 5, 'They go first: what felt slow, what felt good'],
      ['Feedback', 7, 'Two things to keep, one to change, with the exact moment'],
      ['Next session', 3, 'Pick a date and one thing to practice until then'],
    ],
    [TOPIC],
  ),
];

/** Usable sections from stored data: named, at least a minute, never more than fit. */
export function readAgendaItems(raw: unknown): AgendaPayload['items'] {
  const items = (raw as Partial<AgendaPayload> | null)?.items;
  if (!Array.isArray(items)) return [];
  return items
    .flatMap((item: Partial<InterviewAgendaItem> | null) => {
      const label = typeof item?.label === 'string' ? item.label.trim().slice(0, 80) : '';
      if (!label) return [];
      const minutes = Math.round(Number(item?.minutes));
      return [
        {
          label,
          detail: typeof item?.detail === 'string' ? item.detail.trim().slice(0, 200) : '',
          minutes: Number.isFinite(minutes) ? Math.min(180, Math.max(1, minutes)) : 5,
        },
      ];
    })
    .slice(0, AGENDA_MAX_ITEMS);
}
