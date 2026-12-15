/** @vitest-environment happy-dom */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { readDeck } from './ideaBoardDeck';
import type { IdeaNote } from './ideaBoardDocument';
import { IdeaBoardSlideSorter } from './IdeaBoardSlideSorter';
import { useIdeaBoardDeck } from './useIdeaBoardDeck';

const note = {
  id: 'n1',
  title: 'Cache layer',
  kind: 'idea',
  x: 0,
  y: 0,
  sectionId: null,
  meta: {},
} as unknown as IdeaNote;

describe('IdeaBoardSlideSorter speaker notes', () => {
  it('keeps notes typed right before Escape closes the sorter', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() => useIdeaBoardDeck(shared, true, local));
    const props = {
      notes: [note],
      sections: [],
      sizeOf: () => ({ width: 200, height: 120 }),
      kindLabel: () => 'Idea',
      currentView: () => null,
      onPresentFrom: vi.fn(),
    };
    const view = render(
      <IdeaBoardSlideSorter {...props} deck={result.current} open onClose={vi.fn()} />,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /^Notes and framing for/ })[0]!);
    const field = screen.getByPlaceholderText('Only you see these, in presenter view');
    fireEvent.change(field, { target: { value: 'Pause for questions' } });

    // Escape closes the sorter while the notes field still has focus: no blur arrives.
    act(() => {
      view.rerender(
        <IdeaBoardSlideSorter {...props} deck={result.current} open={false} onClose={vi.fn()} />,
      );
    });

    const saved = Object.values(readDeck(local)).map((entry) => entry.notes);
    expect(saved).toContain('Pause for questions');
    expect(Object.values(readDeck(shared)).some((entry) => entry.notes)).toBe(false);
  });

  it('keeps focus in the notes field when the board re-renders with a new onClose', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() => useIdeaBoardDeck(shared, true, local));
    const props = {
      notes: [note],
      sections: [],
      sizeOf: () => ({ width: 200, height: 120 }),
      kindLabel: () => 'Idea',
      currentView: () => null,
      onPresentFrom: vi.fn(),
    };
    const firstClose = vi.fn();
    const view = render(
      <IdeaBoardSlideSorter {...props} deck={result.current} open onClose={firstClose} />,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /^Notes and framing for/ })[0]!);
    const field = screen.getByPlaceholderText('Only you see these, in presenter view');
    field.focus();
    expect(document.activeElement).toBe(field);

    const latestClose = vi.fn();
    view.rerender(
      <IdeaBoardSlideSorter {...props} deck={result.current} open onClose={latestClose} />,
    );
    expect(document.activeElement).toBe(field);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(latestClose).toHaveBeenCalledTimes(1);
    expect(firstClose).not.toHaveBeenCalled();
  });
});
