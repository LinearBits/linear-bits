// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { IdeaNote } from './ideaBoardDocument';
import { useIdeaBoardSearch } from './useIdeaBoardSearch';

describe('useIdeaBoardSearch', () => {
  it('offers every kind on the board as a filter, not only this page’s', () => {
    const code = { id: 'c1', kind: 'code', page: 'p2' } as unknown as IdeaNote;
    const { result } = renderHook(() =>
      useIdeaBoardSearch({
        board: {
          notes: [],
          allNotes: [code],
          activePage: 'p1',
          pageOf: (item) => item.page ?? 'p1',
          setActivePage: () => {},
        },
        notesById: new Map(),
        jumpTo: () => {},
      }),
    );
    expect(result.current.filterKinds.map((module) => module.kind)).toContain('code');
  });
});
