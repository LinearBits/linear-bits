import { describe, expect, it } from 'vitest';
import { HOME_FAQ } from './faq';
import { learnLandingNodes, learnSurfaces } from './learnLanding';
import { SEO_ROUTES, seoRoute } from './routes';
import { seoGraph } from './structuredData';

const ORIGIN = 'https://linearbits.com';

describe('learnLandingNodes', () => {
  const route = seoRoute('learn-landing');
  const nodes = learnLandingNodes(ORIGIN, route);

  it('anchors the Learn page, app and FAQ at /home, not the platform root', () => {
    expect(nodes.map((node) => node['@type'])).toEqual([
      'WebPage',
      'SoftwareApplication',
      'FAQPage',
      'ItemList',
    ]);
    expect(nodes[0]).toMatchObject({ url: `${ORIGIN}/home`, name: route.title });
    expect(nodes[1]).toMatchObject({ url: `${ORIGIN}/home` });
    expect(nodes[2]).toMatchObject({ '@id': `${ORIGIN}/home#faq` });
    expect((nodes[2]!.mainEntity as unknown[]).length).toBe(HOME_FAQ.length);
  });

  it('lists every advertised Learn surface without the brand suffix', () => {
    const surfaces = learnSurfaces();
    expect(surfaces.map((surface) => surface.path)).toEqual(
      SEO_ROUTES.filter((entry) => entry.section === 'learn').map((entry) => entry.path),
    );
    for (const surface of surfaces) expect(surface.name).not.toContain('· LinearBits');
    expect(nodes[3]).toMatchObject({ numberOfItems: surfaces.length });
  });

  it('takes the visitor-specific FAQ the live page answers', () => {
    const faq = [{ question: 'Q?', answer: 'A.' }];
    expect(learnLandingNodes(ORIGIN, route, faq)[2]).toMatchObject({
      mainEntity: [{ name: 'Q?', acceptedAnswer: { text: 'A.' } }],
    });
  });

  it('describes the site and publisher as the company platform', () => {
    const graph = seoGraph(ORIGIN, nodes)['@graph'];
    const site = graph.find((node) => node['@type'] === 'WebSite');
    expect(site).toMatchObject({ url: `${ORIGIN}/`, description: seoRoute('home').description });
  });
});
