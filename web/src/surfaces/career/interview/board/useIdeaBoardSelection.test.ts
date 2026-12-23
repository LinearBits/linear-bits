// @vitest-environment happy-dom
import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { addIdeaNote } from './ideaBoardDocument';
import { getLocalIdeaBoardDoc, resetLocalIdeaBoard } from './localIdeaBoardDoc';
import { useIdeaBoardDocument } from './useIdeaBoardDocument';
import {
  useIdeaBoardNavigation,
  useIdeaBoardSelectionState,
  type IdeaBoardNavigationContext,
} from './useIdeaBoardSelection';

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({
    doc: null,
    synced: false,
    mode: 'off',
    status: 'idle',
    persistenceError: null,
    retry: () => {},
  }),
}));

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => resetLocalIdeaBoard(runtime));

describe('useIdeaBoardNavigation', () => {
  it('marks a whole selection done, and pins it, in one write each', () => {
    const doc = getLocalIdeaBoardDoc(runtime);
    const ids = [0, 1, 2, 3].map((index) =>
      addIdeaNote(doc, { x: index * 320, y: 0 }, 'me', null, { title: `${index}` })!,
    );
    let updates = 0;
    doc.on('update', () => {
      updates += 1;
    });
    const { result } = renderHook(
      () => {
        const board = useIdeaBoardDocument('me', true);
        const state = useIdeaBoardSelectionState();
        const nav = useIdeaBoardNavigation({
          board,
          notesById: new Map(board.notes.map((note) => [note.id, note])),
          shownRects: new Map(),
          reveal: () => {},
          notify: () => {},
          stageRef: { current: null },
          presentingRef: { current: false },
          multiRef: { current: ids },
          selectedRef: state.selectedRef,
          setSelectedId: state.setSelectedId,
          setSelectedLink: state.setSelectedLink,
          setMulti: state.setMulti,
          setMultiSections: state.setMultiSections,
          setJumpedId: () => {},
          jumpTimerRef: { current: null },
        } as unknown as IdeaBoardNavigationContext);
        return { board, nav };
      },
      { wrapper },
    );
    act(() => result.current.nav.completeSelected('toggle'));
    expect(result.current.board.notes.map((note) => note.status)).toEqual([
      'done',
      'done',
      'done',
      'done',
    ]);
    expect(updates).toBe(1);
    act(() => result.current.nav.togglePinSelected());
    expect(updates).toBe(2);
  });

  it('picking a link drops a select-all group, sections included', () => {
    const { result } = renderHook(() => {
      const state = useIdeaBoardSelectionState();
      const nav = useIdeaBoardNavigation({
        board: { sections: [], notes: [], links: [] },
        notesById: new Map(),
        shownRects: new Map(),
        reveal: () => {},
        notify: () => {},
        stageRef: { current: null },
        presentingRef: { current: false },
        multiRef: state.multiRef,
        selectedRef: state.selectedRef,
        setSelectedId: state.setSelectedId,
        setSelectedLink: state.setSelectedLink,
        setMulti: state.setMulti,
        setMultiSections: state.setMultiSections,
        setJumpedId: () => {},
        jumpTimerRef: { current: null },
      } as unknown as IdeaBoardNavigationContext);
      return { state, nav };
    });
    act(() => result.current.nav.selectNotes(['a', 'b'], ['s1', 's2']));
    expect(result.current.state.multiSections).toEqual(['s1', 's2']);
    act(() => result.current.nav.selectLink('link-1'));
    expect(result.current.state.selectedLink).toBe('link-1');
    expect(result.current.state.multi).toEqual([]);
    // A leftover section group would make Delete remove the sections, not the link.
    expect(result.current.state.multiSections).toEqual([]);
  });

  const navWith = (
    board: Record<string, unknown>,
    notes: Array<Record<string, unknown>>,
    extra: Partial<Record<keyof IdeaBoardNavigationContext, unknown>> = {},
  ) =>
    renderHook(() => {
      const state = useIdeaBoardSelectionState();
      return useIdeaBoardNavigation({
        board: { sections: [], links: [], notes, ...board },
        notesById: new Map(notes.map((note) => [note.id, note])),
        shownRects: new Map(),
        reveal: () => {},
        notify: () => {},
        stageRef: { current: null },
        presentingRef: { current: false },
        multiRef: { current: notes.map((note) => note.id) },
        selectedRef: state.selectedRef,
        setSelectedId: state.setSelectedId,
        setSelectedLink: state.setSelectedLink,
        setMulti: state.setMulti,
        setMultiSections: state.setMultiSections,
        setJumpedId: () => {},
        jumpTimerRef: { current: null },
        ...extra,
      } as unknown as IdeaBoardNavigationContext);
    });

  it('pin and done skip cards a commenting guest may not change, and say nothing for them', () => {
    const notes = [
      { id: 'mine', status: 'open', meta: {} },
      { id: 'host', status: 'open', meta: {} },
    ];
    let editable: (id: string) => boolean = (id) => id === 'mine';
    const board = {
      canEdit: true,
      mayEditNote: (id: string) => editable(id),
      checkpoint: vi.fn(),
      updateNote: vi.fn(),
      setNoteMeta: vi.fn(),
    };
    const notify = vi.fn();
    const { result } = navWith(board, notes, { notify });
    act(() => result.current.completeSelected('toggle'));
    expect(board.updateNote.mock.calls.map(([id]) => id)).toEqual(['mine']);
    act(() => result.current.togglePinSelected());
    expect(board.setNoteMeta.mock.calls.map(([id]) => id)).toEqual(['mine']);

    editable = () => false;
    board.checkpoint.mockClear();
    notify.mockClear();
    act(() => result.current.togglePinSelected());
    expect(board.checkpoint).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('jumps to a card whose id needs escaping in a selector', () => {
    const id = 'peer"card';
    const stage = document.createElement('div');
    const query = vi.spyOn(stage, 'querySelector').mockReturnValue(null);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    const { result } = navWith({}, [{ id, x: 0, y: 0, kind: 'idea', meta: {} }], {
      stageRef: { current: stage },
    });
    act(() => result.current.jumpTo(id));
    // A raw quote would make querySelector throw (a peer can write any id).
    expect(query).toHaveBeenCalledWith(`[data-note-id="${CSS.escape(id)}"]`);
    raf.mockRestore();
  });
});
