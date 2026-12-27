import { lanes, type BoardPreset } from './ideaBoardPresetTypes';

/** The same formats the Retro Board tool offers, laid out as cards on the canvas. */

const wentWell: BoardPreset = {
  id: 'went-well',
  title: 'Went well, improve, ideas',
  description: 'Celebrate first, then fix, then try something new. A vote picks the experiment.',
  category: 'Team',
  keywords: ['retrospective', 'retro', 'sprint', 'agile', 'wins', 'experiment'],
  ...lanes([
    {
      key: 'well',
      title: 'What went well',
      label: '10 min',
      description: 'Wins and good surprises. Name the person who made it happen.',
      color: 'mint',
      cards: [
        { key: 'well-1', title: 'A win to repeat', body: 'What made it work this time?' },
        { key: 'well-2', title: 'Thanks to', body: 'Who helped, and with what?' },
      ].map((card) => ({ ...card, color: 'mint' as const })),
    },
    {
      key: 'improve',
      title: 'What to improve',
      label: '10 min',
      description: 'Friction and misses. Describe the event, not the person.',
      color: 'amber',
      cards: [
        {
          key: 'improve-1',
          title: 'What slowed us down',
          body: 'How often, and what did it cost?',
        },
        {
          key: 'improve-2',
          title: 'What surprised us',
          body: 'What would have warned us earlier?',
        },
      ].map((card) => ({ ...card, color: 'amber' as const })),
    },
    {
      key: 'ideas',
      title: 'Ideas',
      label: '10 min',
      description: 'Experiments small enough to finish before the next retro.',
      color: 'lavender',
      cards: [
        {
          key: 'idea-1',
          title: 'We could try',
          body: 'For two weeks, then we check whether it helped.',
          color: 'lavender',
        },
        {
          key: 'pick',
          kind: 'decision',
          title: 'One experiment to run',
          body: 'Owner, first step and the day we look at the result.',
          meta: { options: 'Try it\nAdjust it first\nNot now' },
        },
      ],
    },
  ]),
  links: [
    { from: 'improve-1', to: 'idea-1', relation: 'answers' },
    { from: 'idea-1', to: 'pick', relation: 'leads' },
  ],
};

const gladSadMad: BoardPreset = {
  id: 'glad-sad-mad',
  title: 'Glad, sad, mad',
  description: 'Lead with how the team felt, then find the one change that would help most.',
  category: 'Team',
  keywords: ['retrospective', 'retro', 'feelings', 'morale', 'team health'],
  ...lanes([
    {
      key: 'glad',
      title: 'Glad',
      description: 'What made you happy at work?',
      color: 'mint',
      cards: [
        {
          key: 'glad-1',
          title: 'I was glad when',
          body: 'We shipped the search fix in a day.',
          color: 'mint',
        },
        { key: 'glad-2', title: 'I was glad that', color: 'mint' },
      ],
    },
    {
      key: 'sad',
      title: 'Sad',
      description: 'What let you down?',
      color: 'sky',
      cards: [
        {
          key: 'sad-1',
          title: 'I was sad when',
          body: 'The launch slipped and nobody said why.',
          color: 'sky',
        },
        { key: 'sad-2', title: 'I was sad that', color: 'sky' },
      ],
    },
    {
      key: 'mad',
      title: 'Mad',
      description: 'What got in your way?',
      color: 'rose',
      cards: [
        {
          key: 'mad-1',
          title: 'I was mad when',
          body: 'The same alert woke us three nights in a row.',
          color: 'rose',
        },
        { key: 'mad-2', title: 'I was mad that', color: 'rose' },
      ],
    },
    {
      key: 'change',
      title: 'One change',
      label: 'Owned',
      description: 'The smallest change that would move a card out of Mad.',
      color: 'amber',
      cards: [
        {
          key: 'change-1',
          title: 'We will',
          body: 'Owner:\nDone by:\nWe will know it worked when:',
          color: 'amber',
          tags: ['action'],
        },
      ],
    },
  ]),
  links: [{ from: 'mad-1', to: 'change-1', relation: 'leads' }],
};

const startStopContinue: BoardPreset = {
  id: 'start-stop-continue',
  title: 'Start, stop, continue',
  description: 'What to begin, what to drop and what to keep, with an owner for each change.',
  category: 'Team',
  keywords: ['retrospective', 'retro', 'habits', 'feedback', 'agile'],
  ...lanes([
    {
      key: 'start',
      title: 'Start',
      description: 'Things we should begin doing.',
      color: 'mint',
      cards: [
        {
          key: 'start-1',
          title: 'Write the test first for bugs',
          body: 'Because the same two came back.',
          color: 'mint',
        },
        { key: 'start-2', title: 'Start doing', body: 'Because', color: 'mint' },
      ],
    },
    {
      key: 'stop',
      title: 'Stop',
      description: 'Things that are not working.',
      color: 'rose',
      cards: [
        {
          key: 'stop-1',
          title: 'Status meetings with no agenda',
          body: 'Because the notes already say it.',
          color: 'rose',
        },
        { key: 'stop-2', title: 'Stop doing', body: 'Because', color: 'rose' },
      ],
    },
    {
      key: 'continue',
      title: 'Continue',
      description: 'Things worth keeping, even when we are busy.',
      color: 'sky',
      cards: [
        {
          key: 'continue-1',
          title: 'Friday demos',
          body: 'Because feedback arrives a week earlier.',
          color: 'sky',
        },
        { key: 'continue-2', title: 'Keep doing', body: 'Because', color: 'sky' },
      ],
    },
    {
      key: 'owners',
      title: 'Who does what',
      label: 'By next retro',
      color: 'amber',
      cards: [
        {
          key: 'owner-1',
          title: 'First change',
          body: 'Owner and due date.',
          color: 'amber',
          tags: ['action'],
        },
        {
          key: 'owner-2',
          title: 'Second change',
          body: 'Owner and due date.',
          color: 'amber',
          tags: ['action'],
        },
      ],
    },
  ]),
  links: [
    { from: 'start-1', to: 'owner-1', relation: 'leads' },
    { from: 'stop-1', to: 'owner-2', relation: 'leads' },
  ],
};

const fourLs: BoardPreset = (() => {
  const top = lanes([
    {
      key: 'liked',
      title: 'Liked',
      description: 'What you enjoyed and want more of.',
      color: 'mint',
      cols: 2,
      cards: [
        {
          key: 'liked-1',
          title: 'I liked',
          body: 'Working in pairs on the hard part.',
          color: 'mint',
        },
        { key: 'liked-2', title: 'I liked', color: 'mint' },
      ],
    },
    {
      key: 'learned',
      title: 'Learned',
      description: 'New knowledge, a skill or a fact about our users.',
      color: 'lavender',
      cols: 2,
      cards: [
        {
          key: 'learned-1',
          title: 'I learned',
          body: 'Most people never open the settings page.',
          color: 'lavender',
        },
        { key: 'learned-2', title: 'I learned', color: 'lavender' },
      ],
    },
  ]);
  const below = Math.max(...top.sections.map((section) => section.height)) + 40;
  const bottom = lanes(
    [
      {
        key: 'lacked',
        title: 'Lacked',
        description: 'What was missing: time, access, a decision, a tool.',
        color: 'amber',
        cols: 2,
        cards: [
          {
            key: 'lacked-1',
            title: 'We lacked',
            body: 'A test account with real-looking data.',
            color: 'amber',
          },
          { key: 'lacked-2', title: 'We lacked', color: 'amber' },
        ],
      },
      {
        key: 'longed',
        title: 'Longed for',
        description: 'What you wished for. Big wishes are welcome.',
        color: 'rose',
        cols: 2,
        cards: [
          {
            key: 'longed-1',
            title: 'I longed for',
            body: 'One quiet day a week with no meetings.',
            color: 'rose',
          },
          { key: 'longed-2', title: 'I longed for', color: 'rose' },
        ],
      },
    ],
    { y: below },
  );
  return {
    id: '4ls',
    title: 'Four Ls',
    description: 'Liked, learned, lacked, longed for, in a two by two grid.',
    category: 'Team',
    keywords: ['retrospective', 'retro', '4 Ls', 'reflection', 'project end'],
    sections: [...top.sections, ...bottom.sections],
    notes: [...top.notes, ...bottom.notes],
    links: [{ from: 'lacked-1', to: 'longed-1', relation: 'leads' }],
  };
})();

const sailboat: BoardPreset = (() => {
  const goal = lanes([
    {
      key: 'island',
      title: 'Island',
      label: 'Where we are going',
      description: 'The goal in one sentence, and how we will know we have landed.',
      color: 'mint',
      cols: 3,
      cards: [
        {
          key: 'goal',
          title: 'Our goal',
          body: 'New users finish setup in under five minutes.',
          color: 'mint',
        },
        {
          key: 'proof',
          title: 'We have landed when',
          body: 'Name the number and the date.',
          color: 'mint',
        },
        { key: 'why', title: 'It matters because', color: 'mint' },
      ],
    },
  ]);
  const forces = lanes(
    [
      {
        key: 'wind',
        title: 'Wind',
        description: 'What pushes us forward?',
        color: 'sky',
        cards: [
          {
            key: 'wind-1',
            title: 'A tailwind',
            body: 'Something already helping. How do we get more of it?',
            color: 'sky',
          },
        ],
      },
      {
        key: 'anchors',
        title: 'Anchors',
        description: 'What slows us down?',
        color: 'lavender',
        cards: [
          {
            key: 'anchor-1',
            title: 'An anchor',
            body: 'Can we cut it, or only make it lighter?',
            color: 'lavender',
          },
        ],
      },
      {
        key: 'rocks',
        title: 'Rocks',
        description: 'What could sink us?',
        color: 'rose',
        cards: [
          {
            key: 'rock-1',
            title: 'A rock ahead',
            body: 'How likely is it, and who is watching for it?',
            color: 'rose',
          },
        ],
      },
    ],
    { y: goal.sections[0]!.height + 40 },
  );
  return {
    id: 'sailboat',
    title: 'Sailboat',
    description: 'Wind, anchors and rocks on the way to one goal. Good at the middle of a project.',
    category: 'Team',
    keywords: ['retrospective', 'retro', 'speedboat', 'risks', 'goal'],
    sections: [...goal.sections, ...forces.sections],
    notes: [...goal.notes, ...forces.notes],
    links: [
      { from: 'wind-1', to: 'goal', relation: 'supports', weight: 0.8 },
      { from: 'anchor-1', to: 'goal', relation: 'supports', weight: -0.5 },
      { from: 'rock-1', to: 'goal', relation: 'blocks' },
    ],
  };
})();

export const RETRO_PRESETS: readonly BoardPreset[] = [
  wentWell,
  gladSadMad,
  startStopContinue,
  fourLs,
  sailboat,
];
