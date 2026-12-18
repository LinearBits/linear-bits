import {
  type BoardPreset,
  type BlueprintNote,
  type BlueprintLink,
  lanes,
  chain,
  minutes,
} from './ideaBoardPresetTypes';
export const retro: BoardPreset = {
  id: 'retro',
  title: 'Retro',
  description: 'What went well, what to improve, ideas, and owned action items.',
  category: 'Team',
  keywords: ['retrospective', 'sprint', 'agile', 'lessons learned'],
  ...lanes([
    {
      key: 'well',
      title: 'Went well',
      color: 'mint',
      cards: [
        { key: 'well-1', title: 'Shipped on time', color: 'mint' },
        { key: 'well-2', title: 'Pairing helped', color: 'mint' },
      ],
    },
    {
      key: 'improve',
      title: 'To improve',
      color: 'rose',
      cards: [
        { key: 'improve-1', title: 'Late reviews', color: 'rose' },
        { key: 'improve-2', title: 'Flaky tests', color: 'rose' },
      ],
    },
    {
      key: 'ideas',
      title: 'Ideas',
      color: 'sky',
      cards: [{ key: 'idea-1', title: 'Review rotation', color: 'sky' }],
    },
    {
      key: 'actions',
      title: 'Action items',
      label: 'Owned',
      color: 'amber',
      cards: [
        {
          key: 'action-1',
          title: 'Set up a review rotation',
          body: 'Owner and due date.',
          color: 'amber',
          tags: ['action'],
        },
      ],
    },
  ]),
  links: [
    { from: 'improve-1', to: 'idea-1', relation: 'answers' },
    { from: 'idea-1', to: 'action-1', relation: 'leads' },
  ],
};

export const brainstorm: BoardPreset = (() => {
  const layout = lanes(
    [
      {
        key: 'diverge',
        title: 'Diverge',
        label: 'Quantity first',
        color: 'sun',
        cols: 3,
        cards: (['sun', 'sky', 'mint', 'rose', 'lavender', 'amber'] as const).map(
          (color, index) => ({ key: `idea-${index + 1}`, title: `Idea ${index + 1}`, color }),
        ),
      },
      {
        key: 'converge',
        title: 'Converge',
        label: 'Vote and pick',
        color: 'mint',
        cards: [
          {
            key: 'pick',
            kind: 'decision',
            title: 'Top picks',
            body: 'Vote, then record the two strongest ideas.',
          },
          { key: 'experiment', title: 'Next experiment', body: 'Smallest test of the top pick.' },
        ],
      },
    ],
    { x: 320 },
  );
  return {
    id: 'brainstorm',
    title: 'Brainstorm',
    description: 'One prompt, a wall of ideas, then vote and pick an experiment.',
    category: 'Thinking',
    keywords: ['ideation', 'how might we', 'workshop', 'ideas'],
    sections: layout.sections,
    notes: [
      {
        key: 'prompt',
        kind: 'question',
        title: 'How might we …?',
        body: 'Write the prompt everyone answers.',
        shape: 'pill',
        x: 0,
        y: 200,
      },
      ...layout.notes,
    ],
    links: [
      { from: 'prompt', to: 'idea-1', relation: 'leads' },
      { from: 'pick', to: 'experiment', relation: 'leads' },
    ],
  };
})();

export const mindMap: BoardPreset = (() => {
  const branches = [
    { key: 'branch-1', title: 'Branch one', color: 'sky', x: -400, y: -230 },
    { key: 'branch-2', title: 'Branch two', color: 'mint', x: 400, y: -230 },
    { key: 'branch-3', title: 'Branch three', color: 'rose', x: -400, y: 230 },
    { key: 'branch-4', title: 'Branch four', color: 'lavender', x: 400, y: 230 },
  ] as const;
  const notes: BlueprintNote[] = [
    {
      key: 'center',
      kind: 'idea',
      title: 'Central topic',
      body: 'The one idea everything grows from.',
      color: 'sun',
      shape: 'pill',
      x: 0,
      y: 0,
    },
  ];
  const links: BlueprintLink[] = [];
  for (const branch of branches) {
    notes.push({
      key: branch.key,
      kind: 'idea',
      title: branch.title,
      color: branch.color,
      x: branch.x,
      y: branch.y,
    });
    links.push({ from: 'center', to: branch.key });
    const leafX = branch.x < 0 ? branch.x - 340 : branch.x + 340;
    [-104, 104].forEach((offset, index) => {
      const key = `${branch.key}-leaf-${index + 1}`;
      notes.push({
        key,
        kind: 'idea',
        title: `Detail ${index + 1}`,
        color: branch.color,
        x: leafX,
        y: branch.y + offset,
      });
      links.push({ from: branch.key, to: key, dash: 'dashed' });
    });
  }
  return {
    id: 'mind-map',
    title: 'Mind map',
    description: 'A central topic with four branches and their details.',
    category: 'Thinking',
    keywords: ['radial', 'concept map', 'topics', 'notes'],
    sections: [],
    notes,
    links,
  };
})();

export const decisionMatrix: BoardPreset = {
  id: 'decision-matrix',
  title: 'Decision matrix',
  description: 'Weighted criteria, scored options and one recorded decision.',
  category: 'Thinking',
  keywords: ['trade-off', 'weighted', 'scoring', 'options', 'compare'],
  ...lanes([
    {
      key: 'criteria',
      title: 'Criteria',
      label: 'Weights',
      color: 'lavender',
      description: 'Weights add up to 100%.',
      cards: [
        {
          key: 'impact',
          kind: 'metric',
          title: 'Impact',
          meta: { tier: 'input', agg: 'manual', value: 50, unit: '%' },
        },
        {
          key: 'effort',
          kind: 'metric',
          title: 'Effort',
          meta: { tier: 'input', agg: 'manual', value: 30, unit: '%' },
        },
        {
          key: 'risk',
          kind: 'metric',
          title: 'Risk',
          meta: { tier: 'input', agg: 'manual', value: 20, unit: '%' },
        },
      ],
    },
    {
      key: 'options',
      title: 'Options',
      label: 'Score 1–5',
      color: 'sky',
      cards: [
        { key: 'option-a', title: 'Option A', body: 'Impact 4 · Effort 2 · Risk 3' },
        { key: 'option-b', title: 'Option B', body: 'Impact 3 · Effort 4 · Risk 4' },
        { key: 'option-c', title: 'Option C', body: 'Impact 5 · Effort 1 · Risk 2' },
      ],
    },
    {
      key: 'choose',
      title: 'Decision',
      color: 'mint',
      cards: [
        {
          key: 'decision',
          kind: 'decision',
          title: 'Chosen option',
          body: 'Why it wins and what we accept by choosing it.',
          meta: { options: 'Option A\nOption B\nOption C' },
        },
      ],
    },
  ]),
  links: [
    { from: 'option-a', to: 'decision', relation: 'supports', weight: 0.6 },
    { from: 'option-b', to: 'decision', relation: 'supports', weight: 0.3 },
    { from: 'option-c', to: 'decision', relation: 'supports', weight: 0.8 },
  ],
};

export const problemSolving: BoardPreset = {
  id: 'problem-solving',
  title: 'Problem solving',
  description: 'Understand → plan → code → test, for practice on any problem.',
  category: 'Interview',
  keywords: ['practice', 'polya', 'algorithm', 'steps', 'study'],
  ...lanes([
    {
      key: 'understand',
      title: 'Understand',
      color: 'sky',
      cards: [
        {
          key: 'asked',
          kind: 'question',
          title: 'What is asked?',
          body: 'Restate it in one line.',
        },
        { key: 'io', title: 'Inputs and outputs', body: 'Types, ranges, constraints.' },
      ],
    },
    {
      key: 'plan',
      title: 'Plan',
      color: 'lavender',
      cards: [
        { key: 'pattern', title: 'Pattern', body: 'Which known pattern fits? Why?' },
        { key: 'pseudo', title: 'Pseudocode', body: 'Steps before syntax.' },
      ],
    },
    {
      key: 'code',
      title: 'Code',
      color: 'mint',
      cards: [{ key: 'impl', kind: 'code', title: 'Implementation', language: 'python' }],
    },
    {
      key: 'test',
      title: 'Test',
      color: 'amber',
      cards: [
        { key: 'edges', kind: 'question', title: 'Edge cases', body: 'Empty, one item, extremes.' },
        { key: 'cost', title: 'Complexity', body: 'Time: O(?)\nSpace: O(?)' },
      ],
    },
  ]),
  links: chain('asked', 'io', 'pattern', 'pseudo', 'impl', 'edges', 'cost'),
};

export const studyPlan: BoardPreset = (() => {
  const weeks: [string, string, string[]][] = [
    ['Week 1', 'Foundations', ['Arrays and hashing', 'Two pointers', 'Sliding window']],
    ['Week 2', 'Structures', ['Stacks and queues', 'Linked lists', 'Trees']],
    ['Week 3', 'Search', ['Binary search', 'Graphs: BFS and DFS', 'Heaps']],
    ['Week 4', 'Mastery', ['Dynamic programming', 'Mock interview', 'Review weak spots']],
  ];
  const layout = lanes(
    weeks.map(([title, label, topics], week) => ({
      key: `week-${week + 1}`,
      title,
      label,
      color: (['sky', 'lavender', 'mint', 'amber'] as const)[week]!,
      cards: topics.map((topic, index) => ({
        key: `week-${week + 1}-${index + 1}`,
        title: topic,
        body: 'Three problems and one re-solve from memory.',
        tags: [label.toLowerCase()],
        meta: minutes(90),
      })),
    })),
  );
  return {
    id: 'study-plan',
    title: 'Study plan',
    description: 'Four weeks of topics with time estimates, one lane per week.',
    category: 'Planning',
    keywords: ['schedule', 'roadmap', 'learning', 'prep', 'weeks'],
    ...layout,
    links: weeks.slice(1).map((_, week) => ({
      from: `week-${week + 1}-3`,
      to: `week-${week + 2}-1`,
      relation: 'leads' as const,
    })),
  };
})();

export const kanban: BoardPreset = {
  id: 'kanban',
  title: 'Kanban',
  description: 'To do, doing and done lanes with card status already set.',
  category: 'Planning',
  keywords: ['tasks', 'board', 'todo', 'workflow', 'project'],
  ...lanes([
    {
      key: 'todo',
      title: 'To do',
      color: 'sky',
      cards: [
        { key: 'todo-1', title: 'Write the plan', status: 'open' },
        { key: 'todo-2', title: 'Book the review', status: 'open' },
      ],
    },
    {
      key: 'doing',
      title: 'Doing',
      label: 'Limit 3',
      color: 'amber',
      cards: [{ key: 'doing-1', title: 'Build the first slice', status: 'working' }],
    },
    {
      key: 'done',
      title: 'Done',
      color: 'mint',
      cards: [{ key: 'done-1', title: 'Agree on scope', status: 'done' }],
    },
  ]),
  links: [],
};

export const prosCons: BoardPreset = {
  id: 'pros-cons',
  title: 'Pros and cons',
  description: 'Weigh one proposal: arguments for, against, and the call.',
  category: 'Thinking',
  keywords: ['for and against', 'trade-off', 'argument', 'proposal'],
  ...lanes([
    {
      key: 'proposal',
      title: 'Proposal',
      color: 'sky',
      cards: [{ key: 'idea', title: 'The proposal', body: 'One sentence.' }],
    },
    {
      key: 'pros',
      title: 'Pros',
      color: 'mint',
      cards: [
        { key: 'pro-1', title: 'Pro', color: 'mint' },
        { key: 'pro-2', title: 'Pro', color: 'mint' },
      ],
    },
    {
      key: 'cons',
      title: 'Cons',
      color: 'rose',
      cards: [
        { key: 'con-1', title: 'Con', color: 'rose' },
        { key: 'con-2', title: 'Con', color: 'rose' },
      ],
    },
    {
      key: 'call',
      title: 'Call',
      color: 'amber',
      cards: [
        {
          key: 'verdict',
          kind: 'decision',
          title: 'Go or no go',
          meta: { options: 'Go\nNo go\nNeeds more data' },
        },
      ],
    },
  ]),
  links: [
    { from: 'idea', to: 'pro-1', relation: 'supports' },
    { from: 'idea', to: 'con-1', relation: 'blocks' },
    { from: 'pro-1', to: 'verdict', relation: 'supports' },
    { from: 'con-1', to: 'verdict', relation: 'blocks' },
  ],
};

/**
 * The interview room: shared problem, code, sketch and notes the room works
 * together on. Setup, plan, scorecard and debrief are in the mode dock.
 */
