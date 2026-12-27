/** Ready schedules for the stage timer. */
import type { TimerStage } from './timerLogic';

type TimerCategory = 'interview' | 'study' | 'team';

export const TIMER_CATEGORIES = [
  { id: 'interview', label: 'Interviews' },
  { id: 'study', label: 'Study and practice' },
  { id: 'team', label: 'Team sessions' },
] as const;

export interface TimerTemplate {
  id: string;
  label: string;
  blurb: string;
  category: TimerCategory;
  stages: Omit<TimerStage, 'id'>[];
}

/** The template a problem's study canvas starts the timer on. */
export const STUDY_TIMER_TEMPLATE_ID = 'study-problem-45';

export const TIMER_TEMPLATES: TimerTemplate[] = [
  {
    id: 'technical-60',
    label: 'Technical · 60 min',
    blurb: 'Classic coding loop: warm-up, problem, implementation, review, wrap-up.',
    category: 'interview',
    stages: [
      {
        name: 'Introduction & Warmup',
        minutes: 5,
        description: 'Set expectations, introductions, and candidate background.',
      },
      {
        name: 'Problem Statement & Questions',
        minutes: 10,
        description: 'Present the problem, clarify requirements, discuss edge cases.',
      },
      {
        name: 'Technical Implementation',
        minutes: 30,
        description: 'Hands-on coding, live problem solving, and architecture design.',
      },
      {
        name: 'Testing & Optimization',
        minutes: 10,
        description: 'Walk through test cases, analyze time/space complexity, optimize.',
      },
      {
        name: 'Candidate Q&A & Wrap-up',
        minutes: 5,
        description: 'Answer candidate questions about team, role, and next steps.',
      },
    ],
  },
  {
    id: STUDY_TIMER_TEMPLATE_ID,
    label: 'Study a problem · 45 min',
    blurb: 'The study canvas, column by column: read, watch, write, explain, remember.',
    category: 'study',
    stages: [
      {
        name: 'Read it',
        minutes: 5,
        description: 'Read the brief and the cases; name the pattern before you peek.',
      },
      {
        name: 'Watch it run',
        minutes: 8,
        description: 'Step the replay beside its code; say what each lit line does.',
      },
      {
        name: 'Write it yourself',
        minutes: 20,
        description: 'Code it from memory in your scratch, then run the cases.',
      },
      {
        name: 'Explain it',
        minutes: 7,
        description: 'Walk the doodles out loud; state the invariant in one sentence.',
      },
      {
        name: 'Remember it',
        minutes: 5,
        description: 'Visit the memory room and scene; tie the picture to the trick.',
      },
    ],
  },
  {
    id: 'system-design-45',
    label: 'System design · 45 min',
    blurb: 'Requirements, high-level design, deep dive, trade-offs.',
    category: 'interview',
    stages: [
      {
        name: 'Requirements & Scope',
        minutes: 8,
        description: 'Functional and non-functional requirements, scale estimates.',
      },
      {
        name: 'High-level Design',
        minutes: 12,
        description: 'Core components, data flow, APIs, storage choices.',
      },
      {
        name: 'Deep Dive',
        minutes: 15,
        description: 'Pick the hardest component and go deep: consistency, failure modes.',
      },
      {
        name: 'Trade-offs & Scaling',
        minutes: 7,
        description: 'Bottlenecks, caching, sharding, what you would change.',
      },
      { name: 'Wrap-up', minutes: 3, description: 'Candidate questions and next steps.' },
    ],
  },
  {
    id: 'behavioral-30',
    label: 'Behavioral · 30 min',
    blurb: 'STAR stories across ownership, conflict and growth.',
    category: 'interview',
    stages: [
      {
        name: 'Intro & Role Context',
        minutes: 4,
        description: 'Who we are, what the role needs, how the conversation flows.',
      },
      {
        name: 'Ownership Story',
        minutes: 8,
        description: 'A project they drove end to end. Situation, task, action, result.',
      },
      {
        name: 'Conflict & Collaboration',
        minutes: 8,
        description: 'Disagreement with a peer or manager and how it resolved.',
      },
      {
        name: 'Growth & Feedback',
        minutes: 6,
        description: 'Hard feedback received and what changed afterwards.',
      },
      { name: 'Candidate Questions', minutes: 4, description: 'Their questions, next steps.' },
    ],
  },
  {
    id: 'pair-programming-50',
    label: 'Pair programming · 50 min',
    blurb: 'Build a small feature together in a real codebase.',
    category: 'interview',
    stages: [
      {
        name: 'Codebase Tour',
        minutes: 8,
        description: 'Walk the repo, run the tests, explain the task.',
      },
      { name: 'Plan Together', minutes: 7, description: 'Agree the approach and the first slice.' },
      {
        name: 'Build',
        minutes: 25,
        description: 'Candidate drives; interviewer navigates and asks why.',
      },
      {
        name: 'Review & Refactor',
        minutes: 7,
        description: 'Read the diff back, name the next improvements.',
      },
      { name: 'Wrap-up', minutes: 3, description: 'Questions and next steps.' },
    ],
  },
  {
    id: 'phone-screen-30',
    label: 'Phone screen · 30 min',
    blurb: 'Quick calibration: background, one problem, questions.',
    category: 'interview',
    stages: [
      { name: 'Background', minutes: 7, description: 'Recent work, what they are looking for.' },
      {
        name: 'Coding Problem',
        minutes: 18,
        description: 'One medium problem, talk through the approach first.',
      },
      { name: 'Questions', minutes: 5, description: 'Their questions about the team and process.' },
    ],
  },
  {
    id: 'hiring-manager-45',
    label: 'Hiring manager · 45 min',
    blurb: 'Motivation, one deep project, how they work, and an honest picture of the job.',
    category: 'interview',
    stages: [
      { name: 'Why this role', minutes: 6, description: 'What they want next and why now.' },
      {
        name: 'One Project in Depth',
        minutes: 15,
        description: 'Their part, the hardest call, and what they would change today.',
      },
      {
        name: 'Working Style',
        minutes: 10,
        description: 'Feedback they act on, and what a bad week looks like for them.',
      },
      {
        name: 'The Job as It Is',
        minutes: 6,
        description: 'Tell them the hard parts: on-call, legacy code, open questions.',
      },
      { name: 'Their Questions', minutes: 8, description: 'Leave real time. Say when they hear.' },
    ],
  },
  {
    id: 'case-study-60',
    label: 'Product case · 60 min',
    blurb: 'A product or design problem, from the user to the smallest first release.',
    category: 'interview',
    stages: [
      { name: 'Set the Case', minutes: 5, description: 'Read the prompt. Agree who it is for.' },
      {
        name: 'Users and Needs',
        minutes: 12,
        description: 'Pick one group and the moment that hurts most.',
      },
      {
        name: 'Options',
        minutes: 15,
        description: 'At least three routes before choosing one.',
      },
      {
        name: 'First Release',
        minutes: 15,
        description: 'What ships first, what waits, and what could go wrong.',
      },
      { name: 'Measure It', minutes: 6, description: 'One number, and the point to stop.' },
      { name: 'Questions', minutes: 7, description: 'Theirs first, then yours.' },
    ],
  },
  {
    id: 'portfolio-review-45',
    label: 'Portfolio review · 45 min',
    blurb: 'Two projects told by the candidate, with questions held until the end of each.',
    category: 'interview',
    stages: [
      { name: 'Hello and Plan', minutes: 4, description: 'Say who is here and how it will run.' },
      { name: 'First Project', minutes: 13, description: 'Problem, their part, the result.' },
      { name: 'Questions on It', minutes: 6, description: 'Ask about one decision they made.' },
      { name: 'Second Project', minutes: 11, description: 'A different kind of problem.' },
      { name: 'Questions on It', minutes: 5, description: 'What would they do with more time?' },
      { name: 'Their Questions', minutes: 6, description: 'The team, the work, next steps.' },
    ],
  },
  {
    id: 'mock-swap-60',
    label: 'Mock interview swap · 60 min',
    blurb: 'Two people, two turns. Each is the interviewer once, with feedback while it is fresh.',
    category: 'study',
    stages: [
      { name: 'First Interview', minutes: 22, description: 'One of you solves, the other asks.' },
      { name: 'Feedback', minutes: 6, description: 'Two things to keep, one thing to change.' },
      { name: 'Swap Seats', minutes: 2, description: 'Open the next problem. Drink some water.' },
      { name: 'Second Interview', minutes: 22, description: 'Same rules, other way around.' },
      { name: 'Feedback', minutes: 6, description: 'Two things to keep, one thing to change.' },
      { name: 'Next Time', minutes: 2, description: 'Pick the date and one topic each.' },
    ],
  },
  {
    id: 'timed-pair-90',
    label: 'Two problems · 90 min',
    blurb: 'An online assessment rehearsal: two problems, no help, then an honest review.',
    category: 'study',
    stages: [
      { name: 'Read Both', minutes: 5, description: 'Decide the order. Start with the surer one.' },
      { name: 'First Problem', minutes: 30, description: 'Working first, then clean.' },
      { name: 'Second Problem', minutes: 40, description: 'Write the slow version if stuck.' },
      { name: 'Review', minutes: 15, description: 'Name the pattern you missed. Write one note.' },
    ],
  },
  {
    id: 'panel-debrief-30',
    label: 'Panel debrief · 30 min',
    blurb: 'Written scores first, then evidence, then a decision with a name on it.',
    category: 'team',
    stages: [
      { name: 'Read Scorecards', minutes: 5, description: 'In silence. Nobody speaks first.' },
      { name: 'Where We Differ', minutes: 10, description: 'Only the criteria two points apart.' },
      { name: 'Open Questions', minutes: 7, description: 'What we still do not know, and why.' },
      { name: 'Decide', minutes: 5, description: 'Hire, no hire, or one more round for a reason.' },
      { name: 'Next Steps', minutes: 3, description: 'Who tells the candidate, and by when.' },
    ],
  },
  {
    id: 'team-retro-60',
    label: 'Team retro · 60 min',
    blurb: 'Write alone, group, vote, talk, and leave with owners.',
    category: 'team',
    stages: [
      { name: 'Check-in', minutes: 5, description: 'One word each for how the sprint felt.' },
      { name: 'Write Cards', minutes: 10, description: 'Alone and quiet. One idea on each card.' },
      { name: 'Group and Vote', minutes: 10, description: 'Join the duplicates, then dot-vote.' },
      { name: 'Talk About the Top 3', minutes: 25, description: 'About eight minutes each.' },
      { name: 'Actions', minutes: 8, description: 'At most three, each with a name and a date.' },
      { name: 'Close', minutes: 2, description: 'Was this hour worth it? Thumbs only.' },
    ],
  },
];
