/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import {
  applyServerArticleStatuses,
  applyServerArticlesHydration,
  articleBody,
  createDefaultSceneStop,
  createStarterArticleDraft,
  deleteCustomArticle,
  docToEditorJson,
  dropPublishedArticlesMissingFromServer,
  editorJsonToDoc,
  evaluateArticleContract,
  exportArticleCatalogJson,
  exportArticleMarkdown,
  extractScenesFromBlocks,
  getArticleStagedNote,
  getArticleStatus,
  getCustomArticle,
  htmlToSpans,
  importArticleMarkdown,
  isArticleStaged,
  keepRoomsInDoc,
  listCustomArticles,
  listStagedArticleSlugs,
  localArticleSaveCount,
  markArticleUploaded,
  saveCustomArticle,
  setArticleStagedNote,
  setArticleStatus,
  slugifyArticleSlug,
  spansToHtml,
  spansToMarkdown,
  toggleArticleStaged,
  uniqueArticleSlug,
  upgradeArticle,
} from './articleDrafts';
import { ARTICLE_BLOCK, articleBlocksToDoc, docToArticleBlocks } from './articleDocFormat';
import {
  allArticlesWithCustom,
  allStudioArticlesWithCompanions,
  articleFor,
  cleanLibraryView,
  loadArticle,
} from './catalog';
import { STUDIO_COMPANION_ARTICLES } from './companionArticles';
import type { ArticleBlock } from './types';

beforeEach(() => {
  window.localStorage.clear();
});

describe('articleDrafts BlockEditor adapter and persistence', () => {
  it('round-trips inline spans through HTML and Markdown', () => {
    const spans = htmlToSpans(
      'Plain <strong>bold</strong> <em>italic</em> <code>code()</code> and <a href="https://example.com">link</a>',
    );
    expect(spans).toEqual([
      { kind: 'text', text: 'Plain ' },
      { kind: 'strong', text: 'bold' },
      { kind: 'text', text: ' ' },
      { kind: 'em', text: 'italic' },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'code()' },
      { kind: 'text', text: ' and ' },
      { kind: 'link', text: 'link', href: 'https://example.com' },
    ]);

    const html = spansToHtml(spans);
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<a href="https://example.com">link</a>');

    const md = spansToMarkdown(spans);
    expect(md).toContain('**bold**');
    expect(md).toContain('[link](https://example.com)');
  });

  it('turns a typed body into one block document and reads it back unchanged', () => {
    const scene = createDefaultSceneStop(1, 'Why the road sticks');
    const blocks: ArticleBlock[] = [
      {
        kind: 'callout',
        tone: 'key',
        title: 'The short answer',
        id: 'callout-key-1',
        paragraphs: [[{ kind: 'text', text: 'Spatial cues give ideas a place.' }]],
        items: [],
      },
      {
        kind: 'heading',
        level: 2,
        text: 'Why the road sticks',
        id: 'why-the-road-sticks',
      },
      scene,
      {
        kind: 'paragraph',
        spans: [
          { kind: 'text', text: 'Every landmark acts as a ' },
          { kind: 'strong', text: 'retrieval hook' },
          { kind: 'text', text: '.' },
        ],
      },
      {
        kind: 'list',
        ordered: false,
        items: [
          [{ kind: 'text', text: 'First stop at the gate' }],
          [{ kind: 'text', text: 'Second stop in the courtyard' }],
        ],
      },
      {
        kind: 'quote',
        spans: [{ kind: 'text', text: 'Order in space becomes order in thought.' }],
      },
      {
        kind: 'figure',
        src: '/articles/covers/why-you-remember-the-road.webp',
        alt: 'Road diagram',
        caption: 'Figure 1: Spatial cue map',
      },
      {
        kind: 'divider',
      },
    ];

    const doc = articleBlocksToDoc(blocks, ['Roediger & Karpicke (2006).']);
    // Rooms, callouts and sources are blocks in the same document, in reading order.
    expect(doc.blocks.map((block) => block.type)).toEqual([
      ARTICLE_BLOCK.HOUSE_CALLOUT,
      ARTICLE_BLOCK.HEADING_2,
      ARTICLE_BLOCK.SCENE,
      ARTICLE_BLOCK.PARAGRAPH,
      ARTICLE_BLOCK.BULLET_LIST,
      ARTICLE_BLOCK.BULLET_LIST,
      ARTICLE_BLOCK.QUOTE,
      ARTICLE_BLOCK.IMAGE,
      ARTICLE_BLOCK.DIVIDER,
      ARTICLE_BLOCK.SOURCES,
    ]);
    const roundTripped = editorJsonToDoc(docToEditorJson(doc));
    const compiled = docToArticleBlocks(roundTripped);
    expect(compiled.blocks).toEqual(blocks);
    expect(compiled.sources).toEqual([[{ kind: 'text', text: 'Roediger & Karpicke (2006).' }]]);
    const roundTrippedBlocks = compiled.blocks;

    expect(roundTrippedBlocks.some((b) => b.kind === 'callout' && b.tone === 'key')).toBe(true);
    expect(
      roundTrippedBlocks.some(
        (b) => b.kind === 'heading' && b.level === 2 && b.id === 'why-the-road-sticks',
      ),
    ).toBe(true);
    expect(
      roundTrippedBlocks.some((b) => b.kind === 'scene' && b.sectionId === 'why-the-road-sticks'),
    ).toBe(true);
    expect(roundTrippedBlocks.some((b) => b.kind === 'list' && b.items.length === 2)).toBe(true);
    expect(roundTrippedBlocks.some((b) => b.kind === 'quote')).toBe(true);
    expect(
      roundTrippedBlocks.some(
        (b) => b.kind === 'figure' && b.caption === 'Figure 1: Spatial cue map',
      ),
    ).toBe(true);
    expect(roundTrippedBlocks.some((b) => b.kind === 'divider')).toBe(true);
  });

  it('exports valid front-matter Markdown and catalog JSON bundle', () => {
    const draft = createStarterArticleDraft({
      title: 'Spatial Hooks in Practice',
      slug: 'spatial-hooks-in-practice',
    });
    const md = exportArticleMarkdown(draft);
    expect(md).toContain("title: 'Spatial Hooks in Practice'");
    expect(md).toContain('slug: spatial-hooks-in-practice');
    expect(md).toContain(':::callout{tone="key"');
    expect(md).toContain('### Sources');
    expect(md).toContain('- Roediger, H. L., & Karpicke, J. D.');

    const imported = importArticleMarkdown(md);
    expect(imported.title).toBe('Spatial Hooks in Practice');
    expect(imported.slug).toBe('spatial-hooks-in-practice');
    expect(imported.sectionHeadings).toEqual(['The core mechanism']);
    const importedTypes = imported.doc.blocks.map((block) => block.type);
    expect(importedTypes).toContain(ARTICLE_BLOCK.HOUSE_CALLOUT);
    expect(importedTypes.at(-1)).toBe(ARTICLE_BLOCK.SOURCES);
    expect(articleBody({ doc: imported.doc }).sources[0]?.[0]?.text).toContain(
      'Roediger, H. L., & Karpicke, J. D.',
    );

    const json = JSON.parse(exportArticleCatalogJson(draft)) as {
      article: { slug: string };
      arcEntry: Record<string, unknown>;
      visualsEntry: Record<string, unknown>;
    };
    expect(json.article.slug).toBe('spatial-hooks-in-practice');
    expect(json.arcEntry['spatial-hooks-in-practice']).toBeTruthy();
    expect(json.visualsEntry['spatial-hooks-in-practice']).toBeTruthy();
  });

  it('evaluates AUTHORING.md contract rules (3-8 stops, lead continuity, causal interaction, sources)', () => {
    const oneStopDraft = createStarterArticleDraft();
    const initialReport = evaluateArticleContract(oneStopDraft);
    expect(initialReport.passed).toBe(false);
    expect(initialReport.checks.find((c) => c.id === 'stops')?.ok).toBe(false);

    const stop1 = createDefaultSceneStop(1, 'Stop 1');
    const stop2 = createDefaultSceneStop(2, 'Stop 2');
    const stop3 = createDefaultSceneStop(3, 'Stop 3');
    const compliantDraft = createStarterArticleDraft({
      doc: articleBlocksToDoc(
        [
          { kind: 'heading', level: 2, text: 'Stop 1', id: 'stop-1' },
          stop1,
          { kind: 'heading', level: 2, text: 'Stop 2', id: 'stop-2' },
          stop2,
          { kind: 'heading', level: 2, text: 'Stop 3', id: 'stop-3' },
          stop3,
        ],
        ['Roediger & Karpicke (2006).'],
      ),
    });
    const compliantReport = evaluateArticleContract(compliantDraft);
    expect(compliantReport.passed).toBe(true);
  });

  it('persists custom articles and exposes them in catalog lookups', async () => {
    const draft = createStarterArticleDraft({
      title: 'Custom Palace Blueprint',
      slug: 'custom-palace-blueprint',
    });
    saveCustomArticle(draft);
    expect(listCustomArticles()).toHaveLength(1);
    expect(getCustomArticle('custom-palace-blueprint')?.title).toBe('Custom Palace Blueprint');
    expect(articleFor('custom-palace-blueprint')?.title).toBe('Custom Palace Blueprint');
    expect((await loadArticle('custom-palace-blueprint'))?.title).toBe('Custom Palace Blueprint');
    expect(
      allArticlesWithCustom().some((article) => article.slug === 'custom-palace-blueprint'),
    ).toBe(true);

    deleteCustomArticle('custom-palace-blueprint');
    expect(listCustomArticles()).toHaveLength(0);
  });

  it('validates all 4 algorithm companion articles against AUTHORING.md contract and resolves them in catalog', async () => {
    expect(STUDIO_COMPANION_ARTICLES).toHaveLength(4);
    expect(allStudioArticlesWithCompanions().length).toBeGreaterThanOrEqual(21);

    for (const comp of STUDIO_COMPANION_ARTICLES) {
      const report = evaluateArticleContract(comp);
      expect(report.passed).toBe(true);
      expect(articleFor(comp.slug)?.title).toBe(comp.title);
      const loaded = await loadArticle(comp.slug);
      expect(loaded?.slug).toBe(comp.slug);
      expect(
        loaded ? extractScenesFromBlocks(articleBody(loaded).blocks).length : 0,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('persists Current / Staged article focus state and working notes', () => {
    expect(isArticleStaged('why-you-remember-the-road')).toBe(true);
    expect(isArticleStaged('two-sum-complement-lens')).toBe(true);
    expect(listStagedArticleSlugs()).toContain('two-sum-complement-lens');

    const next = toggleArticleStaged('bfs-wavefront-invariant', 'Checking FIFO ring stop 2');
    expect(next).toBe(true);
    expect(isArticleStaged('bfs-wavefront-invariant')).toBe(true);
    expect(getArticleStagedNote('bfs-wavefront-invariant')).toBe('Checking FIFO ring stop 2');

    setArticleStagedNote('bfs-wavefront-invariant', 'Updated FIFO ring note');
    expect(getArticleStagedNote('bfs-wavefront-invariant')).toBe('Updated FIFO ring note');

    const unstaged = toggleArticleStaged('bfs-wavefront-invariant');
    expect(unstaged).toBe(false);
    expect(isArticleStaged('bfs-wavefront-invariant')).toBe(false);
  });

  it('keeps a published section anchor when its heading is reworded, and numbers rooms in order', () => {
    const scene1 = createDefaultSceneStop(1, 'First stop');
    const blocks: ArticleBlock[] = [
      { kind: 'heading', level: 2, text: 'First stop', id: 'first-stop' },
      scene1,
      { kind: 'heading', level: 2, text: 'Second stop', id: 'second-stop' },
    ];
    const doc = articleBlocksToDoc(blocks);
    const renamed = editorJsonToDoc(
      JSON.stringify(
        doc.blocks.map((block, index) =>
          index === 0 ? { ...block, content: 'Renamed first stop' } : block,
        ),
      ),
    );
    const compiled = docToArticleBlocks(renamed).blocks;
    expect(compiled.filter((b) => b.kind === 'scene')).toHaveLength(1);
    const first = compiled[0];
    expect(first?.kind === 'heading' ? [first.text, first.id] : []).toEqual([
      'Renamed first stop',
      'first-stop',
    ]);
    // A heading typed fresh in the editor takes its anchor from its text.
    const typed = editorJsonToDoc(
      JSON.stringify([{ id: 'x', type: 'heading-2', content: 'A brand new section' }]),
    );
    const heading = docToArticleBlocks(typed).blocks[0];
    expect(heading?.kind === 'heading' ? heading.id : '').toBe('a-brand-new-section');
  });

  it('gives a copied or newly inserted room a stop number no other room holds', () => {
    const doc = articleBlocksToDoc([
      createDefaultSceneStop(1, 'One'),
      createDefaultSceneStop(2, 'Two'),
      createDefaultSceneStop(3, 'Three'),
    ]);
    const [first, ...rest] = doc.blocks;
    // A duplicate drops its stop (articleBlockPlugins duplicateProps) and lands right after the original.
    const { stop: _stop, locus: _locus, ...copiedProps } = first!.props ?? {};
    const copy = { ...first!, id: 'copy', props: copiedProps };
    const fresh = { ...first!, id: 'fresh', props: { room: 'New room' } };
    const stops = docToArticleBlocks({ ...doc, blocks: [fresh, first!, copy, ...rest] })
      .blocks.filter((block) => block.kind === 'scene')
      .map((block) => (block.kind === 'scene' ? block.stop : 0));
    expect(new Set(stops).size).toBe(stops.length);
    expect(stops).toEqual([4, 1, 5, 2, 3]);
  });

  it('keeps a custom article the server took after a full list was asked for', () => {
    const requestedAt = Date.now();
    saveCustomArticle(createStarterArticleDraft({ slug: 'taken-late', title: 'Taken late' }), {
      create: true,
    });
    // The studio's resend landed while the list was on its way.
    markArticleUploaded('taken-late');
    const other = { slug: 'other-article', status: 'published', updatedAt: '2026-11-01T00:00:00Z' };
    applyServerArticlesHydration([other], { authoritative: true, requestedAt });
    expect(getCustomArticle('taken-late')).not.toBeNull();
    dropPublishedArticlesMissingFromServer(['other-article'], {}, requestedAt);
    expect(getCustomArticle('taken-late')).not.toBeNull();

    // A list asked for after the server took it is the truth: it was deleted since.
    applyServerArticlesHydration([other], { authoritative: true, requestedAt: Date.now() + 1 });
    expect(getCustomArticle('taken-late')).toBeNull();
  });

  it('ignores a server row older than the copy a save already stored', () => {
    const newer = createStarterArticleDraft({ slug: 'race-save', title: 'Newer body' });
    applyServerArticlesHydration([
      { slug: 'race-save', status: 'review', updatedAt: '2026-11-02T00:00:00Z', article: newer },
    ]);
    const older = createStarterArticleDraft({ slug: 'race-save', title: 'Older body' });
    applyServerArticlesHydration(
      [{ slug: 'race-save', status: 'review', updatedAt: '2026-11-01T00:00:00Z', article: older }],
      { authoritative: true },
    );
    expect(getCustomArticle('race-save')?.title).toBe('Newer body');
  });

  it('upgrades articles saved in the old typed shape to block documents', () => {
    const draft = createStarterArticleDraft({ slug: 'legacy-shape', title: 'Legacy shape' });
    const { doc: _doc, ...meta } = draft;
    const legacy = {
      ...meta,
      blocks: articleBody(draft).blocks,
      sources: ['Plain string citation.'],
    };
    const upgraded = upgradeArticle(legacy);
    expect(upgraded?.doc.format).toBe('linear-blocks');
    expect(upgraded && 'blocks' in upgraded).toBe(false);
    expect(upgraded ? articleBody(upgraded).blocks : []).toEqual(articleBody(draft).blocks);
    expect(upgraded ? articleBody(upgraded).sources : []).toEqual([
      [{ kind: 'text', text: 'Plain string citation.' }],
    ]);

    // A legacy draft in browser storage loads as a block document too.
    window.localStorage.setItem('article-studio:custom-articles:v1', JSON.stringify([legacy]));
    expect(getCustomArticle('legacy-shape')?.doc.format).toBe('linear-blocks');
  });

  it('escapes Markdown syntax in text and fences multi-line code, so both survive a round trip', () => {
    const draft = createStarterArticleDraft();
    const paragraph = (id: string, content: string) => ({ id, type: 'paragraph', content });
    const article = {
      ...draft,
      doc: {
        format: 'linear-blocks' as const,
        version: 1 as const,
        blocks: [
          paragraph('a', '2 * 3 * 4 and snake_case [1]'),
          paragraph('b', '- not a list'),
          paragraph('c', '## not a heading'),
          paragraph('d', '1. not numbered, <strong>a*b</strong>'),
          { id: 'e', type: 'code', content: 'if (a &lt; b) {\n  go();\n}' },
        ],
      },
    };
    const md = exportArticleMarkdown(article);
    expect(md).toContain('```\nif (a < b) {\n  go();\n}\n```');
    const blocks = docToArticleBlocks(importArticleMarkdown(md).doc).blocks;
    expect(blocks).toEqual([
      { kind: 'paragraph', spans: [{ kind: 'text', text: '2 * 3 * 4 and snake_case [1]' }] },
      { kind: 'paragraph', spans: [{ kind: 'text', text: '- not a list' }] },
      { kind: 'paragraph', spans: [{ kind: 'text', text: '## not a heading' }] },
      {
        kind: 'paragraph',
        spans: [
          { kind: 'text', text: '1. not numbered, ' },
          { kind: 'strong', text: 'a*b' },
        ],
      },
      { kind: 'paragraph', spans: [{ kind: 'code', text: 'if (a < b) {\n  go();\n}' }] },
    ]);
  });

  it('keeps authored rooms when Markdown replaces the prose', () => {
    const draft = createStarterArticleDraft();
    const rooms = draft.doc.blocks.filter((block) => block.type === ARTICLE_BLOCK.SCENE);
    const imported = importArticleMarkdown('## The core mechanism\n\nNew prose.\n');
    const merged = keepRoomsInDoc(imported.doc, rooms);
    expect(merged.blocks.map((block) => block.type)).toEqual([
      ARTICLE_BLOCK.HEADING_2,
      ARTICLE_BLOCK.SCENE,
      ARTICLE_BLOCK.PARAGRAPH,
    ]);
  });

  it('excludes draft custom articles from public catalog helpers and preserves custom categories in cleanLibraryView', () => {
    const draftArticle = {
      ...createStarterArticleDraft({
        title: 'Unpublished Draft',
        slug: 'unpublished-draft',
        category: 'Custom Systems',
        tags: ['custom-tag'],
      }),
      status: 'draft' as const,
    };
    const publishedCustom = {
      ...createStarterArticleDraft({
        title: 'Published Custom',
        slug: 'published-custom',
        category: 'Custom Systems',
        tags: ['custom-tag'],
      }),
      status: 'published' as const,
    };
    saveCustomArticle(draftArticle);
    setArticleStatus('unpublished-draft', 'unpublished');
    saveCustomArticle(publishedCustom);

    const publicSlugs = allArticlesWithCustom().map((a) => a.slug);
    expect(publicSlugs).not.toContain('unpublished-draft');
    expect(publicSlugs).toContain('published-custom');

    const view = cleanLibraryView({
      category: 'Custom Systems',
      tag: 'custom-tag',
      seriesId: null,
      query: '',
    });
    expect(view.category).toBe('Custom Systems');
    expect(view.tag).toBe('custom-tag');
  });

  it('keeps a draft the server has not taken through an authoritative library load', () => {
    const local = saveCustomArticle(
      createStarterArticleDraft({ slug: 'offline-draft', title: 'Written offline' }),
      { create: true },
    );
    const server = { ...local, title: 'Older server copy' };
    applyServerArticlesHydration([{ slug: 'offline-draft', status: 'review', article: server }], {
      authoritative: true,
    });
    applyServerArticlesHydration([{ slug: 'someone-else', status: 'review' }], {
      authoritative: true,
    });
    expect(getCustomArticle('offline-draft')?.title).toBe('Written offline');

    // Once the server has taken it, an empty catalog also prunes it.
    markArticleUploaded('offline-draft');
    applyServerArticlesHydration([], {
      authoritative: true,
    });
    expect(getCustomArticle('offline-draft')).toBeNull();
  });

  it('never reads an unknown or missing status of a new draft as published', () => {
    applyServerArticleStatuses({ 'typo-status': 'Unpublish' });
    expect(getArticleStatus('typo-status')).toBe('review');

    saveCustomArticle(createStarterArticleDraft({ slug: 'brand-new', title: 'Brand new' }), {
      create: true,
    });
    expect(getArticleStatus('brand-new')).toBe('review');
    expect(allArticlesWithCustom().some((article) => article.slug === 'brand-new')).toBe(false);
    // A bundled article with no studio row is still live.
    expect(getArticleStatus('why-you-remember-the-road')).toBe('published');
  });

  it('suffixes a slug until no known article holds it', () => {
    const taken = new Set(['two-sum', 'two-sum-2']);
    expect(uniqueArticleSlug('two-sum', (slug) => taken.has(slug))).toBe('two-sum-3');
    expect(uniqueArticleSlug('fresh', (slug) => taken.has(slug))).toBe('fresh');
  });

  it('slugs a title in any script, and falls back only when no letter is left', () => {
    expect(slugifyArticleSlug('Why You Remember the Road')).toBe('why-you-remember-the-road');
    expect(slugifyArticleSlug('記憶の宮殿')).toBe('記憶の宮殿');
    expect(slugifyArticleSlug('Ω!')).toBe('ω');
    expect(slugifyArticleSlug('Café — près')).toBe('café-près');
    expect(slugifyArticleSlug('!!!', 'article-x1')).toBe('article-x1');
    // A saved article keeps its letters instead of collapsing to a shared slug.
    expect(
      saveCustomArticle(createStarterArticleDraft({ slug: '', title: '記憶の宮殿' })).slug,
    ).toBe('記憶の宮殿');
  });

  it('drops a reader copy the server deleted, and keeps drafts and pending saves', () => {
    for (const slug of ['deleted-live', 'still-live', 'moved-to-review', 'local-review']) {
      saveCustomArticle(createStarterArticleDraft({ slug, title: slug }));
      markArticleUploaded(slug);
    }
    saveCustomArticle(createStarterArticleDraft({ slug: 'pending-save', title: 'Pending' }), {
      create: true,
    });
    setArticleStatus('deleted-live', 'published');
    setArticleStatus('still-live', 'published');
    setArticleStatus('moved-to-review', 'published');
    setArticleStatus('local-review', 'review');

    dropPublishedArticlesMissingFromServer(['still-live'], {
      'still-live': 'published',
      'moved-to-review': 'review',
    });

    expect(getCustomArticle('deleted-live')).toBeNull();
    for (const slug of ['still-live', 'moved-to-review', 'local-review', 'pending-save']) {
      expect(getCustomArticle(slug)).not.toBeNull();
    }
  });
});

describe('article studio storage reads', () => {
  it('reads each key once per task however often the catalog is rebuilt', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'read-once', title: 'Read once' }), {
      create: true,
    });
    await Promise.resolve();
    const getItem = vi.spyOn(window.localStorage, 'getItem');
    try {
      for (let i = 0; i < 5; i += 1) {
        allArticlesWithCustom();
        getArticleStatus('read-once');
      }
      const reads = (key: string) => getItem.mock.calls.filter(([k]) => k === key).length;
      expect(reads('article-studio:custom-articles:v1')).toBe(1);
      expect(reads('article-studio:status-by-slug:v1')).toBeLessThanOrEqual(1);
      expect(reads('article-studio:pending-uploads:v1')).toBeLessThanOrEqual(1);

      await Promise.resolve();
      window.localStorage.removeItem('article-studio:custom-articles:v1');
      expect(getCustomArticle('read-once')).toBeNull();
    } finally {
      getItem.mockRestore();
    }
  });

  it('sees its own write within the same task', () => {
    expect(getCustomArticle('same-task')).toBeNull();
    saveCustomArticle(createStarterArticleDraft({ slug: 'same-task', title: 'Same task' }));
    expect(getCustomArticle('same-task')?.title).toBe('Same task');
    setArticleStatus('same-task', 'published');
    expect(getArticleStatus('same-task')).toBe('published');
  });

  it("forgets the departed account's drafts and upload bookkeeping (F039)", () => {
    publishAccountSession({ id: 'acct-a', anonymous: false });
    try {
      saveCustomArticle(createStarterArticleDraft({ slug: 'acct-a-only', title: 'Secret A' }), {
        create: true,
      });
      setArticleStatus('acct-a-only', 'unpublished', 'private note');
      expect(getCustomArticle('acct-a-only')?.title).toBe('Secret A');
      expect(localArticleSaveCount('acct-a-only')).toBe(1);

      // Sign-out sweeps storage within the same task the reads were memoized in.
      publishAccountSession({ id: null, anonymous: false });
      window.localStorage.clear();
      expect(getCustomArticle('acct-a-only')).toBeNull();
      expect(getArticleStatus('acct-a-only')).toBe('published');
      expect(localArticleSaveCount('acct-a-only')).toBe(0);
    } finally {
      resetAccountSessionForTests();
    }
  });

  it('restricts htmlToSpans <a href> to safe http/https/mailto/relative schemes (F128)', () => {
    const spans = htmlToSpans(
      '<a href="https://example.com/a">ok</a> ' +
        '<a href="mailto:hi@example.com">mail</a> ' +
        '<a href="#sec">hash</a> ' +
        '<a href="/articles/two-sum">rel</a> ' +
        '<a href="javascript:alert(1)">js</a> ' +
        '<a href="&#106;avascript:alert(2)">ent</a> ' +
        '<a href="data:text/html,<script>alert(1)</script>">data</a> ' +
        '<a href="file:///etc/passwd">file</a> ' +
        '<a href="tel:+15551234567">tel</a> ' +
        '<a href="sms:+15551234567">sms</a> ' +
        '<a href="//evil.example/x">proto-rel</a>',
    );
    const links = spans.filter((s) => s.kind === 'link');
    expect(links).toEqual([
      { kind: 'link', text: 'ok', href: 'https://example.com/a' },
      { kind: 'link', text: 'mail', href: 'mailto:hi@example.com' },
      { kind: 'link', text: 'hash', href: '#sec' },
      { kind: 'link', text: 'rel', href: '/articles/two-sum' },
    ]);
    // Rejected links keep their readable text as plain text spans.
    const plain = spans
      .filter((s) => s.kind === 'text')
      .map((s) => s.text)
      .join('');
    expect(plain).toContain('js');
    expect(plain).toContain('ent');
    expect(plain).toContain('data');
    expect(plain).toContain('file');
    expect(plain).toContain('tel');
    expect(plain).toContain('sms');
    expect(plain).toContain('proto-rel');
  });
});
