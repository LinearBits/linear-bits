/**
 * SEO for the encyclopedia list at `/learn/tech` and a single entry at
 * `/learn/tech/{skillId}`.
 *
 * Entry pages are the app's strongest answer-engine surface — "what is a bloom
 * filter?" is exactly the query shape they answer — so each one gets its own
 * canonical, title, and `DefinedTerm`. Serving them all under the list's
 * canonical would collapse distinct answers into one indexed URL.
 *
 * Pure so it can be unit-tested without the reader pane.
 */
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import type { UsePageSeoOptions } from '@/hooks/useDocumentTitle';
import {
  breadcrumbNode,
  definedTermSetNode,
  isRouteShipped,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

export interface TechSeoInput {
  origin: string;
  /** The `learn-tech` row from the route table. */
  route: SeoRoute;
  skills: readonly TechSkillDef[];
  categories: readonly TechSkillCategoryDef[];
  /** Entry id from the URL; empty on the list view. */
  selectedId: string;
}

/** Canonical path for one entry. */
function techSkillPath(route: SeoRoute, skill: TechSkillDef): string {
  return `${route.path}/${skill.id}`;
}

function categoryLookup(categories: readonly TechSkillCategoryDef[]) {
  const byId = new Map(categories.map((category) => [category.id, category.title]));
  return (skill: TechSkillDef): string | undefined => {
    const id = skill.categoryIds[0];
    return id ? (byId.get(id) ?? id) : undefined;
  };
}

function listSeo({ origin, route, skills, categories }: TechSeoInput): UsePageSeoOptions {
  const trail = [{ name: 'Tech Encyclopedia', path: route.path }];
  const categoryOf = categoryLookup(categories);
  return {
    title: route.title,
    description: route.description,
    path: route.path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path: route.path,
        name: route.title,
        description: route.description,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, route.path, trail),
      definedTermSetNode(
        origin,
        route.path,
        'Tech Encyclopedia',
        skills.map((skill) => {
          const category = categoryOf(skill);
          return {
            term: skill.name,
            definition: skill.summary,
            ...(category ? { category } : {}),
          };
        }),
      ),
    ],
  };
}

function entrySeo(input: TechSeoInput, skill: TechSkillDef): UsePageSeoOptions {
  const { origin, route, categories } = input;
  const path = techSkillPath(route, skill);
  const category = categoryLookup(categories)(skill);
  const trail = [
    { name: 'Tech Encyclopedia', path: route.path },
    { name: skill.name, path },
  ];
  return {
    title: pageTitle(skill.name),
    description: skill.summary,
    path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path,
        name: pageTitle(skill.name),
        description: skill.summary,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, path, trail),
      definedTermSetNode(origin, path, 'Tech Encyclopedia', [
        {
          term: skill.name,
          definition: skill.summary,
          ...(category ? { category } : {}),
        },
      ]),
    ],
  };
}

export function buildTechSeo(input: TechSeoInput): UsePageSeoOptions {
  // An unknown id in the URL falls back to the list rather than publishing a
  // canonical for a page that renders nothing.
  const skill = input.selectedId
    ? input.skills.find((candidate) => candidate.id === input.selectedId)
    : undefined;
  const seo = skill ? entrySeo(input, skill) : listSeo(input);
  if (!isRouteShipped(input.route)) {
    return {
      title: seo.title,
      ...(seo.description !== undefined ? { description: seo.description } : {}),
      robots: 'noindex,nofollow',
    };
  }
  return seo;
}
