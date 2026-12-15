import { JOBS_SCHEDULER_SUBPATH, pagePath } from './appRoute';

/**
 * Root-relative links from Learn surfaces into the Jobs module. Learn may not
 * import `@jobs` (it is sealed), so the paths it links to live here; the Jobs
 * router's own table (`../linear-job-oss/web/apps/jobs/jobsPaths.ts`) is pinned to these by
 * `../linear-job-oss/web/apps/jobs/jobsPaths.test.ts`.
 */
export const JOBS_LINK_PATHS = {
  home: '/',
  search: '/search',
  companies: '/companies',
  market: '/market',
  salaries: '/market/salaries',
  pipeline: '/pipeline',
  inbox: '/pipeline/inbox',
  interviews: '/pipeline/interviews',
  mockInterviews: '/pipeline/interviews/mock',
  scheduler: JOBS_SCHEDULER_SUBPATH,
  resumes: '/resumes',
  resumeParser: '/resume-parser',
  resumeParserTemplates: '/resume-parser/templates',
  applyAI: '/apply/ai',
  applyProfile: '/apply/profile',
  applyCoverLetters: '/apply/cover-letters',
  applyTemplates: '/apply/templates',
  employer: '/employer',
  workSearch: '/work-search',
  settings: '/settings',
} as const;

export type JobsLinkPage = keyof typeof JOBS_LINK_PATHS;

/** Root-relative URL of a Jobs page, with an optional query (no leading `?`). */
export function jobsLink(page: JobsLinkPage, query?: Record<string, string>): string {
  const path = JOBS_LINK_PATHS[page];
  const base = path === '/' ? pagePath('jobs') : `${pagePath('jobs')}${path}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) if (value) params.set(key, value);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/** Find jobs filtered to one employer (the board's `company` filter). */
export function jobsAtCompanyLink(company: string): string {
  return jobsLink('search', { company: company.trim() });
}

/** Find jobs searching for a skill or keyword (the board's `q` filter). */
export function jobsForSkillLink(skill: string): string {
  return jobsLink('search', { q: skill.trim() });
}
