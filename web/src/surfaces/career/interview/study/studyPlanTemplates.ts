/** Ready session plans for a study board: a goal and the steps to get there. */
import type { TemplateDefinition, TemplateVariable } from '@linearbits/shared/templates';
import type { TextTemplatePayload } from '@linearbits/shared/templates/ui';

export const STUDY_PLAN_CATEGORIES = [
  { id: 'problems', label: 'Problem solving' },
  { id: 'interviews', label: 'Interview practice' },
  { id: 'group', label: 'Group sessions' },
] as const;

const TOPIC: TemplateVariable = {
  key: 'topic',
  label: 'Topic',
  placeholder: 'sliding window',
  options: [
    { value: 'sliding window' },
    { value: 'binary search' },
    { value: 'trees' },
    { value: 'graphs' },
    { value: 'dynamic programming' },
  ],
};
const COUNT: TemplateVariable = {
  key: 'problem_count',
  label: 'How many problems',
  type: 'choice',
  defaultValue: '3',
  options: [{ value: '2' }, { value: '3' }, { value: '5' }],
};
const MINUTES: TemplateVariable = {
  key: 'minutes',
  label: 'Minutes for each',
  type: 'choice',
  defaultValue: '25',
  options: [{ value: '15' }, { value: '25' }, { value: '40' }],
};
const DATE: TemplateVariable = {
  key: 'date',
  label: 'Next session',
  type: 'date',
  defaultValue: '@today+7d',
};

/** Offered in the editor when someone writes their own. */
export const STUDY_PLAN_VARIABLES: readonly TemplateVariable[] = [TOPIC, COUNT, MINUTES, DATE];

const plan = (
  id: string,
  title: string,
  category: string,
  when: string,
  goal: string,
  steps: readonly string[],
  variables: readonly TemplateVariable[] = [],
): TemplateDefinition<TextTemplatePayload> => ({
  id,
  title,
  category,
  when,
  payload: { goal, steps: steps.join('\n') },
  variables,
});

export const STUDY_PLAN_TEMPLATES: readonly TemplateDefinition<TextTemplatePayload>[] = [
  plan(
    'pattern-drill',
    'Pattern drill',
    'problems',
    'One pattern until it feels automatic',
    'Recognize {{topic}} from the problem statement alone, and write the core loop without looking anything up.',
    [
      'Each say when {{topic}} is the right tool, in one sentence',
      'Solve {{problem_count}} problems, {{minutes}} minutes each, easiest first',
      'After each one, name the clue in the statement that gave it away',
      'Write the shared template from memory and compare',
      'Put the one mistake that came up twice on a memory card',
    ],
    [TOPIC, COUNT, MINUTES],
  ),
  plan(
    'stuck-together',
    'Unstick a hard one',
    'problems',
    'A problem that beat all of you',
    'Get everyone from "no idea" to a working solution for {{problem}}, and be able to say what we were missing.',
    [
      'Each explain it back in your own words',
      'Solve the smallest version by hand',
      'Write the slow version and run it',
      'Find the work it repeats',
      'Only now open the replay, and stop at the first surprise',
      'Write the final version without looking',
    ],
    [{ key: 'problem', label: 'Problem', placeholder: 'Median of Two Sorted Arrays' }],
  ),
  plan(
    'contest-review',
    'Contest review',
    'problems',
    'The day after a contest or an assessment',
    'Turn the problems we missed into two things to practice this week.',
    [
      'List what each of us solved and where the time went',
      'Redo the first missed problem together',
      'Compare the three shortest solutions',
      'Name the pattern for each problem',
      'Pick two patterns to practice before {{date}}',
    ],
    [DATE],
  ),
  plan(
    'mock-night',
    'Mock interview night',
    'interviews',
    'Two to four people taking turns',
    'Everyone gets one real-feeling round on {{topic}} and leaves with one thing to change.',
    [
      'Agree the order and who gives feedback',
      'Round one: {{minutes}} minutes, no help unless asked',
      'Feedback: two things to keep, one to change',
      'Swap and repeat until everyone has had a turn',
      'Each write down the one change you will make',
    ],
    [TOPIC, MINUTES],
  ),
  plan(
    'design-jam',
    'System design jam',
    'interviews',
    'A whiteboard and one open problem',
    'Design {{system}} well enough to defend every box on the board.',
    [
      'Write the requirements, and what we leave out on purpose',
      'Estimate the traffic and the storage',
      'Draw the path of one request from end to end',
      'Break it: which part fails first, and who notices?',
      'List three trade-offs we made and what each one costs',
    ],
    [
      {
        key: 'system',
        label: 'System',
        placeholder: 'a ticket booking service',
        options: [
          { value: 'a ticket booking service' },
          { value: 'a news feed' },
          { value: 'a URL shortener' },
          { value: 'a chat app' },
        ],
      },
    ],
  ),
  plan(
    'story-workshop',
    'Behavioral story workshop',
    'interviews',
    'Before a round about past work',
    'Each of us leaves with three stories that take under two minutes and include a real result.',
    [
      'Write six moments you are proud of or learned from',
      'Pick three that show different strengths',
      'Tell one out loud while someone keeps the time',
      'Listeners: ask for the number, the date or your own part',
      'Cut it to two minutes and tell it again',
    ],
  ),
  plan(
    'teach-back',
    'Teach-back',
    'group',
    'One person learned it, everyone else has not',
    '{{teacher}} explains {{topic}} so well that someone else can solve a new problem with it.',
    [
      'Five-minute explanation, one picture, no code',
      'Questions: anything goes, no matter how basic',
      'Walk through one solved example together',
      'Someone new solves the next problem while the teacher stays quiet',
      'Say what made it click, and keep that sentence on a card',
    ],
    [TOPIC, { key: 'teacher', label: 'Who teaches', placeholder: 'Sam' }],
  ),
  plan(
    'first-session',
    'First session together',
    'group',
    'A new study group or a new partner',
    'Get to know how each of us studies, solve one easy problem together, and agree on a rhythm we can keep.',
    [
      'Say what you are preparing for and by when',
      'Solve one easy problem, everyone talking',
      'Agree how often we meet and how long',
      'Choose the first topic: {{topic}}',
      'Set the next session for {{date}}',
    ],
    [TOPIC, DATE],
  ),
  plan(
    'weekly-check-in',
    'Weekly check-in',
    'group',
    'A short meeting that keeps a group going',
    'Keep each other honest: what got done, what got in the way, and one goal each until {{date}}.',
    [
      'Each share one win and one miss',
      'Review the memory cards that are due',
      'Solve one short problem together',
      'Each name one goal small enough to finish',
      'Write who will check on whom',
    ],
    [DATE],
  ),
];

/** One step on each line. Bullets and numbers people paste in are dropped. */
export function readPlanSteps(text: string | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
}
