import {
  type BoardPreset,
  type BlueprintLink,
  type CardSpec,
  lanes,
  chain,
  minutes,
} from './ideaBoardPresetTypes';
export const codingInterview: BoardPreset = {
  id: 'coding-interview',
  title: 'Coding interview loop',
  description: 'Understand, plan, code and test a problem in a 45-minute loop.',
  category: 'Interview',
  keywords: ['practice', 'algorithm', 'technical', 'whiteboard'],
  ...lanes([
    {
      key: 'understand',
      title: 'Understand',
      label: '5 min',
      color: 'sky',
      description: 'Restate the problem and pin down inputs, outputs and limits.',
      cards: [
        {
          key: 'clarify',
          kind: 'question',
          title: 'Clarifying questions',
          body: 'Input size? Duplicates? Empty input? Expected output format?',
          meta: minutes(3),
        },
        {
          key: 'examples',
          title: 'Examples and edge cases',
          body: 'Happy path, empty, single item, duplicates, negatives.',
          meta: minutes(2),
        },
      ],
    },
    {
      key: 'plan',
      title: 'Plan',
      label: '10 min',
      color: 'lavender',
      description: 'Say the brute force out loud, then improve it.',
      cards: [
        {
          key: 'brute',
          title: 'Brute force',
          body: 'The simplest correct idea and what it costs.',
          meta: minutes(4),
        },
        {
          key: 'approach',
          kind: 'decision',
          title: 'Pick an approach',
          body: 'Why this one wins on time, space and clarity.',
          meta: { options: 'Hash map\nTwo pointers\nSort first', minutes: 6 },
        },
      ],
    },
    {
      key: 'code',
      title: 'Code',
      label: '20 min',
      color: 'mint',
      description: 'Write clean code and narrate the invariants.',
      cards: [
        {
          key: 'solution',
          kind: 'code',
          title: 'Solution',
          language: 'python',
          body: 'def solve(nums):\n    # narrate the invariant as you go\n    pass\n',
          meta: minutes(20),
        },
      ],
    },
    {
      key: 'test',
      title: 'Test and wrap up',
      label: '10 min',
      color: 'amber',
      description: 'Dry-run, state complexity, discuss follow-ups.',
      cards: [
        {
          key: 'dry-run',
          kind: 'question',
          title: 'Dry-run an example',
          body: 'Trace the code on the trickiest example.',
          meta: minutes(4),
        },
        {
          key: 'complexity',
          title: 'Complexity',
          body: 'Time: O(?)\nSpace: O(?)',
          meta: minutes(2),
        },
        {
          key: 'follow-ups',
          title: 'Follow-ups',
          body: 'Streaming input, memory limits, very large n.',
          meta: minutes(4),
        },
      ],
    },
  ]),
  links: chain('clarify', 'examples', 'brute', 'approach', 'solution', 'dry-run', 'complexity'),
};

export const systemDesign: BoardPreset = {
  id: 'system-design',
  title: 'System design interview',
  description: 'Requirements, estimates, high-level design, deep dive and trade-offs.',
  category: 'Interview',
  keywords: ['architecture', 'scalability', 'distributed', 'backend'],
  ...lanes([
    {
      key: 'requirements',
      title: 'Requirements',
      label: '5 min',
      color: 'sky',
      cards: [
        {
          key: 'functional',
          title: 'Functional',
          body: 'What must users be able to do?',
          tags: ['scope'],
        },
        {
          key: 'non-functional',
          title: 'Non-functional',
          body: 'Latency, availability, consistency, durability.',
          tags: ['scope'],
        },
      ],
    },
    {
      key: 'estimates',
      title: 'Estimates',
      label: '5 min',
      color: 'lavender',
      cards: [
        {
          key: 'traffic',
          kind: 'metric',
          title: 'Peak QPS',
          body: 'Daily users × actions ÷ 86,400 × peak factor.',
          meta: { tier: 'input', agg: 'manual', unit: 'req/s' },
        },
        {
          key: 'storage',
          kind: 'metric',
          title: 'Storage per year',
          body: 'Items per day × item size × 365.',
          meta: { tier: 'input', agg: 'manual', unit: 'TB' },
        },
      ],
    },
    {
      key: 'design',
      title: 'High-level design',
      label: '15 min',
      color: 'mint',
      cards: [
        { key: 'api', title: 'API', body: 'Endpoints, request and response shapes.' },
        { key: 'data', title: 'Data model', body: 'Entities, keys, access patterns.' },
        {
          key: 'components',
          title: 'Components',
          body: 'Clients → load balancer → services → storage.',
        },
      ],
    },
    {
      key: 'deep-dive',
      title: 'Deep dive',
      label: '15 min',
      color: 'amber',
      cards: [
        {
          key: 'bottleneck',
          kind: 'question',
          title: 'Where does it break first?',
          body: 'Hot keys, fan-out, write amplification.',
        },
        { key: 'scale', title: 'Scaling plan', body: 'Caching, sharding, queues, replicas.' },
      ],
    },
    {
      key: 'wrap',
      title: 'Trade-offs',
      label: '5 min',
      color: 'rose',
      cards: [
        {
          key: 'tradeoff',
          kind: 'decision',
          title: 'Key trade-off',
          body: 'What you gave up, and why it is acceptable.',
          meta: { options: 'Consistency\nAvailability' },
        },
        {
          key: 'risks',
          title: 'Risks and next steps',
          body: 'Monitoring, failure modes, rollout.',
        },
      ],
    },
  ]),
  links: [
    ...chain('functional', 'traffic', 'api', 'data', 'components', 'bottleneck', 'scale'),
    { from: 'non-functional', to: 'storage', relation: 'leads' },
    { from: 'scale', to: 'tradeoff', relation: 'leads' },
    { from: 'bottleneck', to: 'risks', relation: 'leads', dash: 'dashed' },
  ],
};

export const behavioral: BoardPreset = {
  id: 'behavioral-star',
  title: 'Behavioral (STAR)',
  description: 'Shape one story as Situation, Task, Action, Result, then reflect.',
  category: 'Interview',
  keywords: ['star', 'story', 'leadership', 'soft skills', 'competency'],
  ...lanes([
    {
      key: 'situation',
      title: 'Situation',
      label: 'S',
      color: 'sky',
      cards: [
        {
          key: 'context',
          title: 'Context',
          body: 'Team, product, timeline. One or two sentences.',
        },
      ],
    },
    {
      key: 'task',
      title: 'Task',
      label: 'T',
      color: 'lavender',
      cards: [{ key: 'goal', title: 'Your goal', body: 'What were you responsible for?' }],
    },
    {
      key: 'action',
      title: 'Action',
      label: 'A',
      color: 'mint',
      cards: [
        { key: 'steps', title: 'What you did', body: 'Use “I”, not “we”. Two or three key steps.' },
        {
          key: 'conflict',
          kind: 'question',
          title: 'Hard moment',
          body: 'What pushback or setback did you handle?',
        },
      ],
    },
    {
      key: 'result',
      title: 'Result',
      label: 'R',
      color: 'amber',
      cards: [
        {
          key: 'impact',
          kind: 'metric',
          title: 'Impact',
          body: 'A number if you have one.',
          meta: { tier: 'kpi', agg: 'manual' },
        },
      ],
    },
    {
      key: 'reflect',
      title: 'Reflection',
      color: 'rose',
      cards: [
        { key: 'learned', title: 'What you learned', body: 'What would you do differently?' },
      ],
    },
  ]),
  links: [...chain('context', 'goal', 'steps', 'impact', 'learned'), ...chain('steps', 'conflict')],
};

/**
 * Hiring evidence as a metrics tree (the metric card's evidence-tree mode):
 * notes back the round scores, round scores roll up into weighted rubric
 * criteria, and the criteria into one hire signal. Scores are out of 4; the
 * criteria and the hire signal compute themselves from their inputs.
 */
export const hiringTree: BoardPreset = (() => {
  const SCORE = { scale: 4, goal: 3 };
  const inputs: CardSpec[] = [
    { key: 'coding', title: 'Coding round', body: 'Problem solving and code quality.', value: 3.5 },
    { key: 'design', title: 'System design', body: 'Breadth, depth and trade-offs.', value: 3 },
    { key: 'communication', title: 'Communication', body: 'Clarity and listening.', value: 4 },
    { key: 'collab', title: 'Collaboration', body: 'Pairing, feedback, ownership.', value: 3 },
    { key: 'leveling', title: 'Scope and leveling', body: 'Evidence for the level.', value: 3 },
  ].map(({ value, ...card }) => ({
    ...card,
    kind: 'metric' as const,
    color: 'sky' as const,
    meta: { tier: 'input', agg: 'manual', value, ...SCORE },
  }));
  const criteria: CardSpec[] = [
    { key: 'technical', title: 'Technical bar', body: 'Coding and design together.' },
    { key: 'teamwork', title: 'Works well with others', body: 'How they communicate.' },
    { key: 'level', title: 'Level fit', body: 'Scope matches the role.' },
  ].map((card) => ({
    ...card,
    kind: 'metric' as const,
    color: 'lavender' as const,
    meta: { tier: 'criterion', agg: 'score', ...SCORE },
  }));
  const layout = lanes([
    {
      key: 'evidence',
      title: 'Evidence',
      label: 'Notes',
      color: 'sun',
      description: 'Concrete moments from the rounds, linked to the score they back.',
      cards: [
        {
          key: 'strong',
          title: 'Clean decomposition',
          body: 'Split the problem before coding and named the invariant.',
        },
        {
          key: 'gap',
          title: 'Missed an edge case',
          body: 'Empty input broke the first version; fixed when prompted.',
        },
      ],
    },
    {
      key: 'signals',
      title: 'Interview signals',
      label: 'Inputs',
      color: 'sky',
      description: 'One card per round: the average interviewer score out of 4.',
      cards: inputs,
    },
    {
      key: 'criteria',
      title: 'Hiring criteria',
      label: 'Criteria',
      color: 'lavender',
      description: 'Each criterion is the weighted score of the rounds that feed it.',
      cards: criteria,
    },
    {
      key: 'decision',
      title: 'Decision',
      label: 'North star',
      color: 'mint',
      cards: [
        {
          key: 'hire',
          kind: 'metric',
          title: 'Hire signal',
          body: 'Bar: 3 out of 4 on the weighted criteria.',
          color: 'mint',
          priority: true,
          meta: { tier: 'north-star', agg: 'score', ...SCORE },
        },
        {
          key: 'call',
          kind: 'decision',
          title: 'Hiring call',
          body: 'Write the deciding evidence here.',
          meta: { options: 'Strong hire\nHire\nNo hire\nStrong no hire' },
        },
      ],
    },
  ]);
  const weighted = (from: string, to: string, weight: number): BlueprintLink => ({
    from,
    to,
    relation: 'supports',
    weight,
  });
  return {
    id: 'hiring-evidence-tree',
    title: 'Hiring decision evidence tree',
    description:
      'Evidence backs round scores, which roll up into weighted criteria and one hire signal.',
    category: 'Hiring',
    keywords: ['metrics tree', 'kpi', 'north star', 'scorecard', 'rubric', 'weights', 'evidence'],
    ...layout,
    links: [
      { from: 'strong', to: 'coding', relation: 'supports' },
      { from: 'gap', to: 'coding', relation: 'blocks' },
      weighted('coding', 'technical', 0.6),
      weighted('design', 'technical', 0.4),
      weighted('communication', 'teamwork', 0.6),
      weighted('collab', 'teamwork', 0.4),
      weighted('design', 'level', 0.3),
      weighted('leveling', 'level', 0.7),
      weighted('technical', 'hire', 0.5),
      weighted('teamwork', 'hire', 0.3),
      weighted('level', 'hire', 0.2),
      { from: 'hire', to: 'call', relation: 'leads' },
    ],
  };
})();

export const debrief: BoardPreset = {
  id: 'debrief-calibration',
  title: 'Debrief and calibration',
  description: 'Independent scores first, then evidence, disagreements and one decision.',
  category: 'Hiring',
  keywords: ['hiring committee', 'panel', 'feedback', 'bias', 'calibrate'],
  ...lanes([
    {
      key: 'scores',
      title: 'Independent scores',
      label: 'Before talking',
      color: 'sky',
      description: 'Each interviewer posts a score before anyone discusses.',
      cols: 2,
      cards: [
        { key: 'round-1', title: 'Round 1 · Coding', body: 'Score and one-line reason.' },
        { key: 'round-2', title: 'Round 2 · Design', body: 'Score and one-line reason.' },
        { key: 'round-3', title: 'Round 3 · Behavioral', body: 'Score and one-line reason.' },
        { key: 'round-4', title: 'Round 4 · Hiring manager', body: 'Score and one-line reason.' },
      ],
    },
    {
      key: 'evidence',
      title: 'Evidence',
      color: 'mint',
      cards: [
        {
          key: 'strengths',
          title: 'Strengths',
          body: 'Specific moments, not impressions.',
          color: 'mint',
        },
        {
          key: 'concerns',
          title: 'Concerns',
          body: 'Specific moments, not impressions.',
          color: 'rose',
        },
      ],
    },
    {
      key: 'discuss',
      title: 'Calibrate',
      color: 'lavender',
      cards: [
        {
          key: 'disagree',
          kind: 'question',
          title: 'Where do we disagree?',
          body: 'Compare evidence, not conclusions.',
        },
        {
          key: 'change-mind',
          kind: 'question',
          title: 'What would change your mind?',
        },
      ],
    },
    {
      key: 'outcome',
      title: 'Decision',
      color: 'amber',
      cards: [
        {
          key: 'verdict',
          kind: 'decision',
          title: 'Panel decision',
          body: 'Record the reason and the level.',
          meta: { options: 'Strong hire\nHire\nNo hire\nStrong no hire' },
        },
      ],
    },
  ]),
  links: [
    { from: 'round-1', to: 'strengths', relation: 'supports' },
    { from: 'round-3', to: 'concerns', relation: 'supports' },
    { from: 'strengths', to: 'disagree', relation: 'leads' },
    { from: 'concerns', to: 'disagree', relation: 'leads' },
    { from: 'disagree', to: 'change-mind', relation: 'leads' },
    { from: 'change-mind', to: 'verdict', relation: 'leads' },
  ],
};
