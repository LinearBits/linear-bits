/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import {
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  updateIdeaSection,
  type IdeaNote,
} from './ideaBoardDocument';
import { STACK_STEP, stackSection } from './ideaSectionStack';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Plan', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => {
  const catalog = {
    items: [],
    getItem: () => undefined,
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return {
    subscribeCatalog: () => () => {},
    useLiveCatalog: () => catalog,
    getLiveCatalog: () => catalog,
    useCatalogItem: () => undefined,
  };
});

const size = () => ({ width: 240, height: 148 });

describe('stackSection', () => {
  it('fans the cards one header apart in reading order and fits the frame to the deck', () => {
    const section = { x: 100, y: 50, width: 660, description: '' };
    const notes = [
      { id: 'b', x: 400, y: 120 },
      { id: 'a', x: 130, y: 120 },
      { id: 'c', x: 130, y: 400 },
    ] as IdeaNote[];
    const stack = stackSection(section, notes, size);
    expect(stack.order).toEqual(['a', 'b', 'c']);
    const ys = stack.order.map((id) => stack.rects.get(id)!.y);
    expect(ys[1]! - ys[0]!).toBe(STACK_STEP);
    expect(ys[2]! - ys[1]!).toBe(STACK_STEP);
    const last = stack.rects.get('c')!;
    expect(stack.height).toBeGreaterThanOrEqual(last.y + last.height - section.y);
  });

  it('draws a card marked stackFront in front of the deck', () => {
    const section = { x: 0, y: 0, width: 660, description: '' };
    const notes = [
      { id: 'main', x: 24, y: 60, meta: { stackFront: true } },
      { id: 'two', x: 300, y: 60, meta: {} },
      { id: 'three', x: 24, y: 300, meta: {} },
    ] as unknown as IdeaNote[];
    expect(stackSection(section, notes, size).order).toEqual(['two', 'three', 'main']);
  });
});

describe('stacked groups on the board', () => {
  it('persists, draws the deck, and opens out when a card is clicked', () => {
    const doc = new Y.Doc();
    const sectionId = addIdeaSection(doc, { x: 0, y: 0 })!;
    addIdeaNote(doc, { x: 40, y: 80 }, 'Me', sectionId, { title: 'Parent' });
    addIdeaNote(doc, { x: 320, y: 80 }, 'Me', sectionId, { title: 'Child' });
    updateIdeaSection(doc, sectionId, { stacked: true });
    expect(readIdeaBoard(doc).sections[0]?.stacked).toBe(true);
    const before = readIdeaBoard(doc).notes.map((note) => [note.x, note.y]);

    const { container } = render(
      <YjsCollabProvider
        value={{
          doc,
          synced: true,
          mode: 'transport',
          status: 'connected',
          retry: vi.fn(),
          mirrorSnapshots: vi.fn(),
          writeGraph: vi.fn(),
        }}
      >
        <IdeaBoardSurface canEdit />
      </YjsCollabProvider>,
    );
    const deck = container.querySelectorAll<HTMLElement>('[data-stack]');
    expect(deck).toHaveLength(2);
    // Display-only: stored positions are untouched.
    expect(readIdeaBoard(doc).notes.map((note) => [note.x, note.y])).toEqual(before);

    fireEvent.click(deck[0]!);
    expect(readIdeaBoard(doc).sections[0]?.stacked).toBe(false);
    expect(container.querySelectorAll('[data-stack]')).toHaveLength(0);
  });
});
