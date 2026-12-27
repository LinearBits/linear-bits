import { chain, lanes, minutes, type BoardPreset } from './ideaBoardPresetTypes';

const keyResult = (key: string, title: string, unit: string, value: number, goal: number) => ({
  key,
  kind: 'metric' as const,
  title,
  meta: { tier: 'kpi', agg: 'manual', value, goal, goalLabel: 'Goal', unit, cadence: 'week' },
});

const okrs: BoardPreset = {
  id: 'okrs',
  title: 'Objectives and key results',
  description: 'Two objectives, the numbers that prove them, and the work that moves each number.',
  category: 'Planning',
  keywords: ['okr', 'goals', 'quarter', 'kpi', 'targets', 'metrics'],
  ...lanes(
    [
      {
        key: 'first',
        title: 'Objective 1',
        label: 'This quarter',
        description: 'Say what changes for people, not what you will build.',
        color: 'mint',
        cols: 4,
        cards: [
          {
            key: 'o1',
            title: 'New users succeed on day one',
            body: 'Why now, and who owns it.',
            color: 'mint',
            shape: 'hexagon',
            width: 288,
            height: 204,
          },
          keyResult('o1-kr1', 'Finish setup', '%', 42, 65),
          keyResult('o1-kr2', 'Median setup time', 'min', 11, 5),
          keyResult('o1-kr3', 'Come back in week two', '%', 28, 40),
        ],
      },
      {
        key: 'second',
        title: 'Objective 2',
        label: 'This quarter',
        color: 'lavender',
        cols: 4,
        cards: [
          {
            key: 'o2',
            title: 'The app feels fast everywhere',
            body: 'Why now, and who owns it.',
            color: 'lavender',
            shape: 'hexagon',
            width: 288,
            height: 204,
          },
          keyResult('o2-kr1', 'Pages under one second', '%', 58, 90),
          keyResult('o2-kr2', 'Slow page reports', 'a week', 14, 3),
          { key: 'o2-kr3', title: 'Third key result', body: 'A number you can check on a Friday.' },
        ],
      },
      {
        key: 'work',
        title: 'The work',
        label: 'Bets, not promises',
        description:
          'Each piece of work names the number it should move. If it moves none, question it.',
        color: 'sky',
        cols: 4,
        cards: [
          { key: 'bet-1', title: 'Shorter setup', body: 'Moves: finish setup, setup time.' },
          {
            key: 'bet-2',
            title: 'A first project ready to edit',
            body: 'Moves: come back in week two.',
          },
          {
            key: 'bet-3',
            title: 'Load less on the first page',
            body: 'Moves: pages under one second.',
          },
          {
            key: 'not-now',
            title: 'Not this quarter',
            body: 'What we say no to, so this list stays short.',
            color: 'rose',
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    { from: 'o1-kr1', to: 'o1', relation: 'supports' },
    { from: 'o2-kr1', to: 'o2', relation: 'supports' },
    { from: 'bet-1', to: 'o1-kr1', relation: 'supports', weight: 0.8 },
    { from: 'bet-2', to: 'o1-kr3', relation: 'supports', weight: 0.5 },
    { from: 'bet-3', to: 'o2-kr1', relation: 'supports', weight: 0.7 },
  ],
};

const sprintPlanning: BoardPreset = {
  id: 'sprint-planning',
  title: 'Sprint planning',
  description: 'One goal, honest capacity, what fits, what does not, and what could stop it.',
  category: 'Planning',
  keywords: ['agile', 'scrum', 'iteration', 'capacity', 'backlog', 'stories'],
  ...lanes([
    {
      key: 'goal',
      title: 'Goal and capacity',
      label: '10 min',
      color: 'mint',
      cards: [
        {
          key: 'sprint-goal',
          title: 'Sprint goal',
          body: 'By the end, people can invite a teammate from any page.',
          color: 'mint',
          meta: minutes(5),
        },
        {
          key: 'capacity',
          kind: 'metric',
          title: 'Days we really have',
          meta: { tier: 'input', agg: 'manual', value: 32, unit: 'days' },
        },
        {
          key: 'away',
          title: 'Away or on call',
          body: 'Names and days. Take them off the capacity.',
        },
      ],
    },
    {
      key: 'commit',
      title: 'In this sprint',
      label: '30 min',
      description: 'Pull from the top until the days run out. Then stop.',
      color: 'sky',
      cols: 2,
      cards: [
        {
          key: 'story-1',
          title: 'Invite from the header',
          body: '5 days. Done when an invite email arrives.',
          priority: true,
        },
        {
          key: 'story-2',
          title: 'See who has not accepted',
          body: '3 days. Done when it lists open invites.',
        },
        { key: 'story-3', title: 'Story', body: 'Size. Done when' },
        { key: 'story-4', title: 'Story', body: 'Size. Done when' },
      ],
    },
    {
      key: 'later',
      title: 'Not this time',
      color: 'lavender',
      cards: [
        {
          key: 'cut-1',
          title: 'Resend an invite',
          body: 'First thing back in if we finish early.',
          color: 'lavender',
        },
        {
          key: 'cut-2',
          title: 'Needs more thought',
          body: 'What question has to be answered first?',
          color: 'lavender',
        },
      ],
    },
    {
      key: 'risks',
      title: 'What could stop us',
      label: '10 min',
      color: 'rose',
      cards: [
        {
          key: 'depends',
          title: 'We are waiting on',
          body: 'Who, for what, and by which day.',
          color: 'rose',
        },
        {
          key: 'unknown',
          kind: 'question',
          title: 'Riskiest unknown',
          body: 'What can we check on day one?',
        },
      ],
    },
  ]),
  links: [
    { from: 'story-1', to: 'sprint-goal', relation: 'supports' },
    { from: 'depends', to: 'story-2', relation: 'blocks' },
  ],
};

const projectKickoff: BoardPreset = {
  id: 'project-kickoff',
  title: 'Project kickoff',
  description: 'Why, who, what is in and out, the first milestones and how you will work together.',
  category: 'Planning',
  keywords: ['charter', 'brief', 'scope', 'roles', 'milestones', 'start'],
  ...lanes([
    {
      key: 'why',
      title: 'Why this, why now',
      color: 'mint',
      cards: [
        {
          key: 'problem',
          title: 'The problem',
          body: 'Who has it, and how do they cope today?',
          color: 'mint',
        },
        {
          key: 'success',
          title: 'What success looks like',
          body: 'The number or the story we want to tell in three months.',
          color: 'mint',
        },
      ],
    },
    {
      key: 'scope',
      title: 'Scope',
      color: 'sky',
      cards: [
        {
          key: 'in',
          title: 'In',
          body: 'The smallest version that still solves the problem.',
          color: 'sky',
        },
        { key: 'out', title: 'Out', body: 'Good ideas we are leaving for later.', color: 'rose' },
      ],
    },
    {
      key: 'people',
      title: 'People',
      color: 'lavender',
      cards: [
        { key: 'decides', title: 'Decides', body: 'One name.', color: 'lavender' },
        {
          key: 'does',
          title: 'Does the work',
          body: 'Names and how much of their week.',
          color: 'lavender',
        },
        {
          key: 'informed',
          title: 'Needs to know',
          body: 'Who, and how often they hear from us.',
          color: 'lavender',
        },
      ],
    },
    {
      key: 'dates',
      title: 'Milestones',
      color: 'amber',
      cards: [
        {
          key: 'first',
          title: 'First thing to show',
          body: 'Two weeks from now. What will people be able to try?',
          color: 'amber',
        },
        {
          key: 'middle',
          title: 'Go or stop',
          body: 'The date we decide whether to carry on.',
          color: 'amber',
        },
        {
          key: 'launch',
          title: 'Launch',
          body: 'The date, and what has to be true.',
          color: 'amber',
        },
      ],
    },
    {
      key: 'open',
      title: 'Open questions',
      color: 'rose',
      cards: [
        {
          key: 'question-1',
          kind: 'question',
          title: 'What do we not know yet?',
          body: 'Who can answer it, and by when?',
        },
        {
          key: 'question-2',
          kind: 'question',
          title: 'How will we work together?',
          body: 'Where we talk, when we meet, how we disagree.',
        },
      ],
    },
  ]),
  links: [
    { from: 'problem', to: 'in', relation: 'leads' },
    ...chain('first', 'middle', 'launch'),
    { from: 'question-1', to: 'middle', relation: 'blocks' },
  ],
};

const STAGES = ['Hears about it', 'Tries it', 'Gets it working', 'Uses it every week'] as const;

const userJourney: BoardPreset = (() => {
  const row = (
    key: string,
    title: string,
    color: 'sky' | 'mint' | 'rose' | 'amber',
    description: string,
    cells: readonly string[],
    titles: readonly string[] = STAGES,
  ) => ({
    key,
    title,
    color,
    description,
    cols: 4,
    cards: cells.map((body, index) => ({
      key: `${key}-${index + 1}`,
      title: titles[index]!,
      body,
      color,
    })),
  });
  const steps = ['step-1', 'step-2', 'step-3', 'step-4'] as const;
  return {
    id: 'user-journey',
    title: 'User journey map',
    description: 'Four stages across, and what the person does, feels and needs at each one.',
    category: 'Planning',
    keywords: ['customer journey', 'experience', 'persona', 'ux', 'research', 'service'],
    ...lanes(
      [
        row('step', 'What they do', 'sky', 'One real person and one goal. Name them here.', [
          'A friend sends a link. They skim it on the train.',
          'They sign up at lunch and look for something familiar.',
          'They import one real project to see if it holds up.',
          'They open it on Monday without being reminded.',
        ]),
        row(
          'feel',
          'What they think and feel',
          'amber',
          'Use their words from an interview when you have them.',
          [
            'Is this for people like me?',
            'I have ten minutes. Do not waste them.',
            'Will I lose anything if this goes wrong?',
            'I would be annoyed if this went away.',
          ],
        ),
        row('pain', 'Where it hurts', 'rose', 'The moments they slow down, guess or give up.', [
          'The first page does not say what it does.',
          'An empty screen with no next step.',
          'An error that names a field they cannot see.',
          'Nothing tells them what changed.',
        ]),
        row(
          'fix',
          'What we could do',
          'mint',
          'One idea for each pain. Star the one to try first.',
          [
            'Show the result before the sign-up.',
            'Start with a finished example they can edit.',
            'Check the file first and say what will happen.',
            'A short weekly note with only their own changes.',
          ],
        ),
      ],
      { direction: 'column' },
    ),
    links: [
      ...chain(...steps),
      ...[1, 2, 3, 4].map((n) => ({
        from: `pain-${n}`,
        to: `fix-${n}`,
        relation: 'answers' as const,
      })),
    ],
  };
})();

export const PLANNING_PRESETS: readonly BoardPreset[] = [
  okrs,
  sprintPlanning,
  projectKickoff,
  userJourney,
];
