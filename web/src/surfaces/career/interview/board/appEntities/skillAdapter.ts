/**
 * Tech skills: the encyclopedia's entries (React, Kafka, Postgres…). The
 * catalog comes from `/api/tech-skills` on first use (the client dedupes
 * pulls for 30 s) and is public, so the card shows the summary.
 */
import { CpuIcon } from 'lucide-react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { pagePath } from '@/lib/navigation/appRoute';
import type { ApiTechSkillCatalog } from '@/platform/api/contentApi';
import type { AppEntityAdapter } from './appEntityTypes';
import { pageTail, rankByText } from './appEntityText';

type Skill = ApiTechSkillCatalog['skills'][number];

const TECH_SKILLS_QUERY_KEY = ['career', 'tech-skills'] as const;
const TECH_SKILLS_SEARCH_KEY = ['career', 'tech-skills-search'] as const;
const EMPTY_SKILLS: ApiTechSkillCatalog = { categories: [], skills: [] };

/** Fetch the public tech-skills KB (memoized per runtime queryClient for 30s). */
async function fetchSkills(): Promise<ApiTechSkillCatalog> {
  const { pullTechSkills } = await import('@/platform/api/contentApi');
  const result = await pullTechSkills();
  if (!result.ok || !result.data) throw new Error('tech skills unavailable');
  return result.data;
}

async function loadSkills(runtime: AppRuntime = currentAppRuntime()): Promise<ApiTechSkillCatalog> {
  return runtime.queryClient.fetchQuery({
    queryKey: TECH_SKILLS_QUERY_KEY,
    queryFn: fetchSkills,
    staleTime: 30_000,
    retry: false,
  });
}

/** Search variant caches unavailable responses briefly so typing does not spam 503s. */
async function loadSkillsForSearch(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ApiTechSkillCatalog> {
  return runtime.queryClient.fetchQuery({
    queryKey: TECH_SKILLS_SEARCH_KEY,
    queryFn: async () => {
      try {
        return await loadSkills(runtime);
      } catch {
        return EMPTY_SKILLS;
      }
    },
    staleTime: 600_000,
    retry: false,
  });
}

const skillRoot = () => pagePath('tech');

export const skillAdapter: AppEntityAdapter = {
  type: 'skill',
  label: 'Tech skill',
  icon: CpuIcon,
  color: 'sky',
  load: async (id, runtime) => {
    const data = await loadSkills(runtime);
    const skill = data.skills.find((entry) => entry.id === id);
    if (!skill) return null;
    const categories = new Map(data.categories.map((category) => [category.id, category.title]));
    const category = skill.categoryIds?.map((cid) => categories.get(cid)).find(Boolean);
    return {
      view: {
        title: skill.name,
        subtitle: ['Tech', category].filter(Boolean).join(' · '),
        blurb: skill.summary,
        facts: [
          skill.kind && skill.kind !== 'skill' ? skill.kind : '',
          skill.pitfalls?.length ? `${skill.pitfalls.length} pitfalls` : '',
          skill.interviewAngles?.length ? `${skill.interviewAngles.length} interview angles` : '',
          skill.related?.length ? `${skill.related.length} related` : '',
        ].filter(Boolean),
      },
      gate: { type: 'open' },
    };
  },
  href: (id) => `${skillRoot()}/${encodeURIComponent(id)}`,
  search: async (query, limit, runtime) => {
    const data = await loadSkillsForSearch(runtime);
    const categories = new Map(data.categories.map((category) => [category.id, category.title]));
    return rankByText(
      data.skills,
      query,
      (skill: Skill) => [skill.name, skill.aliases?.join(' '), skill.summary],
      limit,
    ).map((skill) => ({
      type: 'skill' as const,
      id: skill.id,
      title: skill.name,
      detail: skill.categoryIds?.map((id) => categories.get(id)).find(Boolean),
    }));
  },
  parseUrl: (url) => pageTail(url, skillRoot()),
};

export function resetSkillCacheForTests(runtime: AppRuntime = currentAppRuntime()): void {
  runtime.queryClient.removeQueries({ queryKey: TECH_SKILLS_QUERY_KEY });
  runtime.queryClient.removeQueries({ queryKey: TECH_SKILLS_SEARCH_KEY });
}
