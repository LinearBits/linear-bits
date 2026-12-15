/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaNote } from './ideaBoardDocument';
import { menuItem } from './boardMenuTestUtils';

const image = vi.hoisted(() => ({ download: vi.fn(() => Promise.resolve()) }));
vi.mock('./ideaBoardExport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ideaBoardExport')>()),
  downloadBoardImage: image.download,
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Export', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => ({
  subscribeCatalog: () => () => {},
  useLiveCatalog: () => ({ items: [], getItem: () => undefined }),
}));

function renderBoard(doc: Y.Doc) {
  return render(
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
}

const notice = () => document.querySelector('.idea-board__notice')?.textContent ?? '';
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));
const imageItem = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Export board' }));
  await settle();
  return within(screen.getByRole('menu', { name: 'Export format' })).getByRole('menuitem', {
    name: /Image \(PNG\)/,
  });
};

afterEach(() => {
  image.download.mockReset();
  window.localStorage.clear();
});

describe('ideas board image export', () => {
  it('says so when the image cannot be made', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Shared' });
    renderBoard(doc);
    image.download.mockRejectedValueOnce(new Error('canvas too large'));
    fireEvent.click(await imageItem());
    await settle();
    expect(image.download).toHaveBeenCalledTimes(1);
    expect(notice()).toBe('Could not export the image. Try a smaller board, or Markdown.');
  });

  it('offers no image of a page whose cards are all private', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Mine' });
    renderBoard(doc);
    const card = screen.getByRole('article');
    fireEvent.contextMenu(card, { clientX: 120, clientY: 120 });
    const menu = screen.getByRole('menu', { name: 'Mine menu' });
    fireEvent.click(menuItem(menu, /Make private/));
    expect(screen.getByRole('article').getAttribute('data-board-layer')).toBe('private');
    expect(await imageItem()).toHaveProperty('disabled', true);
  });
});
