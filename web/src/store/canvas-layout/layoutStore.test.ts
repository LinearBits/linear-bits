import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { loadLayouts, saveLayouts } from './layoutStore';

function mockStorage() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  } as Storage;
}

describe('layoutStore', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips viewport and node chrome', () => {
    saveLayouts({
      'stub:visualize': {
        nodes: { notes: { position: { x: 1, y: 2 }, collapsed: true } },
        removed: [],
        viewport: { x: 10, y: 20, zoom: 0.8 },
      },
    });
    const stored = loadLayouts()['stub:visualize'];
    expect(stored?.viewport).toEqual({ x: 10, y: 20, zoom: 0.8 });
    expect(stored?.nodes.notes?.collapsed).toBe(true);
  });

  it('neither writes nor swaps the map when a save changes nothing', () => {
    // The canvas hands back a freshly built map on every viewport change.
    const build = () => ({
      'stub:learn': {
        nodes: { notes: { position: { x: 1, y: 2 }, width: 320, style: { fill: 'mint' } } },
        removed: ['viz'],
        removedEdges: [],
        viewport: { x: 0, y: 0, zoom: 1 },
      },
    });
    saveLayouts(build());
    const before = loadLayouts();
    const setItem = vi.spyOn(localStorage, 'setItem');

    saveLayouts(build());
    expect(setItem).not.toHaveBeenCalled();
    expect(loadLayouts()).toBe(before);
  });

  it('keeps untouched canvases by reference when another one changes', () => {
    const build = (x: number) => ({
      'a:learn': { nodes: { notes: { position: { x: 1, y: 2 } } }, removed: [] },
      'b:visualize': { nodes: {}, removed: [], viewport: { x, y: 0, zoom: 1 } },
    });
    saveLayouts(build(0));
    const before = loadLayouts();

    saveLayouts(build(5));
    const after = loadLayouts();
    expect(after).not.toBe(before);
    expect(after['a:learn']).toBe(before['a:learn']);
    expect(after['b:visualize']?.viewport).toEqual({ x: 5, y: 0, zoom: 1 });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.LAYOUTS) ?? '{}')).toEqual(after);
  });

  it('treats input that normalizes to the stored layout as unchanged', () => {
    const build = () => ({
      ' stub:code ': {
        nodes: { ' notes ': { position: { x: 1, y: 2 }, width: 0, collapsed: false } },
        removed: ['viz', ' viz '],
      },
    });
    saveLayouts(build());
    const before = loadLayouts();
    expect(before).toEqual({
      'stub:code': { nodes: { notes: { position: { x: 1, y: 2 } } }, removed: ['viz'] },
    });
    const setItem = vi.spyOn(localStorage, 'setItem');

    saveLayouts(build());
    expect(setItem).not.toHaveBeenCalled();
    expect(loadLayouts()).toBe(before);
  });

  it('writes when a canvas is dropped or a node moves', () => {
    saveLayouts({
      'a:learn': { nodes: { notes: { position: { x: 1, y: 2 } } }, removed: [] },
      'b:learn': { nodes: {}, removed: [] },
    });
    saveLayouts({ 'a:learn': { nodes: { notes: { position: { x: 1, y: 2 } } }, removed: [] } });
    expect(Object.keys(loadLayouts())).toEqual(['a:learn']);

    saveLayouts({ 'a:learn': { nodes: { notes: { position: { x: 9, y: 2 } } }, removed: [] } });
    expect(loadLayouts()['a:learn']?.nodes.notes?.position).toEqual({ x: 9, y: 2 });
  });
});
