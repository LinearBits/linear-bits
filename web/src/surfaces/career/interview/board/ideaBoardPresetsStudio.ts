import { SYSTEM_DESIGN_TEMPLATES, type SystemDesignTemplateSpec } from './ideaSystemTemplates';
import { type BoardPreset, lanes } from './ideaBoardPresetTypes';
export const interviewRoom: BoardPreset = {
  id: 'interview-room',
  title: 'Interview room',
  description:
    'Collaborate on problem, code, sketch and shared notes. Setup, launch, questions and debrief forms open from the mode dock.',
  category: 'Interview',
  keywords: ['interview', 'studio', 'scorecard', 'rubric', 'debrief', 'candidate', 'room'],
  ...lanes(
    [
      {
        key: 'context',
        title: 'Context & problem',
        label: 'Shared',
        color: 'sky',
        description: 'Problem description and key invariants shared with the candidate.',
        cols: 1,
        cards: [
          {
            key: 'problem',
            title: 'Problem statement',
            body: 'Define inputs, outputs, constraints, and edge cases to clarify before coding.',
            color: 'sky',
            width: 360,
            height: 220,
          },
          {
            key: 'approach',
            title: 'Approach & invariants',
            body: 'Talk through algorithm choices, time/space complexity targets, and trade-offs.',
            color: 'sky',
            width: 360,
            height: 180,
          },
        ],
      },
      {
        key: 'workspace',
        title: 'Live workspace',
        label: 'Code & sketch',
        color: 'mint',
        description: 'Code and whiteboard together in real time.',
        cols: 2,
        cards: [
          {
            key: 'code',
            kind: 'code',
            title: 'Candidate code',
            language: 'python',
            body: 'def solve(nums):\n    # talk through the approach as you go\n    pass\n',
            width: 480,
            height: 420,
          },
          { key: 'sketch', kind: 'whiteboard', title: 'Whiteboard', width: 420, height: 420 },
        ],
      },
      {
        key: 'notes',
        title: 'Shared notes',
        label: 'Wrap-up',
        color: 'amber',
        description: 'Test cases, discussion notes, and next steps the room can see.',
        cols: 1,
        cards: [
          {
            key: 'test-cases',
            title: 'Test cases & edge cases',
            body: '- Normal case:\n- Empty / single item:\n- Boundary values:',
            color: 'amber',
            width: 340,
            height: 200,
          },
          {
            key: 'next-steps',
            title: 'Wrap-up & next steps',
            body: 'Candidate questions, loop follow-ups, and wrap-up notes.',
            color: 'amber',
            width: 340,
            height: 180,
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    { from: 'problem', to: 'approach', relation: 'leads' },
    { from: 'approach', to: 'code', relation: 'leads' },
  ],
};

export const famousSystemDesignPresets: BoardPreset[] = SYSTEM_DESIGN_TEMPLATES.map(
  (spec: SystemDesignTemplateSpec): BoardPreset => ({
    id: `system-design-${spec.id}`,
    title: `System design: ${spec.name}`,
    description: `${spec.subtitle}. Reference architecture with pre-built components, zones, and data-flow arrows.`,
    category: 'Interview',
    keywords: ['architecture', 'reference', 'diagram', spec.id, spec.name.toLowerCase()],
    ...lanes([
      {
        key: 'scope',
        title: 'Requirements & scale',
        label: 'Step 1',
        color: 'sky',
        cards: [
          {
            key: 'reqs',
            kind: 'problem',
            title: `${spec.name} requirements`,
            body: spec.requirements.map((r) => `- ${r}`).join('\n'),
          },
          {
            key: 'scale',
            kind: 'idea',
            title: 'Scale & SLO targets',
            body: spec.keyMetrics,
          },
        ],
      },
      {
        key: 'diagram',
        title: 'Architecture diagram',
        label: 'Step 2',
        color: 'mint',
        cards: [
          {
            key: 'whiteboard',
            kind: 'whiteboard',
            title: `${spec.name} architecture`,
            width: 720,
            height: 520,
            strokes: [...spec.strokes],
            meta: {
              sysElements: JSON.stringify(spec.elements),
            },
          },
        ],
      },
      {
        key: 'deep-dive',
        title: 'Trade-offs & bottlenecks',
        label: 'Step 3',
        color: 'amber',
        cards: [
          {
            key: 'tradeoffs',
            kind: 'decision',
            title: 'Key design trade-offs',
            body: spec.tradeoffs.map((t) => `- ${t}`).join('\n'),
          },
        ],
      },
    ]),
    links: [
      { from: 'reqs', to: 'whiteboard', relation: 'leads' },
      { from: 'whiteboard', to: 'tradeoffs', relation: 'leads' },
    ],
  }),
);

export const videoProduction: BoardPreset = {
  id: 'video-production',
  title: 'Video production',
  description: 'Connect the audience promise, story beats, visual references and publish plan.',
  category: 'Video',
  keywords: ['video', 'youtube', 'script', 'teleprompter', 'creation'],
  sections: [],
  notes: [
    {
      key: 'idea',
      kind: 'idea',
      title: 'Audience promise',
      body: 'Who is this for, and what will they learn?',
      color: 'sun',
      meta: { creativeStage: 'idea' },
      x: 0,
      y: 0,
    },
    {
      key: 'beats',
      kind: 'doc',
      title: 'Story beats',
      body: 'Hook → problem → insight → demonstration → close',
      color: 'sky',
      meta: { creativeStage: 'outline' },
      x: 360,
      y: 0,
    },
    {
      key: 'visual',
      kind: 'image',
      title: 'Visual reference',
      color: 'lavender',
      meta: { creativeStage: 'visual' },
      x: 760,
      y: 0,
    },
    {
      key: 'publish',
      kind: 'doc',
      title: 'Publish checklist',
      body: 'Title, description, chapters, captions, thumbnail',
      color: 'mint',
      meta: { creativeStage: 'publish' },
      x: 360,
      y: 370,
    },
  ],
  links: [
    { from: 'idea', to: 'beats', relation: 'leads' },
    { from: 'beats', to: 'visual', relation: 'supports' },
    { from: 'beats', to: 'publish', relation: 'leads' },
  ],
};
