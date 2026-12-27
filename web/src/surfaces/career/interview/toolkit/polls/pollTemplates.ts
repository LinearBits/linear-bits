/** Ready polls for the composer. */
import type { PollKind } from './pollsLogic';

type PollCategory = 'quick' | 'team' | 'interview' | 'study';

export const POLL_CATEGORIES = [
  { id: 'quick', label: 'Quick checks' },
  { id: 'team', label: 'Team decisions' },
  { id: 'interview', label: 'Interviews' },
  { id: 'study', label: 'Study and teaching' },
] as const;

export interface PollTemplate {
  id: string;
  /**
   * Stored with the poll. The first template of a kind is the one a shortcut opens.
   * Anything about a candidate is `hire`: that kind stays off a board the candidate can see.
   */
  kind: PollKind;
  label: string;
  category: PollCategory;
  question: string;
  options: string[];
  multi?: boolean | undefined;
  anonymous?: boolean | undefined;
}

export const POLL_TEMPLATES: PollTemplate[] = [
  {
    id: 'yesno',
    kind: 'yesno',
    label: 'Yes / No',
    category: 'quick',
    question: 'Are we ready to move on?',
    options: ['Yes', 'No', 'Unsure'],
  },
  {
    id: 'fist',
    kind: 'fist',
    label: 'Fist of five',
    category: 'team',
    question: 'How confident are you in this plan?',
    options: ['1', '2', '3', '4', '5'],
  },
  {
    id: 'thumbs',
    kind: 'thumbs',
    label: 'Thumbs',
    category: 'quick',
    question: 'Thumbs on the proposal?',
    options: ['Thumbs up', 'Thumbs down', 'Neutral'],
  },
  {
    id: 'confidence',
    kind: 'confidence',
    label: 'Confidence',
    category: 'team',
    question: 'How confident are we in the estimate?',
    options: ['Low', 'Medium', 'High'],
  },
  {
    id: 'hire',
    kind: 'hire',
    label: 'Hire call',
    category: 'interview',
    question: 'Initial hire call for this candidate?',
    options: ['Strong hire', 'Hire', 'No hire', 'Strong no hire'],
  },
  {
    id: 'custom',
    kind: 'custom',
    label: 'Custom',
    category: 'quick',
    question: '',
    options: ['Option A', 'Option B'],
  },
  {
    id: 'level-call',
    kind: 'hire',
    label: 'Level call',
    category: 'interview',
    question: 'Which level did this round show?',
    options: ['Below the role', 'At the role', 'One level up', 'Not enough to tell'],
    anonymous: true,
  },
  {
    id: 'weakest-signal',
    kind: 'hire',
    label: 'Weakest signal',
    category: 'interview',
    question: 'Which signals still need another look?',
    options: ['Problem solving', 'Code quality', 'System design', 'Communication', 'Ownership'],
    multi: true,
  },
  {
    id: 'pace',
    kind: 'custom',
    label: 'Pace check',
    category: 'study',
    question: 'How is the pace?',
    options: ['Slow down', 'About right', 'Speed up'],
    anonymous: true,
  },
  {
    id: 'got-it',
    kind: 'custom',
    label: 'Did it land?',
    category: 'study',
    question: 'Could you explain this to someone else now?',
    options: ['Yes, with the code', 'Yes, the idea only', 'Not yet'],
    anonymous: true,
  },
  {
    id: 'big-o',
    kind: 'custom',
    label: 'Guess the cost',
    category: 'study',
    question: 'What is the time complexity of this solution?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)'],
  },
  {
    id: 'next-pattern',
    kind: 'custom',
    label: 'Next topic',
    category: 'study',
    question: 'What should we practice next?',
    options: ['Arrays and hashing', 'Two pointers', 'Trees', 'Graphs', 'Dynamic programming'],
    multi: true,
  },
  {
    id: 'ship-it',
    kind: 'custom',
    label: 'Ship it?',
    category: 'team',
    question: 'Do we release this today?',
    options: ['Ship it', 'Ship behind a flag', 'Fix one thing first', 'Wait'],
  },
  {
    id: 'consent',
    kind: 'custom',
    label: 'Consent round',
    category: 'team',
    question: 'Can you live with this decision?',
    options: ['Yes', 'Yes, with a concern', 'No, I have an objection'],
  },
  {
    id: 'effort',
    kind: 'custom',
    label: 'Rough size',
    category: 'team',
    question: 'How big is this piece of work?',
    options: ['An hour', 'A day', 'A week', 'Split it first'],
  },
  {
    id: 'meeting-worth',
    kind: 'custom',
    label: 'Worth the time?',
    category: 'quick',
    question: 'Was this session worth your time?',
    options: ['Well worth it', 'Fine', 'Could have been a message'],
    anonymous: true,
  },
];
