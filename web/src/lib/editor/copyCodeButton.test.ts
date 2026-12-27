/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import { copyCodeButton } from './copyCodeButton';

const copyText = vi.hoisted(() => vi.fn(async (_text: string) => true));
vi.mock('@linearbits/shared/browser/clipboard', () => ({ copyText }));

let view: EditorView | null = null;

function mount(doc: string): EditorView {
  view = new EditorView({ doc, extensions: [copyCodeButton()], parent: document.body });
  return view;
}

const button = (editor: EditorView) =>
  editor.dom.querySelector<HTMLButtonElement>('button.cm-copy-code');

afterEach(() => {
  view?.destroy();
  view = null;
  copyText.mockClear();
});

describe('copyCodeButton', () => {
  it('copies the whole document and confirms', async () => {
    const editor = mount('System.out.println(1);');
    const copy = button(editor)!;
    expect(copy.getAttribute('aria-label')).toBe('Copy code');
    copy.click();
    await vi.waitFor(() => expect(copy.getAttribute('aria-label')).toBe('Code copied'));
    expect(copyText).toHaveBeenCalledWith('System.out.println(1);');
    expect(copy.hasAttribute('data-copied')).toBe(true);
  });

  it('says so when the copy fails', async () => {
    copyText.mockResolvedValueOnce(false);
    const copy = button(mount('x'))!;
    copy.click();
    await vi.waitFor(() => expect(copy.getAttribute('aria-label')).toBe('Could not copy code'));
    expect(copy.textContent).toBe('Copy failed');
    expect(copy.hasAttribute('data-copied')).toBe(false);
  });

  it('hides on an empty document and leaves with the editor', () => {
    const editor = mount('');
    expect(button(editor)!.hidden).toBe(true);
    editor.dispatch({ changes: { from: 0, insert: 'x' } });
    expect(button(editor)!.hidden).toBe(false);
    editor.destroy();
    expect(document.querySelector('.cm-copy-code')).toBeNull();
  });
});
