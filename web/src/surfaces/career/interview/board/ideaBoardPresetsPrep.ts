import { chain, lanes, minutes, type BoardPreset, type CardSpec } from './ideaBoardPresetTypes';

const story = (key: string, title: string, situation: string, result: string): CardSpec[] => [
  { key: `${key}-situation`, title, body: situation, meta: minutes(1) },
  {
    key: `${key}-action`,
    title: 'What I did',
    body: 'Three steps, each starting with “I”.',
    color: 'lavender',
    meta: minutes(2),
  },
  { key: `${key}-result`, title: 'How it ended', body: result, color: 'mint', meta: minutes(1) },
];

const starStoryBank: BoardPreset = {
  id: 'star-story-bank',
  title: 'STAR story bank',
  description: 'Six true stories you can retell, and the questions each one answers.',
  category: 'Interview',
  keywords: ['behavioral', 'stories', 'situation task action result', 'leadership', 'prepare'],
  ...(() => {
    const stories = lanes(
      [
        {
          key: 'lead',
          title: 'I led something',
          color: 'sky',
          cols: 3,
          cards: story(
            'lead',
            'Moved the team to one release a week',
            'Releases were monthly and stressful. I was asked to fix that.',
            'Give a number: from 4 weeks to 1, half the rollbacks.',
          ),
        },
        {
          key: 'conflict',
          title: 'We disagreed',
          color: 'rose',
          cols: 3,
          cards: story(
            'conflict',
            'A disagreement about the plan',
            'Who wanted what, and why both sides made sense.',
            'What we decided, and how you get along now.',
          ),
        },
        {
          key: 'failure',
          title: 'I got it wrong',
          color: 'amber',
          cols: 3,
          cards: story(
            'failure',
            'A mistake I own',
            'Pick a real one that mattered. No hidden boast.',
            'What it cost, what you changed, proof it stuck.',
          ),
        },
      ],
      { direction: 'column' },
    );
    const right = Math.max(...stories.sections.map((section) => section.x + section.width)) + 40;
    const more = lanes(
      [
        {
          key: 'hard',
          title: 'A hard problem',
          color: 'lavender',
          cols: 3,
          cards: story(
            'hard',
            'The bug nobody could find',
            'What made it hard. Skip the names of tools they may not know.',
            'The fix, and how you made sure it stays fixed.',
          ),
        },
        {
          key: 'unclear',
          title: 'Nobody told me what to do',
          color: 'mint',
          cols: 3,
          cards: story(
            'unclear',
            'A goal with no plan',
            'What was unclear, and what would happen if you waited.',
            'What you shipped, and what you would do sooner.',
          ),
        },
        {
          key: 'match',
          title: 'Which story for which question?',
          label: 'Practice out loud',
          color: 'sky',
          cols: 3,
          cards: [
            {
              key: 'ask-1',
              kind: 'question',
              title: 'Tell me about a time you led',
              body: 'I led something. Backup: a hard problem.',
            },
            {
              key: 'ask-2',
              kind: 'question',
              title: 'When did you change your mind?',
              body: 'We disagreed. Backup: I got it wrong.',
            },
            {
              key: 'ask-3',
              kind: 'question',
              title: 'What are you proud of?',
              body: 'Pick the story closest to this job.',
            },
          ],
        },
      ],
      { x: right, direction: 'column' },
    );
    return {
      sections: [...stories.sections, ...more.sections],
      notes: [...stories.notes, ...more.notes],
    };
  })(),
  links: [
    ...['lead', 'conflict', 'failure', 'hard', 'unclear'].flatMap((key) =>
      chain(`${key}-situation`, `${key}-action`, `${key}-result`),
    ),
  ],
};

const patternNotebook: BoardPreset = {
  id: 'pattern-notebook',
  title: 'Pattern notebook',
  description:
    'One coding pattern on one page: when to use it, the code shape, traps and practice.',
  category: 'Interview',
  keywords: ['study', 'algorithm', 'notes', 'sliding window', 'recall', 'cheat sheet'],
  ...lanes([
    {
      key: 'spot',
      title: 'How to spot it',
      color: 'sky',
      cards: [
        {
          key: 'signals',
          title: 'Signals in the question',
          body: '“Longest”, “shortest” or “at most k” over a run of neighbors.',
          color: 'sky',
        },
        {
          key: 'not',
          title: 'It looks right but is not',
          body: 'When the numbers can be negative and you need an exact sum.',
          color: 'rose',
        },
      ],
    },
    {
      key: 'shape',
      title: 'The code shape',
      description: 'Type it from memory before you look.',
      color: 'mint',
      cards: [
        {
          key: 'code',
          kind: 'code',
          title: 'Sliding window',
          language: 'python',
          body: 'def longest(items, fits):\n    left = best = 0\n    for right, item in enumerate(items):\n        # add item to the window\n        while not fits():\n            # remove items[left]\n            left += 1\n        best = max(best, right - left + 1)\n    return best\n',
          height: 300,
        },
      ],
    },
    {
      key: 'why',
      title: 'Why it works',
      color: 'lavender',
      cards: [
        {
          key: 'invariant',
          title: 'Always true',
          body: 'The window between left and right is valid after the inner loop.',
          color: 'lavender',
        },
        {
          key: 'cost',
          title: 'Cost',
          body: 'Each item enters once and leaves once.\nTime O(n), space O(k).',
          color: 'lavender',
        },
      ],
    },
    {
      key: 'traps',
      title: 'Traps',
      color: 'rose',
      cards: [
        {
          key: 'trap-1',
          kind: 'question',
          title: 'Window size off by one?',
          body: 'right - left + 1',
        },
        { key: 'trap-2', title: 'What I got wrong last time', color: 'rose' },
      ],
    },
    {
      key: 'practice',
      title: 'Practice',
      label: 'Easy to hard',
      color: 'amber',
      cards: [
        {
          key: 'do-1',
          title: 'First problem',
          body: 'Solve it with the code shape in view.',
          color: 'amber',
        },
        {
          key: 'do-2',
          title: 'Next problem',
          body: 'Solve it with this board closed.',
          color: 'amber',
        },
        {
          key: 'do-3',
          title: 'In three days',
          body: 'Solve the first one again, timed.',
          color: 'amber',
        },
      ],
    },
  ]),
  links: [
    { from: 'signals', to: 'code', relation: 'leads' },
    { from: 'invariant', to: 'code', relation: 'supports' },
    ...chain('do-1', 'do-2', 'do-3'),
  ],
};

export const PREP_PRESETS: readonly BoardPreset[] = [starStoryBank, patternNotebook];
