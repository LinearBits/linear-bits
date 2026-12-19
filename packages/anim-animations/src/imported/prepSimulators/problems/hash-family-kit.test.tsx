import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Frame } from '@linear-anim/runtime';
import { isAlgorithmCanvasView } from '../../../canvas';
import { diffMap, MapShelf } from './hash-family-kit';

/**
 * Every board built on the hash-family kit, found by its import, so a newly
 * migrated simulator is covered without being listed here. Each frame renders
 * with the frame before it: that is the path the fades take (a tile's struck
 * old value, a removed key fading out, an edge un-drawing on backtrack), and
 * the catalog-wide consistency test renders frames on their own.
 */
const SOURCES = {
  ...import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../alternatives/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
};
const MODULES = {
  ...import.meta.glob('./*.tsx'),
  ...import.meta.glob('../alternatives/*.tsx'),
};

const USES_KIT = /from '(?:\.\/|\.\.\/problems\/)hash-family-kit'/;
const GARBAGE = /\bundefined\b|\bNaN\b|\[object Object\]/;

const adopters = Object.entries(SOURCES)
  .filter(([path, source]) => !path.endsWith('hash-family-kit.tsx') && USES_KIT.test(source))
  .map(([path]) => path)
  .sort();

type Sim = {
  inputs?: { id: string; value: unknown }[];
  record: (input: unknown) => Frame<unknown>[];
  View: (props: Record<string, unknown>) => unknown;
};

async function load(path: string): Promise<{ sim: Sim; inputs: { id: string; value: unknown }[] }> {
  const mod = (await MODULES[path]!()) as { simulator: Sim };
  if (mod.simulator.inputs) return { sim: mod.simulator, inputs: mod.simulator.inputs };
  // An alternate replays its primary's sample inputs.
  const file = path.slice(path.lastIndexOf('/') + 1, -'.tsx'.length);
  const primary = (await MODULES[`./${file.slice(0, file.lastIndexOf('--'))}.tsx`]!()) as {
    simulator: Sim;
  };
  return { sim: mod.simulator, inputs: primary.simulator.inputs ?? [] };
}

describe('hash-family boards', () => {
  let restore = () => {};
  beforeAll(() => {
    const original = console.error.bind(console);
    const spy = vi.spyOn(console, 'error').mockImplementation((...args) => {
      if (
        typeof args[0] === 'string' &&
        args[0].startsWith('Warning: useLayoutEffect does nothing on the server')
      )
        return;
      original(...args);
    });
    restore = () => spy.mockRestore();
  });
  afterAll(() => restore());

  it('finds the boards that use the kit', () => {
    expect(adopters.length).toBeGreaterThanOrEqual(9);
  });

  it.each(adopters)('%s renders every frame against the one before it', async (path) => {
    const { sim, inputs } = await load(path);
    expect(
      isAlgorithmCanvasView(sim.View as never),
      `${path} must be markAlgorithmCanvasView`,
    ).toBe(true);
    expect(inputs.length).toBeGreaterThan(0);
    const failures: string[] = [];
    for (const input of inputs) {
      const frames = sim.record(input.value);
      frames.forEach((frame, i) => {
        let html = '';
        try {
          html = renderToStaticMarkup(
            createElement(sim.View as never, { frame, previousFrame: frames[i - 1] ?? null }),
          );
        } catch (error) {
          failures.push(`${input.id}@${i}: throws ${(error as Error).message}`);
          return;
        }
        if (!html.includes('hk-board')) failures.push(`${input.id}@${i}: no hk-board root`);
        const garbage = GARBAGE.exec(html);
        if (garbage) failures.push(`${input.id}@${i}: renders "${garbage[0]}"`);
      });
    }
    expect(failures).toEqual([]);
  });
});

describe('diffMap', () => {
  it('reports added keys, replaced values and removed keys', () => {
    const diff = diffMap(
      [
        [1, 2],
        [3, 4],
      ],
      [
        [1, 1],
        [5, 9],
      ],
    );
    expect([...diff.added]).toEqual([3]);
    expect([...diff.was]).toEqual([[1, 1]]);
    expect(diff.gone).toEqual([[5, 9]]);
  });

  it('reports nothing on the first frame', () => {
    const diff = diffMap([[1, 1]], null);
    expect(diff.added.size + diff.was.size + diff.gone.length).toBe(0);
  });
});

describe('MapShelf limit', () => {
  it('keeps lit tiles past the limit and counts the rest', () => {
    const tiles = [1, 2, 3, 4, 5].map((n) => ({
      id: String(n),
      k: n,
      v: n,
      ...(n === 5 ? { tone: 'hit' as const } : {}),
    }));
    const html = renderToStaticMarkup(createElement(MapShelf, { label: 'seen', tiles, limit: 3 }));
    expect((html.match(/class="hk-tile[ "]/g) ?? []).length).toBe(3);
    expect(html).toContain('hk-tile is-hit');
    expect(html).toContain('+2');
  });
});
