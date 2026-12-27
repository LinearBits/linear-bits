import { chain, lanes, type BoardPreset } from './ideaBoardPresetTypes';

const incidentTimeline: BoardPreset = {
  id: 'incident-timeline',
  title: 'Incident timeline',
  description: 'What happened, minute by minute, then the causes and the fixes. No blame.',
  category: 'Team',
  keywords: ['postmortem', 'post-mortem', 'outage', 'on call', 'review', 'root cause'],
  ...lanes(
    [
      {
        key: 'timeline',
        title: 'Timeline',
        label: 'Times in one time zone',
        description: 'Facts only: what people saw and did. Leave opinions for the next row.',
        color: 'sky',
        cols: 5,
        cards: [
          {
            key: 't-start',
            title: '14:02 It started',
            body: 'The change or event that set it off.',
            color: 'rose',
          },
          {
            key: 't-found',
            title: '14:11 We noticed',
            body: 'The alert, or the person who told us.',
            color: 'amber',
          },
          {
            key: 't-guess',
            title: '14:20 First theory',
            body: 'What we checked and what it ruled out.',
          },
          {
            key: 't-fix',
            title: '14:47 Service is back',
            body: 'What we did to stop the harm.',
            color: 'mint',
          },
          {
            key: 't-close',
            title: '15:30 All clear',
            body: 'How we made sure it was over.',
            color: 'mint',
          },
        ],
      },
      {
        key: 'impact',
        title: 'Impact',
        color: 'rose',
        cols: 4,
        cards: [
          {
            key: 'm-minutes',
            kind: 'metric',
            title: 'Minutes affected',
            meta: { tier: 'input', agg: 'manual', value: 45, unit: 'min', invert: true },
          },
          {
            key: 'm-detect',
            kind: 'metric',
            title: 'Minutes to notice',
            meta: { tier: 'input', agg: 'manual', value: 9, unit: 'min', invert: true },
          },
          {
            key: 'who',
            kind: 'question',
            title: 'Who was affected?',
            body: 'How many people, and what could they not do?',
          },
          {
            key: 'told',
            kind: 'question',
            title: 'What did we tell them?',
            body: 'When, where, and was it clear?',
          },
        ],
      },
      {
        key: 'learn',
        title: 'Causes and fixes',
        label: 'Owned',
        description: 'Every fix has an owner and a date, or it is only a wish.',
        color: 'amber',
        cols: 5,
        cards: [
          {
            key: 'cause',
            title: 'What made it possible',
            body: 'Usually more than one thing.',
            color: 'rose',
          },
          { key: 'luck', title: 'Where we got lucky', body: 'What could have made it worse?' },
          {
            key: 'fix-prevent',
            title: 'Stop it happening',
            body: 'Owner and date.',
            color: 'mint',
            tags: ['action'],
          },
          {
            key: 'fix-detect',
            title: 'Notice it sooner',
            body: 'Owner and date.',
            color: 'mint',
            tags: ['action'],
          },
          {
            key: 'fix-recover',
            title: 'Recover faster',
            body: 'Owner and date.',
            color: 'mint',
            tags: ['action'],
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    ...chain('t-start', 't-found', 't-guess', 't-fix', 't-close'),
    { from: 'cause', to: 'fix-prevent', relation: 'answers' },
    { from: 'm-detect', to: 'fix-detect', relation: 'leads' },
  ],
};

const rootCause: BoardPreset = {
  id: 'five-whys',
  title: 'Five whys',
  description: 'Ask why until you reach something you can change, then test that it is true.',
  category: 'Thinking',
  keywords: ['root cause', 'analysis', 'problem', 'cause and effect', 'postmortem'],
  ...lanes(
    [
      {
        key: 'problem',
        title: 'The problem',
        description: 'One sentence with a number in it. No cause yet.',
        color: 'rose',
        cards: [
          {
            key: 'symptom',
            title: 'What we see',
            body: 'One in ten sign-ups never finishes.',
            color: 'rose',
          },
        ],
      },
      {
        key: 'whys',
        title: 'Why?',
        label: 'Stop when you can act',
        color: 'sky',
        cols: 5,
        cards: [
          {
            key: 'why-1',
            kind: 'question',
            title: 'Why does that happen?',
            body: 'They wait for an email.',
          },
          {
            key: 'why-2',
            kind: 'question',
            title: 'And why is that?',
            body: 'It lands in spam for some of them.',
          },
          { key: 'why-3', kind: 'question', title: 'And why is that?' },
          { key: 'why-4', kind: 'question', title: 'And why is that?' },
          { key: 'why-5', kind: 'question', title: 'And why is that?' },
        ],
      },
      {
        key: 'act',
        title: 'Check and act',
        color: 'mint',
        cols: 3,
        cards: [
          {
            key: 'evidence',
            title: 'How we know it is true',
            body: 'If we fixed only this, would the problem stop?',
          },
          {
            key: 'fix',
            title: 'The change',
            body: 'Owner, date and the number we expect to move.',
            color: 'mint',
            tags: ['action'],
          },
          {
            key: 'also',
            title: 'Other causes we saw',
            body: 'Keep them. One chain is rarely the whole story.',
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    ...chain('symptom', 'why-1', 'why-2', 'why-3', 'why-4', 'why-5'),
    { from: 'why-5', to: 'evidence', relation: 'supports' },
    { from: 'evidence', to: 'fix', relation: 'leads' },
  ],
};

const preMortem: BoardPreset = {
  id: 'pre-mortem',
  title: 'Pre-mortem',
  description: 'Imagine it failed. Write down why, then stop the likely ones before you start.',
  category: 'Planning',
  keywords: ['risk', 'risks', 'premortem', 'launch', 'what could go wrong'],
  ...lanes([
    {
      key: 'story',
      title: 'It is six months later',
      label: '5 min',
      color: 'rose',
      cards: [
        {
          key: 'failed',
          title: 'It failed',
          body: 'Write the headline. What did people say?',
          color: 'rose',
        },
      ],
    },
    {
      key: 'reasons',
      title: 'Why it failed',
      label: '10 min, in silence',
      description: 'One reason on each card. Do not judge them yet.',
      color: 'amber',
      cols: 2,
      cards: [
        { key: 'reason-1', title: 'Nobody knew it was there', color: 'amber' },
        { key: 'reason-2', title: 'It was slower than the old way', color: 'amber' },
        { key: 'reason-3', title: 'Reason', color: 'amber' },
        { key: 'reason-4', title: 'Reason', color: 'amber' },
      ],
    },
    {
      key: 'rank',
      title: 'Likely and painful',
      label: '10 min',
      description: 'Vote, then move the top three here.',
      color: 'lavender',
      cards: [
        {
          key: 'top-1',
          kind: 'question',
          title: 'How would we notice?',
          body: 'The first sign, and who would see it.',
        },
        {
          key: 'top-2',
          kind: 'question',
          title: 'Can we test it now?',
          body: 'The cheapest way to find out this week.',
        },
      ],
    },
    {
      key: 'plan',
      title: 'What we do now',
      label: 'Owned',
      color: 'mint',
      cards: [
        {
          key: 'prevent',
          title: 'Prevent it',
          body: 'Owner and date.',
          color: 'mint',
          tags: ['action'],
        },
        {
          key: 'fallback',
          title: 'If it happens anyway',
          body: 'The plan, and who starts it.',
          color: 'mint',
          tags: ['action'],
        },
      ],
    },
  ]),
  links: [
    { from: 'reason-1', to: 'top-1', relation: 'leads' },
    { from: 'top-2', to: 'prevent', relation: 'leads' },
  ],
};

/** Two rows of two frames: the four corners of a two by two. */
function quadrants(
  specs: readonly Parameters<typeof lanes>[0][number][],
): ReturnType<typeof lanes> {
  const top = lanes(specs.slice(0, 2));
  const bottom = lanes(specs.slice(2, 4), {
    y: Math.max(...top.sections.map((section) => section.height)) + 40,
  });
  return {
    sections: [...top.sections, ...bottom.sections],
    notes: [...top.notes, ...bottom.notes],
  };
}

const impactEffort: BoardPreset = {
  id: 'impact-effort',
  title: 'Impact and effort',
  description: 'Sort ideas into four boxes: do now, plan, fill in, and drop.',
  category: 'Planning',
  keywords: ['prioritize', 'priority', '2x2', 'quadrant', 'backlog', 'roadmap'],
  ...quadrants([
    {
      key: 'now',
      title: 'Do now',
      label: 'High impact, low effort',
      color: 'mint',
      cols: 2,
      cards: [
        {
          key: 'now-1',
          title: 'Fix the broken search filter',
          body: 'One day. Half of support mail is about it.',
          color: 'mint',
        },
        { key: 'now-2', title: 'Idea', body: 'Who gains, and how much?', color: 'mint' },
      ],
    },
    {
      key: 'plan',
      title: 'Plan it',
      label: 'High impact, high effort',
      color: 'sky',
      cols: 2,
      cards: [
        {
          key: 'plan-1',
          title: 'Work without a connection',
          body: 'What is the first slice we could ship alone?',
          color: 'sky',
        },
        { key: 'plan-2', title: 'Idea', body: 'What would make this smaller?', color: 'sky' },
      ],
    },
    {
      key: 'fill',
      title: 'When there is time',
      label: 'Low impact, low effort',
      color: 'amber',
      cols: 2,
      cards: [
        { key: 'fill-1', title: 'Tidy the empty states', color: 'amber' },
        { key: 'fill-2', title: 'Idea', color: 'amber' },
      ],
    },
    {
      key: 'drop',
      title: 'Drop it',
      label: 'Low impact, high effort',
      color: 'rose',
      cols: 2,
      cards: [
        {
          key: 'drop-1',
          title: 'A second theme editor',
          body: 'Say no out loud, so nobody keeps waiting.',
          color: 'rose',
        },
        { key: 'drop-2', title: 'Idea', color: 'rose' },
      ],
    },
  ]),
  links: [],
};

const swot: BoardPreset = {
  id: 'swot',
  title: 'SWOT analysis',
  description: 'Strengths, weaknesses, opportunities and threats, then the moves they point to.',
  category: 'Thinking',
  keywords: ['strategy', 'position', 'career', 'plan'],
  ...(() => {
    const grid = quadrants([
      {
        key: 'strengths',
        title: 'Strengths',
        label: 'Inside, helps',
        color: 'mint',
        cols: 2,
        cards: [
          {
            key: 'strength-1',
            title: 'We are good at',
            body: 'What do people already come to us for?',
            color: 'mint',
          },
          {
            key: 'strength-2',
            title: 'We have',
            body: 'A skill, a dataset, a name, a head start.',
            color: 'mint',
          },
        ],
      },
      {
        key: 'weaknesses',
        title: 'Weaknesses',
        label: 'Inside, hurts',
        color: 'rose',
        cols: 2,
        cards: [
          {
            key: 'weakness-1',
            title: 'We struggle with',
            body: 'What do we keep putting off?',
            color: 'rose',
          },
          {
            key: 'weakness-2',
            title: 'We depend on',
            body: 'One person, one supplier, one customer.',
            color: 'rose',
          },
        ],
      },
      {
        key: 'opportunities',
        title: 'Opportunities',
        label: 'Outside, helps',
        color: 'sky',
        cols: 2,
        cards: [
          {
            key: 'opportunity-1',
            title: 'A change we could use',
            body: 'New rules, a new habit, a gap nobody fills.',
            color: 'sky',
          },
          { key: 'opportunity-2', title: 'People asking for', color: 'sky' },
        ],
      },
      {
        key: 'threats',
        title: 'Threats',
        label: 'Outside, hurts',
        color: 'amber',
        cols: 2,
        cards: [
          {
            key: 'threat-1',
            title: 'What could take this away',
            body: 'How soon would we notice?',
            color: 'amber',
          },
          { key: 'threat-2', title: 'A cost that is rising', color: 'amber' },
        ],
      },
    ]);
    const right = Math.max(...grid.sections.map((section) => section.x + section.width));
    const moves = lanes(
      [
        {
          key: 'moves',
          title: 'So we will',
          color: 'lavender',
          cards: [
            {
              key: 'move-use',
              title: 'Use a strength',
              body: 'Which strength fits which opportunity?',
              color: 'lavender',
            },
            {
              key: 'move-cover',
              title: 'Cover a weakness',
              body: 'Which one would a threat hit first?',
              color: 'lavender',
            },
          ],
        },
      ],
      { x: right + 40 },
    );
    return {
      sections: [...grid.sections, ...moves.sections],
      notes: [...grid.notes, ...moves.notes],
    };
  })(),
  links: [
    { from: 'strength-1', to: 'move-use', relation: 'supports' },
    { from: 'weakness-2', to: 'move-cover', relation: 'leads' },
  ],
};

export const REVIEW_PRESETS: readonly BoardPreset[] = [
  incidentTimeline,
  rootCause,
  preMortem,
  impactEffort,
  swot,
];
