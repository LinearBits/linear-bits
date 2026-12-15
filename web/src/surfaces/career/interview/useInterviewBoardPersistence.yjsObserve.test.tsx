/**
 * @vitest-environment happy-dom
 *
 * The host's board-save observer watches the whole Yjs subdoc root, so it fires
 * for every keystroke in every panel. It used to materialise every panel (code
 * text, notes text, all whiteboard elements) on each of those just to compare
 * the whiteboard's {nodeId, rev}; now it reads the board only when those move.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  readSubdocPanel,
  seedSubdocPanel,
  writeNotesSubdoc,
  writeWhiteboardSubdoc,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import type {
  SubDocSnapshot,
  WhiteboardPayload,
} from '@/surfaces/collaboration/collab/protocol/subdocProtocol';
import { useInterviewBoardPersistence } from './useInterviewBoardPersistence';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  doc: null as unknown,
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    isHost: true,
    isCollaborating: true,
    session: { kind: 'interview', sessionId: 'sess-1' },
    subDocs: {},
  }),
}));

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc }),
}));

vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => true,
}));

vi.mock('@/surfaces/collaboration/collab/yjs/yjsSubdocBinding', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/yjs/yjsSubdocBinding')>();
  return { ...actual, readSubdocPanel: vi.fn(actual.readSubdocPanel) };
});

vi.mock('@/platform/api/interviewApi', () => ({
  saveInterviewSessionPatch: (...args: unknown[]) => mocks.update(...(args as [])),
}));

const boardPayload = (...ids: string[]) =>
  ({ elements: ids.map((id) => ({ id })) }) as unknown as WhiteboardPayload;

describe('useInterviewBoardPersistence Yjs observer', () => {
  beforeEach(() => {
    mocks.update.mockReset();
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    vi.mocked(readSubdocPanel).mockClear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the board only when its rev moves, and still saves the newest board', () => {
    const doc = new Y.Doc();
    seedSubdocPanel(doc, {
      nodeId: 'wb',
      kind: 'whiteboard',
      rev: 1,
      payload: boardPayload('e1'),
    } as SubDocSnapshot);
    seedSubdocPanel(doc, {
      nodeId: 'nt',
      kind: 'notes',
      rev: 1,
      payload: { text: '' },
    } as SubDocSnapshot);
    mocks.doc = doc;

    renderHook(() => useInterviewBoardPersistence());
    const reads = vi.mocked(readSubdocPanel);
    expect(reads).toHaveBeenCalledTimes(1);

    act(() => {
      for (let i = 1; i <= 5; i += 1) writeNotesSubdoc(doc, 'nt', { text: 'x'.repeat(i) }, i + 1);
    });
    expect(reads).toHaveBeenCalledTimes(1);

    act(() => {
      writeWhiteboardSubdoc(doc, 'wb', boardPayload('e1', 'e2'), 2);
    });
    expect(reads).toHaveBeenCalledTimes(2);
    expect(reads).toHaveBeenLastCalledWith(doc, 'wb');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    const [id, body] = mocks.update.mock.calls[0] as [string, { canvas: WhiteboardPayload }];
    expect(id).toBe('sess-1');
    expect(body.canvas.elements.map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  // Host and guest both drew from rev 41: a shared last-writer-wins rev landed on
  // 42 twice, and the save keyed on it never saw the guest's stroke.
  it("saves a guest's stroke drawn at the same revision as the host's", async () => {
    const doc = new Y.Doc();
    writeWhiteboardSubdoc(doc, 'wb', boardPayload('e1'), 41);
    const guest = new Y.Doc();
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(doc));
    mocks.doc = doc;
    renderHook(() => useInterviewBoardPersistence());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    mocks.update.mockClear();

    act(() => {
      writeWhiteboardSubdoc(doc, 'wb', boardPayload('e1', 'host'), 42);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    writeWhiteboardSubdoc(guest, 'wb', boardPayload('e1', 'guest'), 42);
    act(() => {
      Y.applyUpdate(doc, Y.encodeStateAsUpdate(guest, Y.encodeStateVector(doc)));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(mocks.update).toHaveBeenCalledTimes(2);
    const [, body] = mocks.update.mock.calls[1] as [string, { canvas: WhiteboardPayload }];
    expect(body.canvas.elements.map((e) => e.id).sort()).toEqual(['e1', 'guest', 'host']);
  });
});
