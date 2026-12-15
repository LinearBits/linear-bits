/**
 * @vitest-environment happy-dom
 */
import { useEffect, useRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { history, undoDepth } from '@codemirror/commands';
import type { SubDocSyncResult } from '@/surfaces/collaboration/collab/sync/useSubDocSync';
import { STORAGE_KEYS } from '@/store/storageKeys';

let view: EditorView | null = null;

// Mirrors CodeMirrorEditor's contract: build from `value` once, hand out the view,
// and (in a passive effect) replace the whole document when `value` differs.
vi.mock('@/components/code/CodeMirrorEditor', () => ({
  CodeMirrorEditor: ({
    value,
    onView,
    lineNumbers,
  }: {
    value: string;
    onView?: (v: EditorView | null) => void;
    lineNumbers?: boolean;
  }) => {
    const host = useRef<HTMLDivElement>(null);
    useEffect(() => {
      view = new EditorView({
        parent: host.current!,
        state: EditorState.create({ doc: value, extensions: [history()] }),
      });
      onView?.(view);
      return () => view?.destroy();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => {
      if (view && value !== view.state.doc.toString()) {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
      }
    }, [value]);
    return <div ref={host} data-testid="mock-code-editor" data-line-numbers={lineNumbers} />;
  },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ isCollaborating: true, isHost: false }),
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasSubDocs: () => ({ emitSubDoc: vi.fn() }),
}));

let sync: SubDocSyncResult;
vi.mock('@/surfaces/collaboration/collab/sync/SubDocSyncProvider', () => ({
  useSubDocSyncContext: () => sync,
}));

const { CollabCodeStudioBody, codeFilename } = await import('./CollabCodeStudio');

beforeEach(() => {
  localStorage.clear();
  view = null;
});

function syncWith(text: string): SubDocSyncResult {
  return {
    payload: { text, language: 'go' },
    setPayload: vi.fn(),
    readOnly: false,
    isLive: true,
    locked: false,
    setLocked: vi.fn(),
    dark: false,
    rev: 0,
    remoteCursors: [],
  };
}

describe('CollabCodeStudioBody remote text', () => {
  it("applies a peer's edit as one span, keeping the caret and the undo history", async () => {
    sync = syncWith('func main() {}\n');
    const { rerender } = render(<CollabCodeStudioBody />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(view).not.toBeNull();
    const v = view!;
    // Local typing: one undoable step, caret after it.
    act(() => {
      v.dispatch({ changes: { from: 14, insert: 'x' }, selection: EditorSelection.cursor(15) });
    });
    const depth = undoDepth(v.state);
    sync = syncWith('package main\n\nfunc main() {}x\n');

    rerender(<CollabCodeStudioBody />);

    expect(v.state.doc.toString()).toBe('package main\n\nfunc main() {}x\n');
    expect(v.state.selection.main.head).toBe(15 + 'package main\n\n'.length);
    expect(undoDepth(v.state)).toBe(depth);
  });

  it('keeps readable code display controls inside the editor pane', async () => {
    sync = syncWith('func main() {}\n');
    render(<CollabCodeStudioBody />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByLabelText('Code font size 14 pixels')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Increase code font size' }));
    expect(screen.getByLabelText('Code font size 15 pixels')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Wrap on' }));
    expect(screen.getByRole('button', { name: 'Wrap off' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hide line numbers' }));
    expect(screen.getByTestId('mock-code-editor').getAttribute('data-line-numbers')).toBe('false');
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEYS.INTERVIEW_CODE_DISPLAY) ?? '{}'),
    ).toMatchObject({
      fontSize: 15,
      wrap: false,
      lineNumbers: false,
    });
  });

  it('labels each open Go-to-line input on its own when two editors share a board', async () => {
    sync = syncWith('first\nsecond\nthird');
    render(
      <>
        <CollabCodeStudioBody />
        <CollabCodeStudioBody />
      </>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    for (const button of screen.getAllByRole('button', { name: 'Go to code line' })) {
      fireEvent.click(button);
    }
    const inputs = screen.getAllByLabelText('Go to line');
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).not.toBe(inputs[1]);
    expect(inputs[0]!.id).not.toBe(inputs[1]!.id);
  });

  it('offers navigation, editing, and export tools with a working line jump', async () => {
    sync = syncWith('first\nsecond\nthird');
    render(<CollabCodeStudioBody />);
    await act(async () => {
      await Promise.resolve();
    });
    for (const name of [
      'Find and replace in code',
      'Go to code line',
      'Format code',
      'Undo code edit',
      'Redo code edit',
      'Download code file',
    ])
      expect(screen.getByRole('button', { name })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go to code line' }));
    fireEvent.change(screen.getByLabelText('Go to line'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /^Go$/ }));
    expect(view?.state.selection.main.head).toBe('first\nsecond\n'.length);
    expect(screen.getByLabelText('Line 3, column 1')).toBeTruthy();
    expect(codeFilename('typescript')).toBe('interview-solution.ts');
  });
});
