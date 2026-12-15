/**
 * Canonical tech-role taxonomy shared by Learn site config, Admin console
 * defaults, and the sibling `../linear-job-oss` suite. Mirrors
 * `../linear-job-oss/backend/internal/roles` on the Go server and `../linear-job-oss/web/apps/jobs/shell/jobs/data/roleTaxonomy.ts`.
 */
export const ROLE_CATEGORIES = [
  'software',
  'frontend',
  'backend',
  'fullstack',
  'mobile',
  'data',
  'ai',
  'devops',
  'security',
  'qa',
  'it_ops',
  'architect',
  'leadership',
] as const;

export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

const ROLE_LABELS: Readonly<Record<RoleCategory, string>> = {
  software: 'Software',
  frontend: 'Frontend',
  backend: 'Backend',
  fullstack: 'Full-stack',
  mobile: 'Mobile',
  data: 'Data',
  ai: 'AI / ML',
  devops: 'DevOps & cloud',
  security: 'Security',
  qa: 'QA & test',
  it_ops: 'IT ops',
  architect: 'Architecture',
  leadership: 'Eng leadership',
};

export function isRoleCategory(value: unknown): value is RoleCategory {
  return typeof value === 'string' && (ROLE_CATEGORIES as readonly string[]).includes(value);
}

/** A category's label; an unknown code (`other`, an empty string) reads as not a tech role. */
export function roleLabel(value: string): string {
  return isRoleCategory(value) ? ROLE_LABELS[value] : 'Not a tech role';
}
