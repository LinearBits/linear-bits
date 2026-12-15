import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteCustomLayoutPreset,
  getCustomLayoutPreset,
  loadCanvasPrefs,
  saveCanvasPrefs,
  upsertCustomLayoutPreset,
} from './canvasPrefs';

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

describe('canvasPrefs', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips via createSyncStore', () => {
    saveCanvasPrefs({
      edgeOpts: { pathType: 'smoothstep', animated: true, strokeWidth: 2, arrow: true },
      bg: 'lines',
      customPresets: [],
    });
    expect(loadCanvasPrefs().bg).toBe('lines');
  });

  it('skips the write when the prefs are unchanged', () => {
    saveCanvasPrefs({
      edgeOpts: { pathType: 'step', animated: false, strokeWidth: 3, arrow: true },
      bg: 'cross',
    });
    const before = loadCanvasPrefs();
    const setItem = vi.spyOn(localStorage, 'setItem');
    saveCanvasPrefs({ edgeOpts: { ...before.edgeOpts }, bg: before.bg });
    expect(setItem).not.toHaveBeenCalled();
    expect(loadCanvasPrefs()).toBe(before);
    saveCanvasPrefs({ edgeOpts: { ...before.edgeOpts, arrow: false }, bg: before.bg });
    expect(setItem).toHaveBeenCalled();
    expect(loadCanvasPrefs().edgeOpts.arrow).toBe(false);
  });

  it('persists custom layout presets across edge/bg saves', () => {
    upsertCustomLayoutPreset({
      id: 'custom-1',
      name: 'My layout',
      removed: ['notes'],
      nodes: { viz: { position: { x: 10, y: 20 }, width: 400 } },
    });
    expect(getCustomLayoutPreset('custom-1')?.name).toBe('My layout');
    expect(loadCanvasPrefs().customPresets).toHaveLength(1);
    saveCanvasPrefs({
      edgeOpts: { pathType: 'bezier', animated: false, strokeWidth: 1, arrow: false },
      bg: 'dots',
    });
    expect(loadCanvasPrefs().customPresets).toHaveLength(1);
    deleteCustomLayoutPreset('custom-1');
    expect(getCustomLayoutPreset('custom-1')).toBeNull();
  });
});
