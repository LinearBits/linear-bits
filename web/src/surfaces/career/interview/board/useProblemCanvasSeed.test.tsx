/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import * as Y from 'yjs';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useProblemCanvasSeed } from './useProblemCanvasSeed';

vi.mock('@/content/catalogStore', () => {
  const catalog = { getItem: (id: string) => ({ id, kind: 'problem', title: 'Two Sum' }) };
  return { useLiveCatalog: () => catalog };
});
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => false }));
// A deploy swapped the chunks: the layout's code no longer loads.
vi.mock('./problemCanvasBlueprint', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

describe('useProblemCanvasSeed', () => {
  it('says so when the layout cannot load, instead of leaving a blank canvas', async () => {
    const doc = new Y.Doc();
    const notify = vi.fn();
    const board = { doc, ready: true, canEdit: true } as unknown as IdeaBoardApi;
    renderHook(() =>
      useProblemCanvasSeed({
        canvas: { itemId: 'two-sum', doc, ready: true },
        board,
        enabled: true,
        onSeeded: () => {},
        notify,
      }),
    );
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith('Could not lay out the canvas — reload to try again'),
    );
  });
});
