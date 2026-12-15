/** @vitest-environment happy-dom */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { markProblemCanvasSeeded } from './problemCanvasDoc';
import { readIdeaPages } from './ideaBoardPages';
import { FAMILY_PROBLEMS, SIMILARITY_PAGE } from './problemCanvasFamilyIds';
import { useProblemCanvasSeed } from './useProblemCanvasSeed';

vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({ getItem: () => undefined }),
}));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => false }));

describe('useProblemCanvasSeed family upgrade', () => {
  it('adds the Similarity tab when an existing study canvas opens', async () => {
    const doc = new Y.Doc();
    markProblemCanvasSeeded(doc);
    const board = { doc, ready: true, canEdit: true } as IdeaBoardApi;
    renderHook(() =>
      useProblemCanvasSeed({
        canvas: { itemId: FAMILY_PROBLEMS[0]!.id, doc, ready: true },
        board,
        enabled: true,
        onSeeded: vi.fn(),
        notify: vi.fn(),
      }),
    );
    await waitFor(() =>
      expect(readIdeaPages(doc).map((page) => page.title)).toEqual(['Study', 'Similarity']),
    );
  });

  it('refits an open Similarity tab after its root card is added', async () => {
    const doc = new Y.Doc();
    markProblemCanvasSeeded(doc);
    const onSeeded = vi.fn();
    const board = {
      doc,
      ready: true,
      canEdit: true,
      activePage: SIMILARITY_PAGE,
    } as IdeaBoardApi;
    renderHook(() =>
      useProblemCanvasSeed({
        canvas: { itemId: FAMILY_PROBLEMS[0]!.id, doc, ready: true },
        board,
        enabled: true,
        onSeeded,
        notify: vi.fn(),
      }),
    );
    await waitFor(() => expect(onSeeded).toHaveBeenCalledTimes(1));
  });
});
