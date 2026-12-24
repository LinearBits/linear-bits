/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import * as Y from 'yjs';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useProblemCanvasSeed } from './useProblemCanvasSeed';

const mockState = vi.hoisted(() => ({
  knownDoodles: undefined as boolean | undefined,
  problemHasDoodles: vi.fn(async () => false),
}));

vi.mock('@/content/catalogStore', () => {
  const catalog = { getItem: (id: string) => ({ id, kind: 'problem', title: 'Two Sum' }) };
  return { useLiveCatalog: () => catalog };
});
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => true }));
vi.mock('./ideaDoodleRegistry', () => ({
  knownProblemDoodles: () => mockState.knownDoodles,
  problemHasDoodles: mockState.problemHasDoodles,
}));
vi.mock('./problemCanvasBlueprint', () => ({
  problemCanvasBlueprint: () => ({ notes: [], sections: [], links: [] }),
}));

describe('useProblemCanvasSeed doodle retry', () => {
  it('retries doodle lookup on reopen when a prior registry load fell back to false', async () => {
    mockState.knownDoodles = undefined;
    mockState.problemHasDoodles.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const doc = new Y.Doc();
    const board = {
      doc,
      ready: true,
      canEdit: true,
      clearHistory: vi.fn(),
    } as unknown as IdeaBoardApi;

    const first = renderHook(() =>
      useProblemCanvasSeed({
        canvas: { itemId: 'two-sum', doc, ready: true },
        board,
        enabled: true,
        onSeeded: () => {},
        notify: () => {},
      }),
    );
    await waitFor(() => expect(mockState.problemHasDoodles).toHaveBeenCalledTimes(1));
    first.unmount();

    const second = renderHook(() =>
      useProblemCanvasSeed({
        canvas: { itemId: 'two-sum', doc, ready: true },
        board,
        enabled: true,
        onSeeded: () => {},
        notify: () => {},
      }),
    );
    await waitFor(() => expect(mockState.problemHasDoodles).toHaveBeenCalledTimes(2));
    second.unmount();
  });
});
