/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  CanvasCollabContext,
  CanvasSubDocsContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { CanvasSubDocsApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  readSubdocPanel,
  writeWhiteboardSubdoc,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import { PUSH_NOTE_EVENT, type PushNoteDetail } from './boardPushEvents';
import {
  COLLAB_SYSTEM_DESIGN_DOC_ID,
  SystemDesignCollabSurface,
} from './SystemDesignCollabSurface';

function makeCollab(over: Partial<CanvasCollabApi> = {}): CanvasCollabApi {
  return {
    isCollaborating: false,
    isHost: true,
    room: null,
    role: null,
    self: { id: 'p-host', name: 'Host', role: 'host' },
    players: [],
    spectators: [],
    status: 'idle',
    error: null,
    seatReplaced: false,
    signInRefused: false,
    ended: false,
    session: { kind: 'solo' },
    ...over,
  } as unknown as CanvasCollabApi;
}

function makeSubDocs(over: Partial<CanvasSubDocsApi> = {}): CanvasSubDocsApi {
  return {
    getSubDocs: () => ({}),
    subscribeSubDocs: () => () => undefined,
    setSubDocs: vi.fn(),
    updateSubDocPayload: vi.fn(),
    getSubDocCursors: () => ({}),
    subscribeSubDocCursors: () => () => undefined,
    emitSubDoc: vi.fn(),
    registerRelayFlush: () => () => undefined,
    ...over,
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SystemDesignCollabSurface', () => {
  it('persists added architecture components in solo mode and pins a whiteboard card to the board', async () => {
    const onBack = vi.fn();
    render(<SystemDesignCollabSurface active canEdit onBackToBoard={onBack} />);

    expect(screen.getByTestId('sd-collab-status').textContent).toContain('Solo');
    const pinBtn = screen.getByTestId('sd-collab-pin-to-board') as HTMLButtonElement;
    expect(pinBtn.disabled).toBe(true);

    // Add a database primitive from the System Design panel (onChange debounces 150ms)
    const dbBtn = document.querySelector('button[data-primitive-type="database"]')!;
    fireEvent.click(dbBtn);

    await waitFor(() => expect(pinBtn.disabled).toBe(false));
    expect(localStorage.getItem('linearbits:collab-system-design:solo')).toContain('database');

    // Pin to board dispatches PUSH_NOTE_EVENT with whiteboard kind + encoded sysElements
    let captured: PushNoteDetail | null = null;
    const onPush = (e: Event) => {
      const detail = (e as CustomEvent<PushNoteDetail & { added?: number }>).detail;
      captured = detail;
      detail.added = 1;
    };
    window.addEventListener(PUSH_NOTE_EVENT, onPush);
    try {
      fireEvent.click(pinBtn);
    } finally {
      window.removeEventListener(PUSH_NOTE_EVENT, onPush);
    }

    expect(captured).not.toBeNull();
    expect(captured!.kind).toBe('whiteboard');
    expect(typeof captured!.meta?.sysElements).toBe('string');
    expect(String(captured!.meta?.sysElements)).toContain('database');
    expect(pinBtn.textContent).toContain('Pinned to Board');

    fireEvent.click(screen.getByTestId('sd-collab-back-to-board'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('syncs system architecture elements bidirectionally over Yjs CRDT in a live room', async () => {
    const ydoc = new Y.Doc();
    const collab = makeCollab({
      isCollaborating: true,
      isHost: true,
      room: 'ROOM42',
      players: [
        { id: 'p-host', name: 'Host', role: 'host' },
        { id: 'p-guest', name: 'Guest', role: 'player' },
      ],
    });
    const subDocs = makeSubDocs();

    render(
      <CanvasCollabContext.Provider value={collab}>
        <CanvasSubDocsContext.Provider value={subDocs}>
          <YjsCollabProvider
            value={{
              doc: ydoc,
              mode: 'transport',
              status: 'connected',
              synced: true,
              retry: vi.fn(),
              mirrorSnapshots: vi.fn(),
              writeGraph: vi.fn(),
            }}
          >
            <SystemDesignCollabSurface active canEdit />
          </YjsCollabProvider>
        </CanvasSubDocsContext.Provider>
      </CanvasCollabContext.Provider>,
    );

    expect(screen.getByTestId('sd-collab-status').textContent).toContain('Live · 2 online');

    // Local add writes into the Yjs subdoc panel (onChange debounces 150ms)
    const cacheBtn = document.querySelector('button[data-primitive-type="cache"]')!;
    fireEvent.click(cacheBtn);

    await waitFor(() => {
      const written = readSubdocPanel(ydoc, COLLAB_SYSTEM_DESIGN_DOC_ID);
      expect(written?.kind).toBe('whiteboard');
      const writtenPayload = written?.payload as { sysElements?: { type: string }[] };
      expect(writtenPayload.sysElements?.some((el) => el.type === 'cache')).toBe(true);
    });

    // Remote peer update into the same Yjs doc appears immediately on the canvas
    act(() => {
      writeWhiteboardSubdoc(
        ydoc,
        COLLAB_SYSTEM_DESIGN_DOC_ID,
        {
          elements: [],
          strokes: [],
          sysElements: [
            {
              id: 'remote-lb-1',
              type: 'load-balancer',
              x: 180,
              y: 120,
              width: 120,
              height: 76,
              label: 'Edge LB',
            },
          ],
        },
        10,
      );
    });

    expect(document.querySelector('[data-element-id="remote-lb-1"]')).not.toBeNull();
    ydoc.destroy();
  });

  it('enforces read-only mode when canEdit is false', () => {
    render(<SystemDesignCollabSurface active canEdit={false} />);
    expect(screen.getByText('Read-only')).toBeTruthy();
    expect(screen.queryByTestId('sd-collab-pin-to-board')).toBeNull();
    expect(screen.queryByTestId('system-design-panel')).toBeNull();
  });
});
