import { describe, expect, it } from 'vitest';
import { HOME_FAQ } from './faq';
import {
  articleNode,
  breadcrumbNode,
  courseNode,
  definedTermSetNode,
  faqNode,
  itemListNode,
  learningResourceNode,
  organizationNode,
  seoGraph,
  softwareApplicationNode,
  webPageNode,
  type JsonLdNode,
} from './structuredData';

const ORIGIN = 'https://linearpad.linearbits.com';

/** Every `@id` reachable from a node, so cross-links can be checked for dangling refs. */
function collectRefs(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const entry of value) collectRefs(entry, out);
    return out;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    // A bare `{ '@id': … }` is a reference; a node with other keys defines one.
    if (keys.length === 1 && keys[0] === '@id' && typeof record['@id'] === 'string') {
      out.push(record['@id']);
      return out;
    }
    for (const entry of Object.values(record)) collectRefs(entry, out);
  }
  return out;
}

function idsIn(graph: { '@graph': JsonLdNode[] }): string[] {
  return graph['@graph'].map((node) => String(node['@id']));
}

describe('seoGraph', () => {
  const graph = seoGraph(ORIGIN, [
    webPageNode(ORIGIN, { path: '/pricing', name: 'Pricing', description: 'Plans.' }),
  ]);

  it('always includes the site-wide Organization and WebSite entities', () => {
    const types = graph['@graph'].map((node) => node['@type']);
    expect(types).toContain('Organization');
    expect(types).toContain('WebSite');
  });

  it('declares the schema.org context once, at the graph root', () => {
    expect(graph['@context']).toBe('https://schema.org');
    expect(JSON.stringify(graph['@graph'])).not.toContain('@context');
  });

  it('gives every node a unique absolute @id', () => {
    const ids = idsIn(graph);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.startsWith(ORIGIN)).toBe(true);
  });

  it('resolves every cross-reference to a node in the same graph', () => {
    const defined = new Set(idsIn(graph));
    for (const ref of collectRefs(graph['@graph'])) expect(defined.has(ref)).toBe(true);
  });
});

describe('webPageNode', () => {
  it('links the page to the site and organization', () => {
    const node = webPageNode(ORIGIN, { path: '/about', name: 'About', description: 'About us.' });
    expect(node['@id']).toBe(`${ORIGIN}/about#webpage`);
    expect(node.isPartOf).toEqual({ '@id': `${ORIGIN}/#website` });
    expect(node.about).toEqual({ '@id': `${ORIGIN}/#organization` });
  });

  it('references a breadcrumb only when a trail is supplied', () => {
    const bare = webPageNode(ORIGIN, { path: '/about', name: 'About', description: 'x' });
    expect(bare.breadcrumb).toBeUndefined();

    const withTrail = webPageNode(ORIGIN, {
      path: '/about',
      name: 'About',
      description: 'x',
      breadcrumb: [{ name: 'About', path: '/about' }],
    });
    expect(withTrail.breadcrumb).toEqual({ '@id': `${ORIGIN}/about#breadcrumb` });
  });

  it('omits dateModified rather than emitting an empty value', () => {
    const node = webPageNode(ORIGIN, { path: '/x', name: 'X', description: 'x' });
    expect('dateModified' in node).toBe(false);
  });
});

describe('breadcrumbNode', () => {
  const node = breadcrumbNode(ORIGIN, '/learn/map', [{ name: 'Learning Map', path: '/learn/map' }]);
  const items = node.itemListElement as Record<string, unknown>[];

  it('prepends Home and numbers positions from 1', () => {
    expect(items.map((item) => item.name)).toEqual(['Home', 'Learning Map']);
    expect(items.map((item) => item.position)).toEqual([1, 2]);
  });

  it('uses absolute URLs for every crumb', () => {
    expect(items.map((item) => item.item)).toEqual([`${ORIGIN}/`, `${ORIGIN}/learn/map`]);
  });

  it('matches the @id the page node points at', () => {
    expect(node['@id']).toBe(`${ORIGIN}/learn/map#breadcrumb`);
  });
});

describe('courseNode', () => {
  const node = courseNode(ORIGIN, {
    id: 'arrays',
    name: 'Arrays',
    description: 'Two pointers and windows.',
    path: '/learn/map/arrays',
    topics: ['Sliding window', 'Sorting'],
  });

  it('carries hasCourseInstance, without which the rich result is ineligible', () => {
    expect(node.hasCourseInstance).toMatchObject({
      '@type': 'CourseInstance',
      courseMode: 'online',
    });
  });

  it('names the site organization as provider', () => {
    expect(node.provider).toEqual({ '@id': `${ORIGIN}/#organization` });
  });

  it('publishes the topic list as `teaches`', () => {
    expect(node.teaches).toEqual(['Sliding window', 'Sorting']);
  });

  it('omits `teaches` when a course has no topics', () => {
    const bare = courseNode(ORIGIN, { id: 'x', name: 'X', description: 'x', path: '/learn/map/x' });
    expect('teaches' in bare).toBe(false);
  });

  it('claims free access only for a course that really is free in full', () => {
    // This was hardcoded `true` on every course while most of the library sits
    // behind Pro. Google reads the field structurally for paywall detection, so
    // a partly-free course must assert nothing rather than either extreme.
    expect('isAccessibleForFree' in node).toBe(false);
    const free = courseNode(ORIGIN, {
      id: 'design',
      name: 'System Design',
      description: 'Free in full.',
      path: '/learn/map/design',
      accessibleForFree: true,
    });
    expect(free.isAccessibleForFree).toBe(true);
  });

  it('derives the workload from the catalog estimate instead of a flat PT2H', () => {
    expect(node.hasCourseInstance).not.toHaveProperty('courseWorkload');
    const timed = courseNode(ORIGIN, {
      id: 'arrays',
      name: 'Arrays',
      description: 'x',
      path: '/learn/map/arrays',
      workloadMinutes: 275,
    });
    expect(timed.hasCourseInstance).toMatchObject({ courseWorkload: 'PT4H35M' });
    const shortCourse = courseNode(ORIGIN, {
      id: 'x',
      name: 'X',
      description: 'x',
      path: '/learn/map/x',
      workloadMinutes: 45,
    });
    expect(shortCourse.hasCourseInstance).toMatchObject({ courseWorkload: 'PT45M' });
  });
});

describe('faqNode', () => {
  const node = faqNode(ORIGIN, '/', HOME_FAQ);
  const questions = node.mainEntity as Record<string, unknown>[];

  it('emits one Question per entry with an accepted answer', () => {
    expect(questions).toHaveLength(HOME_FAQ.length);
    for (const question of questions) {
      expect(question['@type']).toBe('Question');
      expect(question.acceptedAnswer).toMatchObject({ '@type': 'Answer' });
    }
  });

  it('keeps answers self-contained enough to quote', () => {
    for (const entry of HOME_FAQ) {
      expect(entry.answer.length).toBeGreaterThan(40);
      expect(entry.question.endsWith('?')).toBe(true);
    }
  });
});

describe('softwareApplicationNode', () => {
  it('omits offers entirely when the billing catalog has not resolved', () => {
    expect('offers' in softwareApplicationNode(ORIGIN)).toBe(false);
  });

  it('renders a recurring plan with its billing duration', () => {
    const node = softwareApplicationNode(ORIGIN, [
      { name: 'Pro', price: 5, priceCurrency: 'USD', billingDuration: 'P1M' },
    ]);
    const offers = node.offers as Record<string, unknown>[];
    expect(offers[0]).toMatchObject({ '@type': 'Offer', price: 5, priceCurrency: 'USD' });
    expect(offers[0]!.priceSpecification).toMatchObject({ billingDuration: 'P1M' });
  });

  it('leaves priceSpecification off a one-off charge', () => {
    const node = softwareApplicationNode(ORIGIN, [
      { name: 'Credit pack', price: 9, priceCurrency: 'USD' },
    ]);
    const offers = node.offers as Record<string, unknown>[];
    expect('priceSpecification' in offers[0]!).toBe(false);
  });

  it('describes a free plan without a learning meter', () => {
    const node = softwareApplicationNode(ORIGIN, [
      { name: 'Free', price: 0, priceCurrency: 'USD' },
    ]);
    const offers = node.offers as Record<string, unknown>[];
    expect(offers[0]!.priceSpecification).toEqual({
      '@type': 'UnitPriceSpecification',
      price: 0,
      priceCurrency: 'USD',
    });
  });
});

describe('itemListNode', () => {
  it('numbers entries and counts them', () => {
    const node = itemListNode(ORIGIN, '/learn/map', 'Courses', [
      { name: 'Arrays', path: '/learn/map/arrays' },
      { name: 'Graphs', path: '/learn/map/graphs' },
    ]);
    expect(node.numberOfItems).toBe(2);
    const items = node.itemListElement as Record<string, unknown>[];
    expect(items.map((item) => item.position)).toEqual([1, 2]);
    expect(items[0]!.url).toBe(`${ORIGIN}/learn/map/arrays`);
  });

  it('omits the url on an unlinked entry', () => {
    const node = itemListNode(ORIGIN, '/x', 'List', [{ name: 'Unlinked' }]);
    expect('url' in (node.itemListElement as Record<string, unknown>[])[0]!).toBe(false);
  });
});

describe('learningResourceNode', () => {
  it('publishes local image paths as absolute URLs and preserves CDN URLs', () => {
    const local = learningResourceNode(ORIGIN, {
      path: '/learn/memory-language/search-and-order',
      name: 'Search and order',
      description: 'Read visual search cues.',
      teaches: 'Search cues',
      image: '/assets/memory-language/quiz/two-windows.webp',
    });
    const remote = learningResourceNode(ORIGIN, {
      path: '/learn/problems/two-sum-sorted',
      name: 'Two sum',
      description: 'Use two pointers.',
      teaches: 'Two pointers',
      image: 'https://assets.linearbits.com/catalog/two-sum.webp',
    });

    expect(local.image).toBe(`${ORIGIN}/assets/memory-language/quiz/two-windows.webp`);
    expect(remote.image).toBe('https://assets.linearbits.com/catalog/two-sum.webp');
  });
});

describe('definedTermSetNode', () => {
  const node = definedTermSetNode(ORIGIN, '/learn/tech', 'Tech Encyclopedia', [
    { term: 'Redis', definition: 'In-memory key-value store.', category: 'Databases' },
  ]);

  it('binds each term back to its set', () => {
    const terms = node.hasDefinedTerm as Record<string, unknown>[];
    expect(terms[0]!.inDefinedTermSet).toEqual({ '@id': node['@id'] });
  });

  it('omits the category code when a term has none', () => {
    const bare = definedTermSetNode(ORIGIN, '/x', 'Set', [{ term: 'X', definition: 'x' }]);
    const terms = bare.hasDefinedTerm as Record<string, unknown>[];
    expect('termCode' in terms[0]!).toBe(false);
  });
});

describe('organizationNode', () => {
  it('uses a trailing-slash-normalized origin for its @id', () => {
    expect(organizationNode(`${ORIGIN}/`)['@id']).toBe(`${ORIGIN}/#organization`);
  });
});

describe('articleNode', () => {
  it('builds a TechArticle node with author and publisher references', () => {
    const node = articleNode(ORIGIN, {
      path: '/learn/articles/spatial-memory',
      title: 'Spatial Memory in Algorithm Design',
      description: 'How memory palaces anchor technical invariants.',
      category: 'Memory science',
      series: 'Memory Room Science',
      image: '/assets/articles/spatial.webp',
      imageWidth: 1280,
      imageHeight: 720,
      imageAlt: 'Memory palace diagram',
    });

    expect(node['@type']).toBe('TechArticle');
    expect(node['@id']).toBe(`${ORIGIN}/learn/articles/spatial-memory#article`);
    expect(node.headline).toBe('Spatial Memory in Algorithm Design');
    expect(node.publisher).toEqual({ '@id': `${ORIGIN}/#organization` });
    expect(node.mainEntityOfPage).toBe(`${ORIGIN}/learn/articles/spatial-memory`);
    expect(node.articleSection).toBe('Memory science');
    expect(node.partOfSeries).toEqual({
      '@type': 'CreativeWorkSeries',
      name: 'Memory Room Science',
    });
    expect((node.image as Record<string, unknown>).url).toBe(
      `${ORIGIN}/assets/articles/spatial.webp`,
    );
  });
});
