import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalogScorer } from './score';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { TECH_SKILLS } from '@/content/techSkills.data';
import { setLiveTechSkills } from '@/content/techSkillsLive';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';

const authoringCatalog = buildCatalogWithPacks({ keepAliasedItems: true });
import {
  flattenSearchSections,
  matchesSearchFields,
  mergeSearchSections,
  parseSearchTerms,
  scoreDocument,
  type SearchDocument,
  type SearchHit,
} from './index';
import { resetClientSearchIndex, searchClient } from '@/content/search/clientIndex';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

describe('parseSearchTerms', () => {
  it('splits and lowercases', () => {
    expect(parseSearchTerms('  Two SUM ')).toEqual(['two', 'sum']);
  });
});

describe('scoreDocument', () => {
  const doc: SearchDocument = {
    kind: 'problem',
    id: 'two-sum',
    title: 'Two Sum',
    subtitle: 'Easy',
    keywords: ['hash-map', 'arrays', 'interview'],
  };

  it('reuses catalog text across queries but reads fresh fields for live documents', () => {
    let reads = 0;
    const catalog = {
      ...doc,
      get title() {
        reads++;
        return 'Résumé';
      },
    };
    for (const terms of [['resume'], ['hash', 'easy'], ['absent']]) {
      expect(catalogScorer(terms)(catalog)).toBe(scoreDocument({ ...doc, title: 'Résumé' }, terms));
    }
    expect(reads).toBe(1);
    const live = { ...doc, keywords: ['new'] };
    expect(scoreDocument(live, ['new'])).toBeGreaterThan(0);
    live.keywords[0] = 'old';
    expect(scoreDocument(live, ['new'])).toBe(0);
  });

  it('returns 0 when any term fails', () => {
    expect(scoreDocument(doc, ['two', 'panel'])).toBe(0);
  });

  it('scores title prefix higher than keyword-only', () => {
    const prefix = scoreDocument(doc, ['two']);
    const keyword = scoreDocument(doc, ['hash']);
    expect(prefix).toBeGreaterThan(keyword);
  });

  it('matches compact alnum queries', () => {
    expect(scoreDocument(doc, ['twosum'])).toBeGreaterThan(0);
  });

  it('does not let c++ or c# match every document that contains c', () => {
    const pointers: SearchDocument = {
      kind: 'problem',
      id: 'cache-pointer',
      title: 'Cache a pointer',
      keywords: ['c'],
    };
    expect(scoreDocument(pointers, ['c++'])).toBe(0);
    expect(scoreDocument(pointers, ['c#'])).toBe(0);
    expect(
      scoreDocument({ ...doc, title: 'C++ Two Sum', keywords: ['c++'] }, ['c++']),
    ).toBeGreaterThan(0);
  });

  it('ignores accents on either side', () => {
    const resume: SearchDocument = { ...doc, id: 'r1', title: 'Résumé review', keywords: [] };
    expect(scoreDocument(resume, ['resume'])).toBeGreaterThan(0);
    expect(scoreDocument(resume, ['résumé'])).toBeGreaterThan(0);
    expect(scoreDocument({ ...resume, title: 'Resume review' }, ['résumé'])).toBeGreaterThan(0);
    expect(matchesSearchFields('café', 'Cafe tables')).toBe(true);
  });

  it('requires every term (AND)', () => {
    expect(scoreDocument(doc, ['two', 'easy'])).toBeGreaterThan(0);
    expect(scoreDocument(doc, ['two', 'zzz'])).toBe(0);
  });
});

describe('searchClient', () => {
  const runtime = createTestRuntime();

  beforeEach(() => {
    setLiveCatalog(authoringCatalog, 'static', runtime);
  });

  afterEach(() => {
    setLiveCatalog(staticCatalog, 'static', runtime);
    resetClientSearchIndex(runtime);
  });

  it('finds Micro course lessons by the micro-coding keyword', () => {
    resetClientSearchIndex(runtime);
    const hits = searchClient('micro-coding', {
      runtime,
      kinds: ['course', 'problem'],
      limit: 40,
    });

    expect(
      hits.some(
        (hit) =>
          hit.kind === 'problem' &&
          (hit.id.startsWith('go-tiny-') ||
            hit.id.startsWith('java-micro-') ||
            hit.id.startsWith('python-micro-')),
      ),
    ).toBe(true);
  });

  it('ranks default command-palette actions without building the catalog index', () => {
    const extra: SearchDocument[] = [{ kind: 'action', id: 'settings', title: 'Settings' }];
    const unopenedCatalog = new Proxy(staticCatalog, {
      get() {
        throw new Error('The action-only palette should not read the catalog');
      },
    });

    expect(
      searchClient('', {
        runtime,
        catalog: unopenedCatalog,
        kinds: ['action', 'panel', 'effect'],
        extra,
      }),
    ).toEqual([{ ...extra[0], score: 1 }]);
  });

  it.each([
    ['Go (Micro)', 'golang-tiny'],
    ['Java (Micro)', 'java-micro-coding'],
    ['Python (Micro)', 'python-micro-coding'],
  ])('ranks the exact %s course first', (query, id) => {
    resetClientSearchIndex(runtime);
    expect(searchClient(query, { runtime, kinds: ['course'], limit: 3 })[0]?.id).toBe(id);
  });

  it('breaks score ties by title and caps the list after ranking', () => {
    resetClientSearchIndex(runtime);
    const extra: SearchDocument[] = [
      { kind: 'action', id: 'zz-beta', title: 'Zz beta' },
      { kind: 'action', id: 'zz-alfa', title: 'Zz alfa' },
    ];
    expect(
      searchClient('zz', { runtime, kinds: ['action'], extra, limit: 1 }).map((h) => h.id),
    ).toEqual(['zz-alfa']);
    expect(
      searchClient('zz', { runtime, kinds: ['action'], extra, limit: 5 }).map((h) => h.id),
    ).toEqual(['zz-alfa', 'zz-beta']);
  });

  it('finds problems by title', () => {
    resetClientSearchIndex(runtime);
    const hits = searchClient('two sum', { runtime, kinds: ['problem'], limit: 10 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.title.toLowerCase().includes('two') || h.id.includes('two'))).toBe(
      true,
    );
  });

  it('finds glossary terms', () => {
    resetClientSearchIndex(runtime);
    const hits = searchClient('invariant', { runtime, kinds: ['glossary'], limit: 5 });
    expect(hits.some((h) => h.title.toLowerCase().includes('invariant'))).toBe(true);
  });

  it('recovers near-miss typo queries via MiniSearch fuzzy fallback without displacing exact matches', () => {
    resetClientSearchIndex(runtime);
    const typoHits = searchClient('invriant', { runtime, kinds: ['glossary'], limit: 5 });
    expect(typoHits.some((h) => h.title.toLowerCase().includes('invariant'))).toBe(true);

    const exactFirst = searchClient('two sum', { runtime, kinds: ['problem'], limit: 5 });
    expect(exactFirst[0]?.score).toBeGreaterThanOrEqual(1);

    const extra: SearchDocument[] = [
      { kind: 'action', id: 'act-dij', title: 'Dijkstra Shortest Path' },
    ];
    const extraTypo = searchClient('dijstra', { runtime, kinds: ['action'], extra, limit: 5 });
    expect(extraTypo.map((h) => h.id)).toContain('act-dij');
  });

  it('indexes tech skills the knowledge base hydrates after the index was built', () => {
    resetClientSearchIndex(runtime);
    const template = TECH_SKILLS[0]!;
    try {
      // The index is built and cached from the authored skills alone, as on a cold open.
      expect(searchClient('Zzbrandnew', { runtime, kinds: ['skill'] })).toEqual([]);
      expect(searchClient('zzrenamed', { runtime, kinds: ['skill'] })).toEqual([]);

      // /learn/tech then swaps in the API payload: a new skill and an edited alias.
      setLiveTechSkills(
        {
          skills: [
            { ...template, id: 'zz-brand-new-skill', name: 'Zzbrandnew Skill', aliases: [] },
            { ...template, aliases: ['zzrenamed'] },
          ],
          categories: [],
        },
        runtime,
      );

      expect(
        searchClient('Zzbrandnew', { runtime, kinds: ['skill'] }).map((hit) => hit.id),
      ).toEqual(['zz-brand-new-skill']);
      expect(searchClient('zzrenamed', { runtime, kinds: ['skill'] }).map((hit) => hit.id)).toEqual(
        [template.id],
      );
    } finally {
      setLiveTechSkills(null, runtime);
    }
  });
});

describe('mergeSearchSections', () => {
  it('places direct course results before lessons', () => {
    const sections = mergeSearchSections(
      [
        { kind: 'problem', id: 'go-tiny-variables', title: 'Variables', score: 8 },
        { kind: 'course', id: 'golang-tiny', title: 'GoLang Tiny', score: 12 },
      ],
      [],
      { query: 'golang tiny' },
    );

    expect(sections.map((section) => section.id)).toEqual(['courses', 'problems']);
  });

  it('groups by kind with stable section order', () => {
    const client: SearchHit[] = [
      { kind: 'problem', id: 'a', title: 'A', score: 2 },
      { kind: 'glossary', id: 'g', title: 'G', score: 1 },
      { kind: 'action', id: 'mode:play', title: 'Mode: Play', score: 3 },
    ];
    const server: SearchHit[] = [{ kind: 'plan', id: 'p1', title: 'Comcast', score: 0.9 }];
    const sections = mergeSearchSections(client, server, { query: 'co' });
    expect(sections.map((s) => s.id)).toEqual(['problems', 'glossary', 'plans', 'actions']);
  });

  it('orders equal scores by title inside a section', () => {
    const sections = mergeSearchSections(
      [
        { kind: 'problem', id: 'b', title: 'Beta', score: 1 },
        { kind: 'problem', id: 'a', title: 'alpha', score: 1 },
        { kind: 'problem', id: 'c', title: 'Aardvark', score: 2 },
      ],
      [],
      { query: 'x' },
    );
    expect(flattenSearchSections(sections).map((h) => h.id)).toEqual(['c', 'a', 'b']);
  });

  it('flattens for keyboard selection', () => {
    const sections = mergeSearchSections(
      [{ kind: 'problem', id: 'a', title: 'A', score: 1 }],
      [{ kind: 'plan', id: 'p', title: 'P', score: 1 }],
      { query: 'x' },
    );
    expect(flattenSearchSections(sections).map((h) => h.id)).toEqual(['a', 'p']);
  });

  it('groups unified enterprise hits across Learn, Jobs, Knowledge, and ERP workspaces', () => {
    const client: SearchHit[] = [
      { kind: 'problem', id: 'two-sum', title: 'Two Sum', score: 10 },
      { kind: 'action', id: 'mode:play', title: 'Mode: Play', score: 4 },
    ];
    const server: SearchHit[] = [
      { kind: 'plan', id: 'p1', title: 'Comcast', score: 0.8 },
      { kind: 'resume', id: 'r1', title: 'My Resume', href: '/jobs/resumes/r1', score: 0.5 },
      { kind: 'article', id: 'a1', title: 'Caching Guide', href: '/articles/caching', score: 0.7 },
      {
        kind: 'erp_customer',
        id: 'c1',
        title: 'Acme Client',
        tenantName: 'Acme Corp',
        href: '/erp/crm/customers/c1',
        score: 0.9,
      },
    ];
    const sections = mergeSearchSections(client, server, { query: 'c' });
    expect(sections.map((s) => s.id)).toEqual([
      'problems',
      'plans',
      'jobs',
      'knowledge',
      'erp',
      'actions',
    ]);
    expect(flattenSearchSections(sections).map((h) => h.id)).toEqual([
      'two-sum',
      'p1',
      'r1',
      'a1',
      'c1',
      'mode:play',
    ]);
  });
});

describe('matchesSearchFields', () => {
  it('matches every term across fields, substring or compacted', () => {
    expect(matchesSearchFields('two sum', 'Two Sum', 'Easy')).toBe(true);
    expect(matchesSearchFields('twosum', 'Two Sum')).toBe(true);
    expect(matchesSearchFields('two tree', 'Two Sum', 'Easy')).toBe(false);
    expect(matchesSearchFields('   ', 'anything')).toBe(true);
  });

  it('keeps answering the right query when the query changes between calls', () => {
    expect(matchesSearchFields('sum', 'Two Sum')).toBe(true);
    expect(matchesSearchFields('sum', 'Binary Tree')).toBe(false);
    expect(matchesSearchFields('tree', 'Binary Tree')).toBe(true);
    expect(matchesSearchFields('tree', 'Two Sum')).toBe(false);
    expect(matchesSearchFields('sum', 'Two Sum')).toBe(true);
  });
});
