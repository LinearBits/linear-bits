import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ALL_ARTICLES,
  ARTICLES_BY_DATE,
  ARTICLE_SERIES,
  formatArticleDate,
  formatArticleMonth,
  groupArticlesByMonth,
  loadArticle,
} from './catalog';
import { ARTICLE_BLOCK, docSimulators, isArticleDoc } from './articleDocFormat';
import { articleBody, exportArticleMarkdown, importArticleMarkdown } from './articleSerialization';
import {
  deleteMemberCreativeDocument,
  loadMemberCreativeDocuments,
} from './memberCreativeDocuments';
import { STUDIO_COMPANION_ARTICLES } from './companionArticles';
import { SIMULATOR_STACK, getSimulatorSpec, searchSimulators } from './simulatorStack';

const publicRoot = fileURLToPath(new URL('../../../../public/', import.meta.url));

describe('migrated article catalog', () => {
  it('keeps each authored article, its body, sources, and local art available', async () => {
    expect(ARTICLE_SERIES).toHaveLength(4);
    expect(ALL_ARTICLES).toHaveLength(18);
    expect(new Set(ALL_ARTICLES.map((article) => article.slug)).size).toBe(ALL_ARTICLES.length);
    let roomCount = 0;

    for (const summary of ALL_ARTICLES) {
      const article = await loadArticle(summary.slug);
      expect(article && isArticleDoc(article.doc), summary.slug).toBe(true);
      const body = article ? articleBody(article) : { blocks: [], sources: [] };
      expect(body.blocks.length, summary.slug).toBeGreaterThan(0);
      expect(body.sources.length, summary.slug).toBeGreaterThan(0);
      expect(summary.question.length, summary.slug).toBeGreaterThan(40);
      expect(summary.bigIdea.length, summary.slug).toBeGreaterThan(40);
      expect(existsSync(`${publicRoot}${summary.hero.src.slice(1)}`), summary.hero.src).toBe(true);
      expect(existsSync(`${publicRoot}${summary.cover.src.slice(1)}`), summary.cover.src).toBe(
        true,
      );
      expect(existsSync(`${publicRoot}${summary.highlight.src.slice(1)}`)).toBe(true);
      expect(summary.highlight.alt, summary.slug).toMatch(/^.+: (?:Tya|Leo|Ness|Link|Bruno) \S/);
      const blocks = body.blocks;
      const scenes = blocks.filter((block) => block.kind === 'scene');
      roomCount += scenes.length;
      expect(scenes).toHaveLength(summary.sceneCount);
      expect(scenes.some((scene) => scene.art === summary.highlight.src)).toBe(true);
      expect(
        scenes.some((scene) => scene.supportCast && scene.interaction),
        summary.slug,
      ).toBe(true);
      expect(
        scenes.filter(
          (scene) => scene.cast === summary.cover.lead || scene.supportCast === summary.cover.lead,
        ).length,
        summary.slug,
      ).toBeGreaterThan(scenes.length / 2);
      expect(scenes.every((scene) => scene.art !== summary.cover.src)).toBe(true);
      expect(new Set([summary.cover.lead, ...summary.cover.support]).size).toBe(3);
      expect(summary.cover.glimpses.length).toBeGreaterThanOrEqual(2);
      expect(summary.cover.glimpses.every((stop) => stop <= scenes.length)).toBe(true);
      expect(new Set(scenes.map((scene) => scene.connection)).size).toBe(scenes.length);
      for (const [index, block] of blocks.entries()) {
        if (block.kind === 'heading' && block.level === 2) {
          const next = blocks[index + 1];
          expect(next?.kind, `${summary.slug}: ${block.text}`).toBe('scene');
          if (next?.kind === 'scene') expect(next.sectionId).toBe(block.id);
        }
        if (block.kind === 'scene') {
          expect(block.beat.length).toBeGreaterThan(2);
          expect(block.connection.length).toBeGreaterThan(40);
        }
        if (block.kind === 'figure' || block.kind === 'scene') {
          const src = block.kind === 'figure' ? block.src : block.art;
          expect(existsSync(`${publicRoot}${src.slice(1)}`), src).toBe(true);
        }
      }
    }
    expect(roomCount).toBe(97);
  });

  it('ships every article, bundled and companion, as a block-editor document with interactive simulators', async () => {
    const articles = [
      ...(await Promise.all(ALL_ARTICLES.map((summary) => loadArticle(summary.slug)))),
      ...STUDIO_COMPANION_ARTICLES,
    ];
    expect(articles).toHaveLength(22);
    for (const article of articles) {
      expect(article, 'article loads').toBeTruthy();
      if (!article) continue;
      expect(isArticleDoc(article.doc), article.slug).toBe(true);
      expect('blocks' in article, article.slug).toBe(false);
      const ids = article.doc.blocks.map((block) => block.id);
      expect(new Set(ids).size, `${article.slug} block ids`).toBe(ids.length);
      const types = article.doc.blocks.map((block) => block.type);
      expect(types.filter((type) => type === ARTICLE_BLOCK.SCENE)).toHaveLength(article.sceneCount);
      expect(types.at(-1), `${article.slug} closes on its sources`).toBe(ARTICLE_BLOCK.SOURCES);
      expect(types, article.slug).toContain(ARTICLE_BLOCK.HOUSE_CALLOUT);
      expect(types, `${article.slug} has at least one simulator`).toContain(
        ARTICLE_BLOCK.SIMULATOR,
      );
    }

    const anomaly = await loadArticle('anomaly-detection-mathematics');
    expect(anomaly).toBeTruthy();
    expect(docSimulators(anomaly!.doc).map((sim) => sim.simulatorId)).toEqual([
      'z-score-univariate',
      'mahalanobis-distance',
      'autoencoder-reconstruction',
      'isolation-forest',
      'anomaly-thresholding',
    ]);
  });

  it('provides a complete 26-simulator stack and round-trips :::simulator blocks in Markdown', async () => {
    expect(SIMULATOR_STACK).toHaveLength(26);
    expect(new Set(SIMULATOR_STACK.map((sim) => sim.id)).size).toBe(26);
    expect(searchSimulators('Mahalanobis')[0]?.id).toBe('mahalanobis-distance');
    expect(getSimulatorSpec('isolation-forest').formula).toContain('2^(−E[h(x)] / c(n))');

    const anomaly = await loadArticle('anomaly-detection-mathematics');
    expect(anomaly).toBeTruthy();
    const md = exportArticleMarkdown(anomaly!);
    expect(md).toContain(':::simulator{id="z-score-univariate"');
    expect(md).toContain(':::simulator{id="mahalanobis-distance"');
    const reimported = importArticleMarkdown(md);
    expect(docSimulators(reimported.doc).map((sim) => sim.simulatorId)).toEqual([
      'z-score-univariate',
      'mahalanobis-distance',
      'autoencoder-reconstruction',
      'isolation-forest',
      'anomaly-thresholding',
    ]);
  });
});

describe('month grouping for the newest-first stream', () => {
  it('formats a date as its month heading in the reader locale', () => {
    const day = new Date('2026-09-08T00:00:00Z');
    const inLocale = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(day);
    expect(formatArticleMonth('2026-09-08')).toBe(inLocale({ month: 'long', year: 'numeric' }));
    expect(formatArticleDate('2026-09-08')).toBe(
      inLocale({ day: 'numeric', month: 'long', year: 'numeric' }),
    );
    expect(formatArticleMonth('not-a-date')).toBe('not-a-date');
  });

  it('keeps every article once, in order, under consecutive month headings', () => {
    const groups = groupArticlesByMonth(ARTICLES_BY_DATE);
    expect(groups.flatMap((group) => group.articles.map((article) => article.slug))).toEqual(
      ARTICLES_BY_DATE.map((article) => article.slug),
    );
    expect(new Set(groups.map((group) => group.key)).size).toBe(groups.length);
    for (const group of groups) {
      expect(group.articles.every((article) => article.date.startsWith(group.key))).toBe(true);
    }
    const keys = groups.map((group) => group.key);
    expect([...keys].sort().reverse()).toEqual(keys);
  });
});

describe('markdown fence/directive parsing and revision-0 document deletion', () => {
  it('keeps ## Sources inside code fences as code and round-trips } inside :::simulator attributes', () => {
    const markdown = [
      '# Fence & Braces Essay',
      '',
      '```markdown',
      '## Sources',
      '1. Not a real sources section',
      '```',
      '',
      ':::simulator{id="z-score-univariate" title="Set {x : z > 3}" caption="Adjust threshold for {x : |z| > 3}."}',
      ':::',
      '',
      '## Sources',
      '1. Real Citation (2026).',
    ].join('\n');

    const imported = importArticleMarkdown(markdown);
    const codeBlock = imported.doc.blocks.find((block) => block.type === 'code');
    expect(codeBlock?.content).toContain('## Sources');
    const sim = docSimulators(imported.doc)[0];
    expect(sim).toMatchObject({
      simulatorId: 'z-score-univariate',
      title: 'Set {x : z > 3}',
      caption: 'Adjust threshold for {x : |z| > 3}.',
    });
    const sourcesBlock = imported.doc.blocks.find((block) => block.type === ARTICLE_BLOCK.SOURCES);
    expect(sourcesBlock?.props?.items).toEqual(['Real Citation (2026).']);
  });

  it('round-trips a :::simulator title ending in a backslash without swallowing the caption', async () => {
    const anomaly = await loadArticle('anomaly-detection-mathematics');
    const imported = importArticleMarkdown(
      [
        '# Backslash Essay',
        '',
        ':::simulator{id="z-score-univariate" title="Path C:\\\\" caption="Say \\"hi\\""}',
        ':::',
      ].join('\n'),
    );
    expect(docSimulators(imported.doc)[0]).toMatchObject({
      title: 'Path C:\\',
      caption: 'Say "hi"',
    });

    const md = exportArticleMarkdown({ ...anomaly!, doc: imported.doc });
    const sim = docSimulators(importArticleMarkdown(md).doc)[0];
    expect(sim).toMatchObject({
      simulatorId: 'z-score-univariate',
      title: 'Path C:\\',
      caption: 'Say "hi"',
    });
  });

  it('allows deleting a member creative document loaded at revision 0', async () => {
    const sample = STUDIO_COMPANION_ARTICLES[0]!;
    const calls: Array<{ url: string; method: string; body: string | undefined }> = [];
    const origWindow = globalThis.window;
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body as string | undefined });
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(JSON.stringify([{ id: sample.slug, document: sample, revision: 0 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    // The list read still goes through `window.fetch` (articleStudioQueries); writes use global fetch.
    vi.stubGlobal('window', { ...(origWindow ?? {}), fetch: mockFetch });
    vi.stubGlobal('fetch', mockFetch);
    try {
      await loadMemberCreativeDocuments('acct-rev0', 'article');
      await expect(
        deleteMemberCreativeDocument('acct-rev0', 'article', sample.slug),
      ).resolves.toBeUndefined();
      expect(calls).toHaveLength(2);
      expect(calls[1]?.method).toBe('DELETE');
      expect(JSON.parse(calls[1]?.body ?? '{}')).toEqual({ id: sample.slug, revision: 0 });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
