/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { CodeMirrorEditor } from './CodeMirrorEditor';

describe('CodeMirrorEditor', () => {
  it('names its text field', () => {
    render(<CodeMirrorEditor value="x" />);
    expect(screen.getByRole('textbox', { name: 'Code editor' })).toBeTruthy();
  });

  it('applies a new external buffer without emitting an edit or adding it to undo', () => {
    const onChange = vi.fn();
    const onView = vi.fn<(view: EditorView | null) => void>();
    const { rerender } = render(
      <CodeMirrorEditor value="old task" onChange={onChange} onView={onView} />,
    );
    const view = onView.mock.calls[0]?.[0];
    if (!view) throw new Error('Expected an editor view');

    rerender(<CodeMirrorEditor value="new task" onChange={onChange} onView={onView} />);
    expect(view.state.doc.toString()).toBe('new task');
    expect(onChange).not.toHaveBeenCalled();
    expect(undo(view)).toBe(false);

    act(() => view.dispatch({ changes: { from: 8, insert: '!' } }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('new task!');
  });

  it('decorates lines handed over out of order', () => {
    const { container } = render(
      <CodeMirrorEditor
        value={'a\nb\nc\nd'}
        lang="go"
        lineDecorations={
          new Map([
            [3, 'cm-diff-changed'],
            [1, 'cm-run-debug-line'],
          ])
        }
      />,
    );
    expect(container.querySelector('.cm-diff-changed')).not.toBeNull();
    expect(container.querySelector('.cm-run-debug-line')).not.toBeNull();
  });
});
