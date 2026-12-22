import { describe, expect, it } from 'vitest';
import { buildLlmsFullTxt, buildLlmsTxt, type LlmsContent } from './llmsTxt';
import { SEO_ROUTES } from './routes';
import {
  LEARN_LANDING_PATH,
  LEARNING_ACCESS_CLAIM,
  PLATFORM_SUMMARY,
  SITE_ABSTRACT,
  SITE_NAME,
} from './site';

const ORIGIN = 'https://linearpad.linearbits.com';

const CONTENT: LlmsContent = {
  problemCount: 381,
  courses: [
    {
      id: 'arrays',
      title: 'Arrays',
      summary: 'Searching, two pointers, and array manipulation.',
      problemCount: 29,
      topics: [
        { title: 'Sliding window', summary: 'Slide a window.', itemCount: 4 },
        { title: 'Checkpoint', itemCount: 1 },
      ],
    },
  ],
  techSkills: [
    { name: 'Redis', category: 'Databases' },
    { name: 'PostgreSQL', category: 'Databases' },
    { name: 'Kubernetes', category: 'DevOps & Infra' },
  ],
};

describe('buildLlmsTxt', () => {
  const txt = buildLlmsTxt(ORIGIN);

  it('opens with an H1 and a blockquote summary, per the llms.txt format', () => {
    const lines = txt.split('\n');
    expect(lines[0]).toBe(`# ${SITE_NAME}`);
    // The site is the company platform; Learn is introduced at its own landing.
    expect(txt).toContain(`> ${PLATFORM_SUMMARY}`);
    expect(txt).toContain(`LinearBits Learn, at ${LEARN_LANDING_PATH}: ${SITE_ABSTRACT}`);
  });

  it('describes pre-rendered public learning routes without mislabeling them as loading shells', () => {
    expect(txt).toMatch(/pre-rendered semantic learning content before JavaScript runs/);
    expect(txt).toMatch(/personalized practice surfaces hydrate in the browser/);
    expect(txt).not.toMatch(/fetching a route URL returns[\s\S]*loading shell/);
  });

  // The index is the file an answer engine is most likely to fetch whole, and
  // the link list below reads as "all of this is free" without it.
  it('states the access model before the link list', () => {
    expect(txt).toContain(LEARNING_ACCESS_CLAIM);
    expect(txt.indexOf(LEARNING_ACCESS_CLAIM)).toBeLessThan(txt.indexOf('## Product'));
  });

  it('links every indexable route as an absolute URL', () => {
    for (const route of SEO_ROUTES) expect(txt).toContain(`](${ORIGIN}${route.path})`);
  });

  it('annotates each link with the route summary', () => {
    for (const route of SEO_ROUTES) expect(txt).toContain(`: ${route.summary}`);
  });

  it('puts the Optional section last, since the spec lets models skip it', () => {
    expect(txt.indexOf('## Optional')).toBeGreaterThan(txt.indexOf('## Learning surfaces'));
    expect(txt.trimEnd().split('## ').pop()).toMatch(/^Optional/);
  });

  it('strips the brand suffix from link labels but keeps the home title intact', () => {
    expect(txt).toContain('- [Pricing](');
    expect(txt).not.toContain('- [Pricing · LinearBits](');
    expect(txt).toContain(`- [${SEO_ROUTES[0]!.title}](`);
  });

  it('never leaves a run of blank lines', () => {
    expect(txt).not.toMatch(/\n{3,}/);
  });
});

describe('buildLlmsFullTxt', () => {
  const txt = buildLlmsFullTxt(ORIGIN, CONTENT);

  it('is a superset of the index', () => {
    for (const route of SEO_ROUTES) expect(txt).toContain(`](${ORIGIN}${route.path})`);
  });

  // "Free curriculum" / "free interview problems" was true when a free account
  // practiced everything. Under the wallet the catalog is free to READ and one
  // token opens a problem in full, so the count states neither more nor less.
  it('states the real topic and problem counts in user-facing curriculum terms', () => {
    expect(txt).toContain('## Public curriculum');
    expect(txt).toContain('1 topic and 381 problems.');
    expect(txt).toContain('Each topic is arranged into focused sections on `/learn/map/<course>`');
    expect(txt).toContain('published Memory Rooms live in `/learn/memory/rooms`');
    expect(txt).not.toContain('free interview problem');
    expect(txt).not.toContain('mixes short readings');
    expect(txt).not.toContain('course covering');
  });

  it('lists each curriculum topic with its sections', () => {
    expect(txt).toContain('### Arrays');
    expect(txt).toContain('Problems: 29');
    expect(txt).toContain('- **Sliding window** (4 items) — Slide a window.');
  });

  it('pluralizes the item count', () => {
    expect(txt).toContain('(1 item)');
    expect(txt).not.toContain('(1 items)');
  });

  it('groups tech entries under their category', () => {
    expect(txt).toContain('- **Databases**: Redis, PostgreSQL');
    expect(txt).toContain('- **DevOps & Infra**: Kubernetes');
  });

  it('includes the memory room method grammar', () => {
    expect(txt).toContain('## The Memory Room Method & Grammar');
    expect(txt).toContain('- **Anchor**');
    expect(txt).toContain('- **Invariant**');
    expect(txt).toContain('- **Cost**');
    expect(txt).toContain('- **Loci**');
    expect(txt).toContain('- **Retrieval Cue**');
  });

  it('includes authoritative frequently asked questions', () => {
    expect(txt).toContain('## Frequently Asked Questions');
    expect(txt).toContain('### What is LinearBits?');
    expect(txt).toContain('### Is Anki enough for algorithm interview prep?');
  });

  it('includes articles studio when articles are supplied', () => {
    const withArticles = buildLlmsFullTxt(ORIGIN, {
      ...CONTENT,
      articles: [
        {
          slug: 'test-article',
          title: 'Memory Palaces for DSA',
          category: 'Memory science',
          readingMinutes: 5,
          dek: 'How spatial memory aids algorithm recall.',
          question: 'Can spatial memory store algorithms?',
          bigIdea: 'Rooms anchor code invariants.',
        },
      ],
    });
    expect(withArticles).toContain('## Articles Studio');
    expect(withArticles).toContain('### [Memory Palaces for DSA](');
    expect(withArticles).toContain('- **The question**: Can spatial memory store algorithms?');
  });

  it('drops the curriculum and tech sections when there is nothing to say', () => {
    const empty = buildLlmsFullTxt(ORIGIN, { courses: [], problemCount: 0 });
    expect(empty).not.toContain('## Public curriculum');
    expect(empty).not.toContain('## Tech Encyclopedia');
  });
});
