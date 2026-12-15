import type { ExperienceLevel, RoleFocus } from '@/domain/learn/learnProfile';

export type { ExperienceLevel, RoleFocus };

export interface InterviewBlueprint {
  id: RoleFocus;
  label: string;
  summary: string;
  categoryIds: readonly string[] | null;
}

export const INTERVIEW_BLUEPRINTS: readonly InterviewBlueprint[] = [
  {
    id: 'general',
    label: 'General software engineering',
    summary: 'A balanced path across data structures, algorithms, and design.',
    categoryIds: null,
  },
  {
    id: 'frontend',
    label: 'Frontend engineering',
    summary: 'Core coding patterns, state-shaped data, traversal, and interface design.',
    categoryIds: [
      'arrays',
      'strings',
      'hash-maps',
      'stacks-queues',
      'trees',
      'graphs',
      'sliding-window',
      'design',
    ],
  },
  {
    id: 'backend',
    label: 'Backend engineering',
    summary: 'Data structures, graph thinking, databases, streams, and system design.',
    categoryIds: [
      'arrays',
      'hash-maps',
      'linked-lists',
      'stacks-queues',
      'trees',
      'heaps',
      'graphs',
      'database',
      'streams-io',
      'design',
    ],
  },
  {
    id: 'data',
    label: 'Data and ML engineering',
    summary: 'Arrays, matrices, heaps, graphs, dynamic programming, math, and SQL.',
    categoryIds: [
      'arrays',
      'hash-maps',
      'heaps',
      'matrices',
      'graphs',
      'binary-search',
      'dynamic-programming',
      'math',
      'database',
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile engineering',
    summary: 'Practical data modeling, traversal, concurrency-shaped queues, and design.',
    categoryIds: [
      'arrays',
      'strings',
      'hash-maps',
      'linked-lists',
      'stacks-queues',
      'trees',
      'graphs',
      'design',
    ],
  },
];

export const EXPERIENCE_LEVELS: readonly {
  id: ExperienceLevel;
  label: string;
  summary: string;
}[] = [
  { id: 'early', label: 'Early career', summary: 'Fluency and dependable fundamentals.' },
  { id: 'mid', label: 'Mid-level', summary: 'Pattern selection, tradeoffs, and clean execution.' },
  {
    id: 'senior',
    label: 'Senior / staff',
    summary: 'Ambiguity, system tradeoffs, and communication.',
  },
];

const SENIOR_CATEGORY_IDS = ['design', 'graphs', 'database', 'streams-io'] as const;

export function interviewBlueprint(focus: RoleFocus): InterviewBlueprint {
  return (
    INTERVIEW_BLUEPRINTS.find((blueprint) => blueprint.id === focus) ?? INTERVIEW_BLUEPRINTS[0]!
  );
}

export function scopedCategoryIds(
  focus: RoleFocus,
  level: ExperienceLevel,
): ReadonlySet<string> | null {
  const base = interviewBlueprint(focus).categoryIds;
  if (base == null) return null;
  return new Set(level === 'senior' ? [...base, ...SENIOR_CATEGORY_IDS] : base);
}
