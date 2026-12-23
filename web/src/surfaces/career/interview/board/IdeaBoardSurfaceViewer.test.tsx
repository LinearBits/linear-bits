/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import * as Y from 'yjs';
import type { SessionMeta } from '@/lib/session/types';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaLink, addIdeaNote, addIdeaSection } from './ideaBoardDocument';
import { preloadAllNodeKinds } from './ideaNodeLoader';

const room = vi.hoisted(() => ({
  collab: {
    self: { id: 'guest-1', name: 'Guest' },
    players: [],
    spectators: [],
    isHost: false,
    isCollaborating: true,
    room: 'ROOM1',
    session: { kind: 'study', boardTitle: 'Room' } as unknown,
    broadcastCursor: () => {},
    broadcastCandidateActivity: () => {},
  },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => room.collab,
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>()),
  useCanvasCollabOptional: () => room.collab,
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({ brief: null, retry: () => {} }),
}));
vi.mock('@/surfaces/learning/panels/problem/problemStudioMemory', () => ({
  useProblemStudioMemory: () => ({ memory: undefined, isCovered: false, isLoading: false }),
  enrichProblemBriefWithMemory: (brief: unknown) => brief,
}));
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const twoSum = { id: 'two-sum', title: 'Two Sum', kind: 'problem', tags: [], difficulty: 'Easy' };
  const catalog = {
    items: [twoSum],
    getItem: (id: string) => (id === 'two-sum' ? twoSum : undefined),
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return {
    ...actual,
    subscribeCatalog: () => () => {},
    useLiveCatalog: () => catalog,
    getLiveCatalog: () => catalog,
    useCatalogItem: (id?: string) => catalog.getItem(id ?? ''),
  };
});

const session = (hideSolutions: boolean) =>
  ({
    kind: 'study',
    boardTitle: 'Room',
    interview: { hideSolutions },
  }) as unknown as SessionMeta;

describe('ideas board viewer changes', () => {
  let runtime: AppRuntime;
  // Card kinds are code-split: load them so a render draws every body at once.
  beforeEach(() => {
    runtime = createTestRuntime();
    return preloadAllNodeKinds(runtime);
  });

  it("re-reads the host's candidate settings on board-reading cards, with no document edit", () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'problem',
      title: 'Two Sum',
      referenceId: 'two-sum',
    });
    const surface = () => (
      <RuntimeProvider runtime={runtime}>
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
        </YjsCollabProvider>
      </RuntimeProvider>
    );
    room.collab = { ...room.collab, session: session(false) };
    const view = render(surface());
    expect(screen.getByRole('link', { name: 'Open Two Sum' })).toBeTruthy();
    // The host hides solutions: the card's way into the Studio goes at once.
    room.collab = { ...room.collab, session: session(true) };
    view.rerender(surface());
    expect(screen.queryByRole('link', { name: 'Open Two Sum' })).toBeNull();
  });

  it('saves a candidate’s board file with memory rooms nameless under hidden hints', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'room',
      title: 'Sliding Window Station',
      referenceId: 'sliding-window',
    });
    room.collab = {
      ...room.collab,
      session: { kind: 'study', boardTitle: 'Room', interview: { hideHints: true } } as unknown,
    };
    const blobs: Blob[] = [];
    const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob as Blob);
      return 'blob:board';
    });
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      render(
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
      fireEvent.click(screen.getByRole('button', { name: 'Export board' }));
      const menu = await screen.findByRole('menu', { name: 'Export format' });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      fireEvent.click(within(menu).getByRole('menuitem', { name: /Board file \(JSON\)/ }));
      expect(blobs).toHaveLength(1);
      // A slow save still finds the file: the URL outlives a second.
      vi.advanceTimersByTime(5_000);
      expect(revoke).not.toHaveBeenCalled();
      vi.advanceTimersByTime(60_000);
      expect(revoke).toHaveBeenCalledWith('blob:board');
      vi.useRealTimers();
      const json = await blobs[0]!.text();
      expect(json).toContain('Memory room');
      expect(json).not.toMatch(/Sliding Window|sliding-window/);
    } finally {
      vi.useRealTimers();
      create.mockRestore();
      revoke.mockRestore();
      click.mockRestore();
    }
  });

  it('keeps memory room names out of a candidate’s link tooltips under hidden hints', () => {
    const doc = new Y.Doc();
    const roomId = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'room',
      title: 'Sliding Window Station',
      referenceId: 'sliding-window',
    });
    const planId = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, {
      kind: 'idea',
      title: 'Plan',
    });
    addIdeaLink(doc, roomId!, planId!);
    room.collab = {
      ...room.collab,
      session: { kind: 'study', boardTitle: 'Room', interview: { hideHints: true } } as unknown,
    };
    const view = render(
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
    const tooltips = [...view.container.querySelectorAll('.idea-board__links title')].map(
      (node) => node.textContent ?? '',
    );
    expect(tooltips).toContain('Memory room → Plan');
    expect(tooltips.join(' ')).not.toMatch(/Sliding Window/);
  });

  it('keeps memory room names out of a candidate’s slide framing under hidden hints', async () => {
    const doc = new Y.Doc();
    addIdeaSection(doc, { x: 0, y: 0 });
    addIdeaNote(doc, { x: 40, y: 60 }, 'Host', null, {
      kind: 'room',
      title: 'Sliding Window Station',
      referenceId: 'sliding-window',
    });
    addIdeaNote(doc, { x: 320, y: 60 }, 'Host', null, { kind: 'idea', title: 'Plan' });
    room.collab = {
      ...room.collab,
      session: { kind: 'study', boardTitle: 'Room', interview: { hideHints: true } } as unknown,
    };
    render(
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
    fireEvent.click(screen.getByRole('button', { name: 'Board views and templates' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Edit slides' }));
    const sorter = await screen.findByRole('dialog', { name: 'Slides' });
    fireEvent.click(
      within(sorter).getByRole('button', { name: 'Notes and framing for New section' }),
    );
    const frame = within(sorter).getByRole('combobox');
    expect(frame.textContent).toMatch(/Zoom into/);
    expect(frame.textContent).not.toMatch(/Sliding Window/);
  });
});
