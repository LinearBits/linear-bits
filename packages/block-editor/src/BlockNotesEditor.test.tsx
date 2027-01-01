/** @vitest-environment happy-dom */
import { createRef, useEffect, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DOMPurify from 'dompurify';
import { describe, expect, it, vi } from 'vitest';
import { BlockNotesEditor, type BlockEditorHandle } from './BlockNotesEditor';
import FloatingToolbar from './Toolbar';

/**
 * happy-dom's parser hands DOMPurify a body missing its first node when the
 * markup has several (`a<br>b` comes back `<br>b`); browsers do not. Tests that
 * check exact markup pass it through (vitest restores the spy after each test).
 */
function passThroughSanitizer() {
  return vi.spyOn(DOMPurify, 'sanitize').mockImplementation((html) => String(html));
}

function placeCaret(el: HTMLElement, atEnd: boolean) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(!atEnd);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}

describe('BlockNotesEditor', () => {
  it('flushes a pending edit before a version action takes focus', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'Original', props: {} }]);
    render(
      <>
        <BlockNotesEditor value={value} onChange={onChange} flushOnBlur />
        <button tabIndex={0} type="button">
          Save version
        </button>
      </>,
    );
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    const save = screen.getByRole('button', { name: 'Save version' });

    paragraph.innerHTML = 'Latest words';
    fireEvent.input(paragraph);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(paragraph, { relatedTarget: save });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onChange.mock.calls[0]![0])[0].content).toBe('Latest words');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  // A reload or tab close never unmounts, so the typing pause used to lose the last words.
  it('saves a pending edit when the page hides, once even if it then unmounts', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'Original', props: {} }]);
    const { unmount } = render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    paragraph.innerHTML = 'Last words';
    fireEvent.input(paragraph);
    expect(onChange).not.toHaveBeenCalled();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onChange.mock.calls[0]![0])[0].content).toBe('Last words');
    unmount();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('renders an incoming collaborator update without saving the previous value over it', async () => {
    const onChange = vi.fn();
    const first = JSON.stringify([{ id: 'block-1', type: 'paragraph', content: 'First' }]);
    const remote = JSON.stringify([{ id: 'block-1', type: 'paragraph', content: 'From teammate' }]);
    const { rerender } = render(<BlockNotesEditor value={first} onChange={onChange} />);

    rerender(<BlockNotesEditor value={remote} onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Block editor' }).textContent).toContain(
      'From teammate',
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports the editing baseline when a remote update arrives before the local save', async () => {
    const onChange = vi.fn();
    const first = JSON.stringify([{ id: 'block-1', type: 'paragraph', content: 'First' }]);
    const remote = JSON.stringify([{ id: 'block-1', type: 'paragraph', content: 'From teammate' }]);
    const { rerender } = render(<BlockNotesEditor value={first} onChange={onChange} />);
    const paragraph = screen
      .getByRole('group', { name: 'Block editor' })
      .querySelector('[contenteditable="true"]') as HTMLElement;

    paragraph.innerHTML = 'My edit';
    fireEvent.input(paragraph);
    rerender(<BlockNotesEditor value={remote} onChange={onChange} />);

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(JSON.parse(onChange.mock.calls[0]![0])[0].content).toBe('My edit');
    expect(JSON.parse(onChange.mock.calls[0]![1])[0].content).toBe('First');
  });

  it('drops an edit reverted inside the debounce window instead of saving it on unmount', async () => {
    const onChange = vi.fn();
    const first = JSON.stringify([{ id: 'block-1', type: 'paragraph', content: 'First' }]);
    const remote = JSON.stringify([{ id: 'block-1', type: 'paragraph', content: 'From teammate' }]);
    const { rerender, unmount } = render(<BlockNotesEditor value={first} onChange={onChange} />);
    const paragraph = screen
      .getByRole('group', { name: 'Block editor' })
      .querySelector('[contenteditable="true"]') as HTMLElement;

    paragraph.innerHTML = 'Firstx';
    fireEvent.input(paragraph);
    paragraph.innerHTML = 'First';
    fireEvent.input(paragraph);
    rerender(<BlockNotesEditor value={remote} onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Block editor' }).textContent).toContain(
      'From teammate',
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    unmount();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('drops an upload the host refuses before it shows, and keeps saving later edits', async () => {
    const onChange = vi.fn((json: string) => !json.includes('data:'));
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'keep', props: {} },
      { id: 'pdf-1', type: 'pdf', content: '', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const upload = await screen.findByLabelText('Upload PDF');

    const file = new File(['%PDF-1.4'], 'big.pdf', { type: 'application/pdf' });
    fireEvent.change(upload, { target: { files: [file] } });
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.results[0]!.value).toBe(false);
    // Never inserted: the block is still the empty upload placeholder.
    expect(screen.getByLabelText('Upload PDF')).toBeTruthy();
    expect(screen.queryByLabelText('Replace PDF')).toBeNull();

    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    paragraph.innerHTML = 'keep going';
    fireEvent.input(paragraph);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
    const saved = JSON.parse(onChange.mock.calls[1]![0]) as { content: string; props: object }[];
    expect(saved[0]!.content).toBe('keep going');
    expect(saved[1]!.props).toEqual({});
  });

  it('drops an upload read that finishes after the editor closed', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([{ id: 'pdf-1', type: 'pdf', content: '', props: {} }]);
    const { unmount } = render(<BlockNotesEditor value={value} onChange={onChange} />);
    const upload = await screen.findByLabelText('Upload PDF');
    const file = new File(['%PDF-1.4'], 'late.pdf', { type: 'application/pdf' });
    fireEvent.change(upload, { target: { files: [file] } });
    unmount();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('puts the saved blocks back on screen when the host refuses a change', async () => {
    const onChange = vi.fn((json: string) => !json.includes('way too long'));
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'First', props: {} }]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    paragraph.innerHTML = 'First way too long';
    fireEvent.input(paragraph);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(paragraph.innerHTML).toBe('First'));

    paragraph.innerHTML = 'First, fits';
    fireEvent.input(paragraph);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
    expect(JSON.parse(onChange.mock.calls[1]![0])[0].content).toBe('First, fits');
    expect(onChange.mock.results[1]!.value).toBe(true);
  });

  it('Enter adds a line inside a code block; Enter on the empty last line leaves it', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'code-1', type: 'code', content: 'let a = 1', props: { language: 'javascript' } },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    await screen.findByText('JavaScript');
    const code = document.getElementById('editor-block-code-1') as HTMLElement;
    const editables = () => document.querySelectorAll('[contenteditable="true"]').length;
    const caretAtEnd = () => {
      const range = document.createRange();
      range.selectNodeContents(code);
      range.collapse(false);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    };
    const blocksBefore = editables();

    caretAtEnd();
    // `false` = the editor took the key (no paragraph split, no new block).
    expect(fireEvent.keyDown(code, { key: 'Enter' })).toBe(false);
    expect(code.textContent).toBe('let a = 1\n\n');
    expect(editables()).toBe(blocksBefore);

    expect(fireEvent.keyDown(code, { key: 'Enter' })).toBe(false);
    await waitFor(() => expect(editables()).toBe(blocksBefore + 1));
    await waitFor(() => expect(code.innerHTML).toBe('let a = 1'));
  });

  it('Shift+Enter leaves a code block without adding a line', async () => {
    const value = JSON.stringify([
      { id: 'code-1', type: 'code', content: 'x', props: { language: 'javascript' } },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} />);
    await screen.findByText('JavaScript');
    const code = document.getElementById('editor-block-code-1') as HTMLElement;
    const blocksBefore = document.querySelectorAll('[contenteditable="true"]').length;

    expect(fireEvent.keyDown(code, { key: 'Enter', shiftKey: true })).toBe(false);
    await waitFor(() =>
      expect(document.querySelectorAll('[contenteditable="true"]').length).toBe(blocksBefore + 1),
    );
    expect(code.innerHTML).toBe('x');
  });

  it('types `/` and markdown triggers literally inside a code block', async () => {
    const value = JSON.stringify([
      { id: 'code-1', type: 'code', content: '', props: { language: 'javascript' } },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} />);
    await screen.findByText('JavaScript');
    const code = document.getElementById('editor-block-code-1') as HTMLElement;
    // `true` = the browser's default (typing the character) was not prevented.
    expect(fireEvent.keyDown(code, { key: '/' })).toBe(true);
    expect(document.querySelector('.block-editor-slash-menu')).toBeNull();
    code.textContent = '-';
    expect(fireEvent.keyDown(code, { key: ' ' })).toBe(true);
    expect(screen.getByText('JavaScript')).toBeTruthy();
  });
  it('Backspace at the start of a non-empty first paragraph keeps it', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'Meeting notes', props: {} },
      { id: 'p2', type: 'paragraph', content: 'second', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const first = document.getElementById('editor-block-p1') as HTMLElement;

    placeCaret(first, false);
    fireEvent.keyDown(first, { key: 'Backspace' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(document.getElementById('editor-block-p1')?.textContent).toBe('Meeting notes');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Backspace does not merge a paragraph into a divider that never shows text', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'd1', type: 'divider', content: '', props: {} },
      { id: 'p1', type: 'paragraph', content: 'important', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    placeCaret(paragraph, false);
    fireEvent.keyDown(paragraph, { key: 'Backspace' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(document.getElementById('editor-block-p1')?.textContent).toBe('important');
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps a block's comments when it changes type", async () => {
    const onChange = vi.fn();
    const comments = [{ id: 'c1', text: 'check this', user: 'Anonymous', timestamp: 1 }];
    const value = JSON.stringify([
      { id: 'h1', type: 'heading-1', content: 'Title', props: { comments } },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const heading = document.getElementById('editor-block-h1') as HTMLElement;

    // Backspace at the start of a heading turns it into a paragraph.
    placeCaret(heading, false);
    fireEvent.keyDown(heading, { key: 'Backspace' });
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const [saved] = JSON.parse(onChange.mock.calls[0]![0]);
    expect(saved.type).toBe('paragraph');
    expect(saved.props.comments).toEqual(comments);
  });

  it('types a mid-word `/` as text and opens the menu only where a command can start', () => {
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'and', props: {} },
      { id: 'p2', type: 'paragraph', content: '', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} />);
    const word = document.getElementById('editor-block-p1') as HTMLElement;
    placeCaret(word, true);
    // `true` = not prevented: the browser types the slash.
    expect(fireEvent.keyDown(word, { key: '/' })).toBe(true);
    expect(document.querySelector('.block-editor-slash-menu')).toBeNull();

    const empty = document.getElementById('editor-block-p2') as HTMLElement;
    placeCaret(empty, true);
    expect(fireEvent.keyDown(empty, { key: '/' })).toBe(false);
  });

  it('leaves Enter and arrow keys to an IME that is still composing', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'にほん', props: {} },
      { id: 'p2', type: 'paragraph', content: 'next', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const first = document.getElementById('editor-block-p1') as HTMLElement;
    const blocksBefore = document.querySelectorAll('[contenteditable="true"]').length;

    placeCaret(first, true);
    // `true` = not prevented: the key reaches the IME.
    expect(fireEvent.keyDown(first, { key: 'Enter', isComposing: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: 'Enter', keyCode: 229 })).toBe(true);
    expect(fireEvent.keyDown(first, { key: 'ArrowDown', isComposing: true })).toBe(true);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(document.querySelectorAll('[contenteditable="true"]').length).toBe(blocksBefore);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Enter mid-paragraph moves the words after the caret into the new block', async () => {
    passThroughSanitizer();
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'Hello <b>big</b> world', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    const bold = paragraph.querySelector('b')!.firstChild!;
    const range = document.createRange();
    range.setStart(bold, 1);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    expect(fireEvent.keyDown(paragraph, { key: 'Enter' })).toBe(false);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const saved = JSON.parse(onChange.mock.calls.at(-1)![0]);
    expect(saved.map((b: { content: string }) => b.content)).toEqual([
      'Hello <b>b</b>',
      '<b>ig</b> world',
    ]);
  });

  it('pastes copied lines as lines in a code block and a paragraph', async () => {
    passThroughSanitizer();
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'code-1', type: 'code', content: '', props: { language: 'javascript' } },
      { id: 'p1', type: 'paragraph', content: '', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    await screen.findByText('JavaScript');
    // What an IDE or web page puts on the clipboard: a block element per line.
    const paste = (el: HTMLElement, text: string) =>
      fireEvent.paste(el, {
        clipboardData: {
          getData: (type: string) =>
            type === 'text/plain'
              ? text
              : text
                  .split(/\r?\n/)
                  .map((line) => `<div>${line}</div>`)
                  .join(''),
        },
      });

    const code = document.getElementById('editor-block-code-1') as HTMLElement;
    placeCaret(code, true);
    expect(paste(code, 'if (a < b) {\n  go();\n}')).toBe(false);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    placeCaret(paragraph, true);
    expect(paste(paragraph, 'one\r\ntwo')).toBe(false);

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const saved = JSON.parse(onChange.mock.calls.at(-1)![0]);
    expect(saved[0].content).toBe('if (a &lt; b) {<br>  go();<br>}');
    expect(saved[1].content).toBe('one<br>two');
  });

  it('puts the `/` and its filter back as text when the menu closes without a command', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: '', props: {} },
      { id: 'p2', type: 'paragraph', content: '', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const menu = () => document.querySelector('.block-editor-slash-menu');

    const first = document.getElementById('editor-block-p1') as HTMLElement;
    placeCaret(first, true);
    fireEvent.keyDown(first, { key: '/' });
    await waitFor(() => expect(menu()).not.toBeNull());
    // No command has a `9` in its name: the menu gives the text back and closes.
    fireEvent.keyDown(first, { key: 'x' });
    fireEvent.keyDown(first, { key: '9' });
    await waitFor(() => expect(menu()).toBeNull());
    expect(first.textContent).toBe('/x9');

    const second = document.getElementById('editor-block-p2') as HTMLElement;
    placeCaret(second, true);
    fireEvent.keyDown(second, { key: '/' });
    await waitFor(() => expect(menu()).not.toBeNull());
    fireEvent.keyDown(second, { key: 'h' });
    fireEvent.keyDown(second, { key: 'Escape' });
    await waitFor(() => expect(menu()).toBeNull());
    expect(second.textContent).toBe('/h');

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
      const saved = JSON.parse(onChange.mock.calls.at(-1)![0]);
      expect(saved.map((b: { content: string }) => b.content)).toEqual(['/x9', '/h']);
    });
  });

  it('puts the `/` and its filter back when a click or Tab leaves the menu', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: '', props: {} },
      { id: 'p2', type: 'paragraph', content: '', props: {} },
    ]);
    render(
      <>
        <BlockNotesEditor value={value} onChange={onChange} />
        <input aria-label="Title" />
      </>,
    );
    const menu = () => document.querySelector('.block-editor-slash-menu');

    const first = document.getElementById('editor-block-p1') as HTMLElement;
    placeCaret(first, true);
    fireEvent.keyDown(first, { key: '/' });
    await waitFor(() => expect(menu()).not.toBeNull());
    fireEvent.keyDown(first, { key: 'h' });
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(menu()).toBeNull());
    expect(first.textContent).toBe('/h');

    const second = document.getElementById('editor-block-p2') as HTMLElement;
    placeCaret(second, true);
    fireEvent.keyDown(second, { key: '/' });
    await waitFor(() => expect(menu()).not.toBeNull());
    fireEvent.keyDown(second, { key: 't' });
    fireEvent.keyDown(second, { key: 'Tab' });
    await waitFor(() => expect(menu()).toBeNull());
    expect(second.textContent).toBe('/t');
    // Keys typed in the next field are that field's, not the closed menu's.
    expect(fireEvent.keyDown(screen.getByRole('textbox', { name: 'Title' }), { key: 'x' })).toBe(
      true,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
      const saved = JSON.parse(onChange.mock.calls.at(-1)![0]);
      expect(saved.map((b: { content: string }) => b.content)).toEqual(['/h', '/t']);
    });
  });

  it('saves bold, italic, underline, and strikethrough/redline tags instead of stripping them', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'hello', props: {} }]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    // What the browser's bold/italic/underline/strikethrough commands write.
    paragraph.innerHTML =
      'hello <b>bold</b> <i>big</i> <u>world</u> <s>old</s> <del>struck</del> <ins>new</ins>';
    fireEvent.input(paragraph);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const saved = JSON.parse(onChange.mock.calls[0]![0])[0].content as string;
    expect(saved).toContain('<b>bold</b>');
    expect(saved).toContain('<i>big</i>');
    expect(saved).toContain('<u>world</u>');
    expect(saved).toContain('<s>old</s>');
    expect(saved).toContain('<del>struck</del>');
    expect(saved).toContain('<ins>new</ins>');
  });

  it('preserves strikethrough and redline markup when EditableContent renders initial or synced blocks', () => {
    const value = JSON.stringify([
      {
        id: 'p-redline',
        type: 'paragraph',
        content: 'Keep <s>struck</s> <del>removed</del> <ins>added</ins>',
        props: {},
      },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} />);
    const paragraph = document.getElementById('editor-block-p-redline') as HTMLElement;
    expect(paragraph.innerHTML).toContain('<s>struck</s>');
    expect(paragraph.innerHTML).toContain('<del>removed</del>');
    expect(paragraph.innerHTML).toContain('<ins>added</ins>');
  });

  it('hides mutating block side controls in readOnly mode', () => {
    const value = JSON.stringify([
      { id: 'p-ro', type: 'paragraph', content: 'Read only text', props: {} },
    ]);
    const { container } = render(<BlockNotesEditor value={value} onChange={vi.fn()} readOnly />);
    expect(container.querySelector('.block-side-controls')).toBeNull();
  });

  it('preserves block indentation when converting block type via markdown shortcut or Turn into', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'b-indent', type: 'paragraph', content: '-', props: { indent: 2 } },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const blockEl = document.getElementById('editor-block-b-indent') as HTMLElement;
    placeCaret(blockEl, true);
    fireEvent.keyDown(blockEl, { key: ' ' });
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const [saved] = JSON.parse(onChange.mock.calls[0]![0]);
    expect(saved.type).toBe('bullet-list');
    expect(saved.props.indent).toBe(2);
  });

  it('Code wraps the selection instead of deleting it, and Strike & replace inserts speculative redline markup', () => {
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    const host = document.createElement('div');
    host.textContent = 'a < b';
    document.body.appendChild(host);
    const range = document.createRange();
    range.selectNodeContents(host);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const onClose = vi.fn();
    render(<FloatingToolbar position={{ top: 0, left: 0 }} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(execCommand).toHaveBeenCalledWith('insertHTML', false, '<code>a &lt; b</code>');

    fireEvent.click(screen.getByRole('button', { name: 'Strike & replace (speculate)' }));
    fireEvent.change(screen.getByLabelText('Replacement words'), {
      target: { value: 'a <= b' },
    });
    fireEvent.change(screen.getByLabelText('Audit comment for replacement'), {
      target: { value: 'Check boundary' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Speculate' }));
    expect(execCommand).toHaveBeenLastCalledWith(
      'insertHTML',
      false,
      '{~~a &lt; b~&gt;a &lt;= b|Check boundary~~}',
    );
    expect(onClose).toHaveBeenCalled();
    host.remove();
  });

  it('uses compact padding, hides the status bar in compact mode, and portals the slash menu to document.body', () => {
    const { container } = render(<BlockNotesEditor value="" onChange={() => {}} compact />);
    const editor = container.querySelector('[aria-label="Block editor"]')!;
    expect(editor.className).toContain('ps-14');
    expect(editor.className).toContain('pe-3');
    expect(editor.className).toContain('py-2');
    expect(container.textContent).not.toContain('min read');

    const block = container.querySelector<HTMLElement>('[id^="editor-block-"]')!;
    fireEvent.keyDown(block, { key: '/' });
    const slashMenu = document.body.querySelector('[data-slash-menu]');
    expect(slashMenu).not.toBeNull();
    expect(container.contains(slashMenu)).toBe(false);
  });

  it('flushes a pending edit on demand, before the host saves from its own state', () => {
    const onChange = vi.fn();
    const ref = createRef<BlockEditorHandle>();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'Original', props: {} }]);
    render(<BlockNotesEditor ref={ref} value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    paragraph.innerHTML = 'Latest words';
    fireEvent.input(paragraph);
    expect(onChange).not.toHaveBeenCalled();
    act(() => ref.current!.flush());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onChange.mock.calls[0]![0])[0].content).toBe('Latest words');
  });

  it('saves a pending edit through the editable host when readOnly turns on', async () => {
    const onChange = vi.fn();
    const whileReadOnly = vi.fn();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'Original', props: {} }]);
    const { rerender } = render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    paragraph.innerHTML = 'Typed before Save';
    fireEvent.input(paragraph);
    rerender(<BlockNotesEditor value={value} onChange={whileReadOnly} readOnly />);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onChange.mock.calls[0]![0])[0].content).toBe('Typed before Save');
    expect(whileReadOnly).not.toHaveBeenCalled();
  });

  it('shows an update that arrived during the debounce once the host refuses the edit', async () => {
    const onChange = vi.fn(() => false);
    const first = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'First', props: {} }]);
    const remote = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'From teammate', props: {} },
    ]);
    const { rerender } = render(<BlockNotesEditor value={first} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;

    paragraph.innerHTML = 'My edit';
    fireEvent.input(paragraph);
    rerender(<BlockNotesEditor value={remote} onChange={onChange} />);

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(document.getElementById('editor-block-p1')!.textContent).toBe('From teammate'),
    );
  });

  it('keeps reporting edits after a keystroke lands in the same commit as a host update', async () => {
    const onChange = vi.fn();
    const first = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'First', props: {} }]);
    const remote = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'From teammate', props: {} },
    ]);
    // Runs after the editor's own sync effect: the keystroke is queued behind it.
    function Host({ value }: { value: string }) {
      useEffect(() => {
        if (value === first) return;
        const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
        paragraph.innerHTML = 'From teammate, plus mine';
        fireEvent.input(paragraph);
      }, [value]);
      return <BlockNotesEditor value={value} onChange={onChange} />;
    }
    const { rerender } = render(<Host value={first} />);
    rerender(<Host value={remote} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    paragraph.innerHTML = 'A later edit';
    fireEvent.input(paragraph);
    await waitFor(() =>
      expect(JSON.parse(onChange.mock.lastCall![0])[0].content).toBe('A later edit'),
    );
  });

  it('preserves undo/redo history and skips JSON.parse when a checklist toggle echoes back from a controlled host', async () => {
    const initialJson = JSON.stringify([
      {
        id: 'todo-1',
        type: 'check-list',
        content: 'Write regression test',
        checked: false,
        props: { checked: false },
      },
    ]);
    const receivedArgs: number[] = [];

    function ControlledHost() {
      const [json, setJson] = useState(initialJson);
      return (
        <BlockNotesEditor
          value={json}
          onChange={function handleOneArg(nextJson: string) {
            receivedArgs.push(arguments.length);
            setJson(nextJson);
          }}
        />
      );
    }

    render(<ControlledHost />);
    const parseSpy = vi.spyOn(JSON, 'parse');

    try {
      const checkbox = screen.getByRole('checkbox', { name: 'Mark as done' });
      fireEvent.click(checkbox);

      await waitFor(() => expect(receivedArgs).toEqual([1]));
      expect(
        screen.getByRole('checkbox', { name: 'Mark as not done' }).getAttribute('aria-checked'),
      ).toBe('true');
      // Controlled echo reused emittedRef.current.blocks without re-parsing JSON.
      expect(parseSpy).not.toHaveBeenCalled();

      // Undo must still restore the unchecked checklist state after the controlled save echo.
      const editable = document.getElementById('editor-block-todo-1') as HTMLElement;
      fireEvent.keyDown(editable, { key: 'z', metaKey: true });
      await waitFor(() =>
        expect(
          screen.getByRole('checkbox', { name: 'Mark as done' }).getAttribute('aria-checked'),
        ).toBe('false'),
      );
    } finally {
      parseSpy.mockRestore();
    }
  });
});
