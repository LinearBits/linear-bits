// @vitest-environment happy-dom
import { createRef } from 'react';
import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { CodeRecallEditor } from './CodeRecallEditor';

const reference = 'package main\n\nfunc solve() {\n}\n';

describe('CodeRecallEditor draft syncs', () => {
  it('does not route a programmatic draft restore through onDraftChange', async () => {
    const onDraftChange = vi.fn((next: string) => next);
    const draftViewRef = createRef<EditorView | null>() as { current: EditorView | null };
    const props = {
      reference,
      lang: 'go',
      showRunBar: false,
      onDraftChange,
      draftViewRef,
    };
    const { rerender } = render(<CodeRecallEditor {...props} draft="" />);
    await act(async () => {});

    // A restored draft (item switch back, cross-tab adoption) arrives through the prop.
    rerender(<CodeRecallEditor {...props} draft={'package main\nfunx'} />);
    await act(async () => {});
    expect(draftViewRef.current?.state.doc.toString()).toBe('package main\nfunx');
    expect(onDraftChange).not.toHaveBeenCalled();

    // Learner typing still goes through the handler.
    act(() => {
      const view = draftViewRef.current!;
      view.dispatch({
        changes: { from: view.state.doc.length, insert: 'c' },
        userEvent: 'input.type',
      });
    });
    expect(onDraftChange).toHaveBeenCalledWith('package main\nfunxc');
  });
});
