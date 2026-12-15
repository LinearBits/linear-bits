import { describe, expect, it } from 'vitest';
import type { Course } from '@/content/types';
import { seoRoute } from '@/lib/seo';
import { buildLearnMapSeo } from './learnMapSeo';

const ORIGIN = 'https://linearpad.linearbits.com';
const route = seoRoute('learn-map');

function course(id: string, title: string, summary?: string): Course {
  return {
    id,
    title,
    ...(summary ? { summary } : {}),
    topics: [
      { id: `${id}-a`, title: 'Sliding window', courseId: id, items: [], summary: 'Slide it.' },
      { id: `${id}-b`, title: 'Sorting', courseId: id, items: [] },
    ],
  };
}

const COURSES = [
  course('arrays', 'Arrays', 'Two pointers and windows.'),
  course('graphs', 'Graphs'),
];

function nodesOf(seo: ReturnType<typeof buildLearnMapSeo>) {
  return (seo.structuredData ?? []) as Record<string, unknown>[];
}

describe('buildLearnMapSeo — atlas', () => {
  const seo = buildLearnMapSeo({ origin: ORIGIN, route, courses: COURSES, course: undefined });

  it('uses the route table metadata', () => {
    expect(seo.title).toBe(route.title);
    expect(seo.description).toBe(route.description);
    expect(seo.path).toBe('/learn/map');
    expect(seo.robots).toBe('index,follow');
  });

  it('publishes one Course node per course', () => {
    const courses = nodesOf(seo).filter((node) => node['@type'] === 'Course');
    expect(courses.map((node) => node.name)).toEqual(['Arrays', 'Graphs']);
  });

  it('points each Course node at its own board URL', () => {
    const arrays = nodesOf(seo).find((node) => node.name === 'Arrays');
    expect(arrays?.url).toBe(`${ORIGIN}/learn/map/arrays`);
  });

  it('falls back to a generated description for a course with no summary', () => {
    const graphs = nodesOf(seo).find((node) => node.name === 'Graphs');
    expect(graphs?.description).toBe('Graphs — interview problems and the patterns behind them.');
  });
});

describe('buildLearnMapSeo — course board', () => {
  const seo = buildLearnMapSeo({
    origin: ORIGIN,
    route,
    courses: COURSES,
    course: COURSES[0]!,
  });

  it('canonicalises to the board, not the atlas', () => {
    // The board is listed in sitemap.xml; canonicalising to /learn/map would
    // tell the crawler every board is a duplicate and drop all of them.
    expect(seo.path).toBe('/learn/map/arrays');
  });

  it('titles and describes the course itself', () => {
    expect(seo.title).toBe('Arrays course · LinearBits');
    expect(seo.description).toBe(
      'Arrays for coding interviews: Two pointers and windows. Memory rooms, notes-away rebuilds and spaced review.',
    );
  });

  it('nests the course under the atlas in the breadcrumb', () => {
    const crumbs = nodesOf(seo).find((node) => node['@type'] === 'BreadcrumbList');
    const items = crumbs?.itemListElement as Record<string, unknown>[];
    expect(items.map((item) => item.name)).toEqual(['Home', 'Course map', 'Arrays']);
  });

  it('puts a topic under its course in the breadcrumb', () => {
    const topicSeo = buildLearnMapSeo({
      origin: ORIGIN,
      route,
      courses: COURSES,
      course: COURSES[0]!,
      parent: { id: 'data-structures', title: 'Data Structures' },
    });
    const crumbs = nodesOf(topicSeo).find((node) => node['@type'] === 'BreadcrumbList');
    const items = crumbs?.itemListElement as Record<string, unknown>[];
    expect(items.map((item) => item.name)).toEqual([
      'Home',
      'Course map',
      'Data Structures',
      'Arrays',
    ]);
  });

  it('publishes only its own Course node', () => {
    const courses = nodesOf(seo).filter((node) => node['@type'] === 'Course');
    expect(courses).toHaveLength(1);
    expect(courses[0]!.name).toBe('Arrays');
    expect(courses[0]!.teaches).toEqual(['Sliding window', 'Sorting']);
  });

  it('lists the topics as the board contents', () => {
    const list = nodesOf(seo).find((node) => node['@type'] === 'ItemList');
    const items = list?.itemListElement as Record<string, unknown>[];
    expect(items.map((item) => item.name)).toEqual(['Sliding window', 'Sorting']);
    // Topics are not their own URLs — no link should be invented for them.
    expect(items.every((item) => !('url' in item))).toBe(true);
  });
});
