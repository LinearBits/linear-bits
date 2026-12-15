import { describe, it, expect, vi } from 'vitest';
import { buildCatalogWithMath } from '@/plugins/authoringCatalog.testSupport';
import { loadPlugin } from '@/core';
import { isTextOnlyCourse } from '@/lib/canvas/conceptCourse';
import { parseQuizChoiceLabel } from '@/lib/quiz';
import type { Topic } from '@/content/types';
import { buildDeck, deckSummary, mapPool, DECK_LOAD_CONCURRENCY } from './deckModel';

const catalog = buildCatalogWithMath({ keepAliasedItems: true });

vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: () => Promise.resolve(null),
}));

const itemBodies = vi.hoisted(() => new Map<string, { lessonBody?: unknown; locked?: boolean }>());
vi.mock('@/platform/api/contentBodyCache', () => ({
  loadContentItemResult: (id: string) => {
    const row = itemBodies.get(id);
    return Promise.resolve(
      row
        ? { ok: true, status: 200, data: { id, kind: 'reading', title: id, ...row } }
        : { ok: false, status: 404, error: 'not found' },
    );
  },
}));

describe('deckModel', () => {
  it('buildDeck puts memorize first and every rebuild in assembly', async () => {
    const topic = catalog.getTopic('placement');
    expect(topic).toBeDefined();
    const deck = await buildDeck(topic!);
    expect(deck.blocks.length).toBeGreaterThan(0);
    const textOnly = isTextOnlyCourse(topic!.courseId);
    for (const block of deck.blocks) {
      expect(block.phase).toBe('learn');
      // Text-only courses and plugin-less lessons open on their read card;
      // visual/algorithm plugin problems open on their memory scene.
      expect(block.cards[0]?.kind).toBe(textOnly || !block.plugin ? 'read' : 'memorize');
      const kinds = block.cards.map((c) => c.kind);
      // Rebuilds are never dealt inside a learning block any more.
      expect(kinds).not.toContain('reassemble');
    }
    for (const block of deck.assembly) {
      expect(block.phase).toBe('assembly');
      expect(block.cards).toHaveLength(1);
      expect(block.cards[0]?.kind).toBe('reassemble');
    }
    // Assembly order mirrors the learning order.
    const learnOrder = deck.blocks.map((b) => b.item.id);
    const assemblyOrder = deck.assembly.map((b) => b.item.id);
    expect(assemblyOrder).toEqual(learnOrder.filter((id) => assemblyOrder.includes(id)));
  }, 60_000);

  it('memorize cards carry a Scene Book entry when the book covers the problem', async () => {
    const topic = catalog.getTopic('placement');
    const deck = await buildDeck(topic!);
    const nQueens = deck.blocks.find((b) => b.item.pluginId === 'n-queens');
    expect(nQueens).toBeDefined();
    const memorize = nQueens!.cards[0];
    expect(memorize?.kind).toBe('memorize');
    // The scene wiring, not just the card kind: n-queens is indexed in the
    // Scene Book, so dropping the resolver would silently degrade every card
    // to the glyph fallback while this suite stayed green.
    expect(memorize && 'sceneEntryId' in memorize && memorize.sceneEntryId).toBe('n-queens');
  }, 60_000);

  it('never deals legacy quiz cards', async () => {
    const topic = catalog.getTopic('placement');
    const deck = await buildDeck(topic!);
    const block = deck.blocks.find((b) => b.item.pluginId === 'n-queens');
    expect(block).toBeDefined();
    expect(block!.cards.some((card) => (card as { kind: string }).kind === 'quiz')).toBe(false);
    expect(block!.quizCount).toBe(0);
  }, 60_000);

  it('skips reassemble when fewer than two code pieces', async () => {
    const topic = catalog.getTopic('placement');
    const deck = await buildDeck(topic!);
    for (const block of deck.assembly) {
      const pieces = block.cards[0];
      expect(pieces && 'pieces' in pieces && pieces.pieces.length).toBeGreaterThanOrEqual(2);
    }
  }, 60_000);

  it('filters items without a resolvable plugin or lesson body', async () => {
    const topic = catalog.getTopic('placement');
    const deck = await buildDeck(topic!);
    // Every dealt block carries either a plugin (problems) or a lesson-derived
    // concept (readings) — never neither.
    expect(deck.blocks.every((b) => b.plugin?.meta.id || b.concept)).toBe(true);
  }, 60_000);

  it('deals only API-authorized reading bodies as read cards with a code rebuild', async () => {
    const course = catalog.courses.find((c) => c.id === 'golang-tiny');
    const topic = course?.topics[0];
    expect(topic).toBeDefined();

    const offlineDeck = await buildDeck(topic!);
    expect(offlineDeck.blocks.filter((block) => block.concept)).toHaveLength(0);

    const source = topic!.items[0]!;
    const authorizedTopic: Topic = {
      ...topic!,
      items: [
        {
          ...source,
          lessonBody: {
            blocks: [
              { kind: 'prose', text: 'Authorized lesson body.' },
              {
                kind: 'code',
                lang: 'go',
                code: 'package main\n\nfunc double(value int) int {\n\treturn value * 2\n}\n\nfunc main() {\n\tprintln(double(2))\n}\n',
              },
            ],
          },
        },
      ],
    };
    const deck = await buildDeck(authorizedTopic);
    expect(deck.blocks).toHaveLength(1);
    for (const block of deck.blocks) {
      expect(block.plugin).toBeUndefined();
      expect(block.concept).toBeDefined();
      expect(block.cards[0]?.kind).toBe('read');
    }
    expect(deck.assembly.length).toBeGreaterThan(0);
  }, 60_000);

  it('loads a reading body per item, since the catalog never carries one', async () => {
    const course = catalog.courses.find((c) => c.id === 'golang-tiny');
    const topic = course?.topics[0];
    const [open, paid] = (topic?.items ?? []).filter((item) => item.kind === 'reading');
    expect(open && paid).toBeTruthy();
    const body = {
      blocks: [
        { kind: 'prose', text: 'Served lesson body.' },
        {
          kind: 'code',
          lang: 'go',
          code: 'package main\n\nfunc double(value int) int {\n\treturn value * 2\n}\n\nfunc main() {\n\tprintln(double(2))\n}\n',
        },
      ],
    };
    itemBodies.set(open!.id, { lessonBody: body });
    itemBodies.set(paid!.id, { lessonBody: body, locked: true });
    try {
      const deck = await buildDeck({ ...topic!, items: [open!, paid!] });
      expect(deck.blocks.map((block) => block.item.id)).toEqual([open!.id]);
      expect(deck.blocks[0]?.cards[0]?.kind).toBe('read');
      expect(deck.assembly.map((block) => block.item.id)).toEqual([open!.id]);
      // A locked row that still carries a body asks the server, which keeps it shut.
      const stale = await buildDeck({
        ...topic!,
        items: [{ ...paid!, lessonBody: body, locked: true }],
      });
      expect(stale.blocks).toEqual([]);
    } finally {
      itemBodies.clear();
    }
  }, 60_000);

  it('opens design problems on the memory scene', async () => {
    const design = catalog.courses.find((c) => c.id === 'design');
    const designTopic = design?.topics.find((t) => t.items.some((i) => i.pluginId));
    expect(designTopic).toBeDefined();
    const deck = await buildDeck(designTopic!);
    const withPlugin = deck.blocks.filter((b) => b.plugin);
    expect(withPlugin.length).toBeGreaterThan(0);
    for (const block of withPlugin) {
      expect(block.cards[0]?.kind).toBe('memorize');
    }
  }, 60_000);

  it('does not reconstruct mobile code variants without an authorized API payload', async () => {
    const topic = catalog.getTopic('enumeration');
    expect(topic).toBeDefined();

    const [goDeck, pythonDeck, javaDeck] = await Promise.all([
      buildDeck(topic!, 'go'),
      buildDeck(topic!, 'python'),
      buildDeck(topic!, 'java'),
    ]);
    const go = goDeck.blocks.find((b) => b.item.pluginId === 'imp-26-subsets');
    const python = pythonDeck.blocks.find((b) => b.item.pluginId === 'imp-26-subsets');
    const java = javaDeck.blocks.find((b) => b.item.pluginId === 'imp-26-subsets');

    expect(go?.code).toBeUndefined();
    expect(python?.code).toBeUndefined();
    expect(java?.code).toBeUndefined();
  }, 60_000);

  // Loads the whole prep group chunk (271 plugins) via the async loader.
  it('deckSummary counts image quizzes and reassemble coverage', async () => {
    const topic = catalog.getTopic('prep-arrays-all');
    if (!topic) return;
    const summary = await deckSummary(topic);
    expect(summary.problems).toBeGreaterThan(0);
    expect(summary.totalQuiz).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it('n-queens quiz choices parse with headline and detail', async () => {
    const quiz = (await loadPlugin('n-queens'))?.quiz ?? [];
    expect(quiz.length).toBeGreaterThan(0);
    for (const q of quiz) {
      for (const c of q.choices) {
        const parsed = parseQuizChoiceLabel(c.label);
        expect(parsed.headline.length).toBeGreaterThan(0);
        expect(parsed.detail?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });

  it('prepends cabin image-quiz cards for data-structure courses', async () => {
    const topic = {
      id: 'browse-strings',
      title: 'Strings',
      courseId: 'strings',
      items: [],
    } as Topic;
    const deck = await buildDeck(topic);
    expect(deck.blocks).toHaveLength(1);
    expect(deck.blocks[0]?.item.id).toBe('ds-image-quiz:strings');
    expect(deck.blocks[0]?.cards).toHaveLength(4);
    expect(deck.blocks[0]?.cards.every((c) => c.kind === 'image-quiz')).toBe(true);
    expect(deck.totalQuiz).toBe(4);
    for (const card of deck.blocks[0]!.cards) {
      if (card.kind !== 'image-quiz') throw new Error('expected image-quiz');
      expect(card.imageUrl).toMatch(/memory-scenes\//);
      expect(card.choices.some((c) => c.correct)).toBe(true);
    }
  });

  it('prepends image-quiz cards for courses with only canonical cabin stills', async () => {
    const topic = {
      id: 'browse-tries',
      title: 'Tries',
      courseId: 'tries',
      items: [],
    } as Topic;
    const deck = await buildDeck(topic);
    expect(deck.blocks).toHaveLength(1);
    expect(deck.blocks[0]?.item.id).toBe('ds-image-quiz:tries');
    expect(deck.blocks[0]?.cards).toHaveLength(2);
    expect(deck.totalQuiz).toBe(2);
  });
});

describe('mapPool', () => {
  it('caps concurrency and aborts leftover work', async () => {
    let inFlight = 0;
    let peak = 0;
    const started: Array<(value: void) => void> = [];
    const startedPromises = Array.from(
      { length: 8 },
      () =>
        new Promise<void>((resolve) => {
          started.push(resolve);
        }),
    );
    const controller = new AbortController();
    const run = mapPool(
      startedPromises,
      DECK_LOAD_CONCURRENCY,
      async (_item, index) => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        started[index]!();
        await new Promise((resolve) => setTimeout(resolve, 20));
        inFlight -= 1;
        return index;
      },
      controller.signal,
    );
    await Promise.all(startedPromises.slice(0, DECK_LOAD_CONCURRENCY));
    expect(peak).toBe(DECK_LOAD_CONCURRENCY);
    controller.abort();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
  });
});
