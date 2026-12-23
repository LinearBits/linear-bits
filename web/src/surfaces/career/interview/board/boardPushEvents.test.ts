// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  PUSH_NOTES_EVENT,
  TOOL_CARDS_DND_TYPE,
  didToolCardsLand,
  markToolCardsLanded,
  pushNoteToBoard,
  pushNotesToBoard,
  pushQuestionToBoard,
  readToolCardsDrop,
  writeToolCardsDrag,
} from './boardPushEvents';

describe('boardPushEvents', () => {
  it('dispatches linear-pad:push-question-to-board with question detail', () => {
    const handler = vi.fn();
    window.addEventListener('linear-pad:push-question-to-board', handler);

    pushQuestionToBoard('How does LRU cache evict?', 'Data Structures');

    expect(handler).toHaveBeenCalledTimes(1);
    const event = handler.mock.calls[0]?.[0] as CustomEvent;
    expect(event.detail).toEqual({
      text: 'How does LRU cache evict?',
      category: 'Data Structures',
    });

    window.removeEventListener('linear-pad:push-question-to-board', handler);
  });

  it('dispatches linear-pad:push-note-to-board with note detail', () => {
    const handler = vi.fn();
    window.addEventListener('linear-pad:push-note-to-board', handler);

    pushNoteToBoard({
      title: 'Decisions',
      body: 'Decided to use PostgreSQL for relational store.',
      color: 'mint',
      tags: ['decisions'],
    });

    expect(handler).toHaveBeenCalledTimes(1);
    const event = handler.mock.calls[0]?.[0] as CustomEvent;
    expect(event.detail).toEqual({
      title: 'Decisions',
      body: 'Decided to use PostgreSQL for relational store.',
      color: 'mint',
      tags: ['decisions'],
    });

    window.removeEventListener('linear-pad:push-note-to-board', handler);
  });

  it('returns how many cards the open board added, 0 with no board listening', () => {
    expect(pushNoteToBoard({ body: 'Nobody home' })).toBe(0);
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ notes: unknown[]; added?: number }>).detail;
      detail.added = detail.notes.length;
    };
    window.addEventListener(PUSH_NOTES_EVENT, handler);
    expect(pushNotesToBoard([{ body: 'One' }, { body: 'Two' }])).toBe(2);
    expect(pushNotesToBoard([])).toBe(0);
    window.removeEventListener(PUSH_NOTES_EVENT, handler);
  });
});

/** The little a drag payload needs: typed string data. */
function transfer(): DataTransfer {
  const data = new Map<string, string>();
  return {
    get types() {
      return [...data.keys()];
    },
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: 'none',
  } as unknown as DataTransfer;
}

describe('tool cards dragged onto the board', () => {
  it('round-trips the cards and carries plain text for other drop targets', () => {
    const data = transfer();
    expect(
      writeToolCardsDrag(data, [
        { title: 'Poll', body: 'Ship it? 3 yes', color: 'sky', tags: ['poll'] },
        { body: '' },
      ]),
    ).toBe(true);
    expect(data.getData('text/plain')).toBe('Poll\nShip it? 3 yes');
    expect(readToolCardsDrop(data)).toEqual([
      { title: 'Poll', body: 'Ship it? 3 yes', color: 'sky', tags: ['poll'] },
    ]);
  });

  it('starts no drag with nothing to drop', () => {
    const data = transfer();
    expect(writeToolCardsDrag(data, [{ body: '' }])).toBe(false);
    expect(data.types).toEqual([]);
  });

  it('keeps only the kinds and colours tools send from a foreign payload', () => {
    const data = transfer();
    data.setData(
      TOOL_CARDS_DND_TYPE,
      JSON.stringify([
        { body: 'x', kind: 'interview', color: 'neon', tags: ['a', 3, 't'.repeat(90)] },
        { body: 'q', kind: 'question', color: 'mint' },
        { title: 'no body' },
        { body: '   ' },
      ]),
    );
    expect(readToolCardsDrop(data)).toEqual([
      { body: 'x', tags: ['a', 't'.repeat(40)] },
      { body: 'q', kind: 'question', color: 'mint' },
    ]);
    data.setData(TOOL_CARDS_DND_TYPE, '{not json');
    expect(readToolCardsDrop(data)).toBeNull();
    expect(readToolCardsDrop(transfer())).toBeNull();
  });

  it('tells the drag source whether the board took its cards', () => {
    const runtime = createTestRuntime();
    writeToolCardsDrag(transfer(), [{ body: 'Ship it?' }], runtime);
    expect(didToolCardsLand(runtime)).toBe(false);
    markToolCardsLanded(runtime);
    expect(didToolCardsLand(runtime)).toBe(true);
    // The next drag starts over.
    writeToolCardsDrag(transfer(), [{ body: 'Next' }], runtime);
    expect(didToolCardsLand(runtime)).toBe(false);
  });
});

describe('a push nobody on screen takes', () => {
  it('goes to a board behind the Tools view on a second round', () => {
    const seen: string[] = [];
    const behind = (event: Event) => {
      const detail = (
        event as CustomEvent<{ added?: number; deferred?: boolean; anyBoard?: boolean }>
      ).detail;
      seen.push(detail.anyBoard ? 'second' : 'first');
      if (!detail.anyBoard) detail.deferred = true;
      else detail.added = 1;
    };
    window.addEventListener('linear-pad:push-note-to-board', behind);
    expect(pushNoteToBoard({ body: 'From the Tools view' })).toBe(1);
    expect(seen).toEqual(['first', 'second']);
    window.removeEventListener('linear-pad:push-note-to-board', behind);
  });
});
