import { describe, expect, it, vi } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { clampScrollTop, syncDraftToEditorView } from './syncDraftToEditorView';

describe('syncDraftToEditorView', () => {
  it('restores scroll through CodeMirror measurement phases', () => {
    const scrollDOM = { scrollTop: 250, scrollHeight: 300, clientHeight: 200 };
    let request:
      | {
          read: (view: EditorView) => number;
          write?: (value: number, view: EditorView) => void;
        }
      | undefined;
    const view = {
      state: {
        doc: { toString: () => 'old' },
        selection: { main: { anchor: 2, head: 2 } },
      },
      scrollDOM,
      dispatch: vi.fn(),
      requestMeasure: (next: typeof request) => {
        request = next;
      },
    } as unknown as EditorView;

    expect(syncDraftToEditorView(view, 'new draft')).toBe(true);
    expect(scrollDOM.scrollTop).toBe(250);
    const measured = request!.read(view);
    request!.write?.(measured, view);
    expect(scrollDOM.scrollTop).toBe(100);
  });

  it('clamps scroll to the available range', () => {
    expect(clampScrollTop(250, 300, 200)).toBe(100);
    expect(clampScrollTop(-10, 300, 200)).toBe(0);
  });
});
