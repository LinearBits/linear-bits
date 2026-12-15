import type { RubricCriterion } from '@/platform/api/interviewApi';

interface RubricTemplateCriterion {
  label: string;
  weight: number; // weight >= 1
}

export interface RubricTemplate {
  id: string;
  label: string;
  description: string;
  criteria: RubricTemplateCriterion[];
}

export const DEFAULT_RUBRIC_TEMPLATE_ID = 'balanced';

export const RUBRIC_TEMPLATES: RubricTemplate[] = [
  {
    id: 'balanced',
    label: 'Balanced Scorecard',
    description: 'General-purpose evaluation across the core signals for most roles.',
    criteria: [
      { label: 'Problem Solving', weight: 3 },
      { label: 'Technical Depth', weight: 3 },
      { label: 'Communication', weight: 2 },
      { label: 'Collaboration', weight: 2 },
      { label: 'Role Fit', weight: 1 },
    ],
  },
  {
    id: 'coding',
    label: 'Algorithms',
    description: 'Hands-on algorithms / coding assessment focused on implementation quality.',
    criteria: [
      { label: 'Problem Solving', weight: 3 },
      { label: 'Code Quality', weight: 3 },
      { label: 'Correctness', weight: 3 },
      { label: 'Complexity Analysis', weight: 2 },
      { label: 'Communication', weight: 1 },
    ],
  },
  {
    id: 'system-design',
    label: 'System Design',
    description: 'Architecture and design evaluation for senior and staff candidates.',
    criteria: [
      { label: 'Requirements Clarification', weight: 2 },
      { label: 'High-Level Architecture', weight: 3 },
      { label: 'Scalability', weight: 3 },
      { label: 'Trade-off Analysis', weight: 3 },
      { label: 'Communication', weight: 1 },
    ],
  },
  {
    id: 'behavioral',
    label: 'Behavioral Interview',
    description: 'Values, collaboration, and past-experience signals.',
    criteria: [
      { label: 'Communication', weight: 3 },
      { label: 'Collaboration', weight: 3 },
      { label: 'Ownership', weight: 2 },
      { label: 'Impact', weight: 2 },
      { label: 'Culture Fit', weight: 1 },
    ],
  },
  {
    id: 'full-loop',
    label: 'Full Loop Summary',
    description: 'Comprehensive rollup spanning coding, design, and behavioral signals.',
    criteria: [
      { label: 'Coding Ability', weight: 3 },
      { label: 'System Design', weight: 3 },
      { label: 'Problem Solving', weight: 3 },
      { label: 'Communication', weight: 2 },
      { label: 'Collaboration', weight: 2 },
      { label: 'Leadership', weight: 1 },
      { label: 'Role Fit', weight: 1 },
    ],
  },
];

function kebab(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getRubricTemplate(id: string | null | undefined): RubricTemplate {
  const match = RUBRIC_TEMPLATES.find((template) => template.id === id);
  if (match) {
    return match;
  }
  const fallback = RUBRIC_TEMPLATES.find((template) => template.id === DEFAULT_RUBRIC_TEMPLATE_ID);
  if (!fallback) {
    throw new Error(`Default rubric template '${DEFAULT_RUBRIC_TEMPLATE_ID}' is missing`);
  }
  return fallback;
}

export function buildRubricFromTemplate(id: string): RubricCriterion[] {
  const template = getRubricTemplate(id);
  return template.criteria.map((criterion) => ({
    id: `rubric-${kebab(criterion.label)}`,
    label: criterion.label,
    score: 0,
    comment: '',
  }));
}
