/** @vitest-environment happy-dom */
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BoxIcon } from 'lucide-react';
import DOMPurify from 'dompurify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import BlockEditor from './BlockEditor';
import { BlockNotesEditor } from './BlockNotesEditor';
import { EditableContent } from './EditableContent';
import { blockRegistry } from './blockRegistry';
import type { Block } from './types';

afterEach(cleanup);

/** happy-dom's parser drops the first of several nodes on DOMPurify's way through. */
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

const nextFrame = () =>
  act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
  });

const lastSaved = (onChange: ReturnType<typeof vi.fn>) =>
  JSON.parse(onChange.mock.lastCall![0]) as Block[];

const grips = () => screen.getAllByRole('button', { name: 'Drag to reorder or click for options' });

describe('BlockEditor core', () => {
  it('puts the caret back where it was when the block drops markup it cannot keep', () => {
    passThroughSanitizer();
    const { rerender } = render(
      <EditableContent id="b1" className="" placeholder="" content="x" />,
    );
    const el = document.getElementById('b1')!;
    // What a rich paste leaves in the DOM before the block saves it cleaned.
    el.innerHTML = 'ab<font>cd</font>ef';
    const range = document.createRange();
    range.setStart(el.querySelector('font')!.firstChild!, 1);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    rerender(<EditableContent id="b1" className="" placeholder="" content="abcdef" />);
    expect(el.innerHTML).toBe('abcdef');
    const caret = window.getSelection()!.getRangeAt(0);
    expect(caret.startContainer).toBe(el.firstChild);
    expect(caret.startOffset).toBe(3);
  });

  it('cleans a one-line rich paste before it reaches the block', async () => {
    const onChange = vi.fn();
    const html = '<span style="color:red">just <b>one</b></span><img src="x.png">';
    // happy-dom's DOMPurify keeps tags a browser's drops: stand in for its result.
    const sanitize = vi
      .spyOn(DOMPurify, 'sanitize')
      .mockImplementation((markup) => (markup === html ? 'just <b>one</b>' : String(markup)));
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: '', props: {} }]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    placeCaret(paragraph, true);

    const notPrevented = fireEvent.paste(paragraph, {
      clipboardData: { getData: (type: string) => (type === 'text/html' ? html : 'just one') },
    });
    expect(notPrevented).toBe(false);
    expect(sanitize).toHaveBeenCalledWith(
      html,
      expect.objectContaining({ ALLOWED_ATTR: ['href'] }),
    );
    expect(paragraph.innerHTML).toBe('just <b>one</b>');
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(lastSaved(onChange)[0]!.content).toBe('just <b>one</b>');
  });

  it('lets a mouse drag start from the grip and opens the block menu on click', async () => {
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'one', props: {} },
      { id: 'p2', type: 'paragraph', content: 'two', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} />);
    const [grip] = grips();

    // The menu used to cancel pointerdown, and the browser then sent no mousedown.
    expect(fireEvent.pointerDown(grip!, { button: 0, pointerType: 'mouse' })).toBe(true);
    expect(screen.queryByText('Duplicate block')).toBeNull();
    fireEvent.click(grip!);
    expect(await screen.findByText('Duplicate block')).toBeTruthy();
  });

  it('read-only: Enter and Space reach buttons; typing keys are still stopped', async () => {
    const value = JSON.stringify([
      { id: 't1', type: 'toggle', content: 'Details', props: { isOpen: true, body: 'hidden' } },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} readOnly />);
    const button = await screen.findByRole('button', { name: 'Collapse toggle' });
    expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(button, { key: ' ' })).toBe(true);
    expect(fireEvent.keyDown(document.getElementById('editor-block-t1')!, { key: 'x' })).toBe(
      false,
    );
    expect(fireEvent.keyDown(screen.getByLabelText('Toggle content'), { key: 'Backspace' })).toBe(
      false,
    );
  });

  it('leaves keys to an IME composing inside the slash menu and files the committed text', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: '', props: {} }]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const menu = () => document.querySelector('.block-editor-slash-menu');
    const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
    placeCaret(paragraph, true);
    fireEvent.keyDown(paragraph, { key: '/' });
    await waitFor(() => expect(menu()).not.toBeNull());

    // `true` = not taken: the IME gets the key.
    expect(fireEvent.keyDown(paragraph, { key: 'Enter', isComposing: true })).toBe(true);
    expect(fireEvent.keyDown(paragraph, { key: 'Enter', keyCode: 229 })).toBe(true);
    expect(fireEvent.keyDown(paragraph, { key: 'ArrowDown', isComposing: true })).toBe(true);
    expect(menu()).not.toBeNull();

    // The IME commits into the block; while the menu is open that text is its filter.
    paragraph.textContent = 'にほん';
    placeCaret(paragraph, true);
    // happy-dom has no CompositionEvent.
    const committed = new Event('compositionend', { bubbles: true });
    Object.defineProperty(committed, 'data', { value: 'にほん' });
    act(() => {
      paragraph.dispatchEvent(committed);
    });
    await waitFor(() => expect(menu()).toBeNull());
    expect(paragraph.textContent).toBe('/にほん');
    await waitFor(() => expect(lastSaved(onChange)[0]).toMatchObject({ type: 'paragraph' }));
  });

  it('ArrowUp/Down move between lines inside a block and leave it only from its edge line', async () => {
    passThroughSanitizer();
    const value = JSON.stringify([
      { id: 'p0', type: 'paragraph', content: 'above', props: {} },
      { id: 'p1', type: 'paragraph', content: 'line one<br>line two', props: {} },
      { id: 'p2', type: 'paragraph', content: 'below', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={vi.fn()} />);
    const lines = document.getElementById('editor-block-p1') as HTMLElement;

    placeCaret(lines, true);
    // `true` = not taken: the browser moves the caret up a line.
    expect(fireEvent.keyDown(lines, { key: 'ArrowUp' })).toBe(true);
    expect(fireEvent.keyDown(lines, { key: 'ArrowDown' })).toBe(false);
    await nextFrame();
    expect(document.activeElement?.id).toBe('editor-block-p2');

    placeCaret(lines, false);
    expect(fireEvent.keyDown(lines, { key: 'ArrowDown' })).toBe(true);
    expect(fireEvent.keyDown(lines, { key: 'ArrowUp' })).toBe(false);
    await nextFrame();
    expect(document.activeElement?.id).toBe('editor-block-p0');
    // Going up lands on the block's last line, not its start.
    const caret = window.getSelection()!.getRangeAt(0);
    const after = document.createRange();
    after.selectNodeContents(document.getElementById('editor-block-p0')!);
    after.setStart(caret.startContainer, caret.startOffset);
    expect(after.toString()).toBe('');
  });

  it("keeps a host's own props when a block changes type", async () => {
    const onChange = vi.fn();
    const preservedPageData = { title: 'Headline', subtitle: 'Sub' };
    const value = JSON.stringify([
      {
        id: 'h1',
        type: 'heading-1',
        content: 'Headline',
        props: { pagePluginId: 'hero', pageNodeId: 'node-1', preservedPageData },
      },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const heading = document.getElementById('editor-block-h1') as HTMLElement;

    placeCaret(heading, false);
    fireEvent.keyDown(heading, { key: 'Backspace' });
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const [saved] = lastSaved(onChange);
    expect(saved!.type).toBe('paragraph');
    expect(saved!.props).toMatchObject({
      pagePluginId: 'hero',
      pageNodeId: 'node-1',
      preservedPageData,
    });
  });

  it('a slash command for a non-text block goes below words already typed, not over them', async () => {
    const onChange = vi.fn();
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'Key takeaway ', props: {} },
      { id: 'p2', type: 'paragraph', content: '', props: {} },
    ]);
    render(<BlockNotesEditor value={value} onChange={onChange} />);
    const menu = () => document.querySelector('.block-editor-slash-menu');
    const choose = async (el: HTMLElement, filter: string) => {
      placeCaret(el, true);
      fireEvent.keyDown(el, { key: '/' });
      await waitFor(() => expect(menu()).not.toBeNull());
      for (const key of filter) fireEvent.keyDown(el, { key });
      fireEvent.keyDown(el, { key: 'Enter' });
      await waitFor(() => expect(menu()).toBeNull());
    };

    await choose(document.getElementById('editor-block-p1') as HTMLElement, 'divider');
    // An empty block is still turned into the command's block in place.
    await choose(document.getElementById('editor-block-p2') as HTMLElement, 'divider');
    await waitFor(() =>
      expect(lastSaved(onChange).map((b) => [b.type, b.content])).toEqual([
        ['paragraph', 'Key takeaway '],
        ['divider', ''],
        ['divider', ''],
      ]),
    );
  });

  describe('undo', () => {
    const value = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'one', props: {} },
      { id: 'p2', type: 'paragraph', content: 'two', props: {} },
    ]);
    const undo = (el: Element, shiftKey = false) =>
      fireEvent.keyDown(el, { key: shiftKey ? 'Z' : 'z', metaKey: true, shiftKey });

    it('brings back a deleted block after later typing, and redoes', async () => {
      const onChange = vi.fn();
      render(<BlockNotesEditor value={value} onChange={onChange} />);
      fireEvent.click(grips()[1]!);
      fireEvent.click(await screen.findByText('Delete block'));
      await waitFor(() => expect(document.getElementById('editor-block-p2')).toBeNull());
      await waitFor(() => expect(lastSaved(onChange).map((b) => b.content)).toEqual(['one']));
      const first = document.getElementById('editor-block-p1') as HTMLElement;
      first.innerHTML = 'one!';
      fireEvent.input(first);

      expect(undo(first)).toBe(false);
      await waitFor(() => expect(first.textContent).toBe('one'));
      expect(document.getElementById('editor-block-p2')).toBeNull();
      undo(first);
      await waitFor(() =>
        expect(document.getElementById('editor-block-p2')?.textContent).toBe('two'),
      );
      await waitFor(() =>
        expect(lastSaved(onChange).map((b) => b.content)).toEqual(['one', 'two']),
      );

      undo(first, true);
      await waitFor(() => expect(document.getElementById('editor-block-p2')).toBeNull());
    });

    it('leaves ⌘Z in a form field to the field, and forgets steps a host value replaced', async () => {
      const onChange = vi.fn();
      const { rerender } = render(
        <BlockNotesEditor
          value={JSON.stringify([
            { id: 't1', type: 'toggle', content: 'Title', props: { isOpen: true, body: 'b' } },
          ])}
          onChange={onChange}
        />,
      );
      expect(undo(screen.getByLabelText('Toggle content'))).toBe(true);

      const title = document.getElementById('editor-block-t1') as HTMLElement;
      title.innerHTML = 'Title, edited';
      fireEvent.input(title);
      await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
      rerender(<BlockNotesEditor value={value} onChange={onChange} />);
      const first = document.getElementById('editor-block-p1') as HTMLElement;
      undo(first);
      await settle();
      expect(first.textContent).toBe('one');
      expect(document.getElementById('editor-block-t1')).toBeNull();
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('rendering', () => {
    const COUNTED = 'counted-test-block';
    let renders = 0;
    let registration: { dispose: () => void };
    beforeAll(() => {
      registration = blockRegistry.register({
        type: COUNTED,
        label: 'Counted',
        desc: 'Counts its renders',
        icon: BoxIcon,
        category: 'Data & Layout',
        Renderer: () => {
          renders += 1;
          return <div>counted</div>;
        },
      });
    });
    afterAll(() => registration.dispose());

    it('a keystroke re-renders only the block it changed', () => {
      const blocks: Block[] = [
        { id: 'p1', type: 'paragraph', content: 'one', props: {} },
        { id: 'c1', type: COUNTED, content: '', props: {} },
      ];
      render(<BlockEditor value={blocks} onChange={vi.fn()} />);
      const settled = renders;
      const paragraph = document.getElementById('editor-block-p1') as HTMLElement;
      paragraph.innerHTML = 'one more';
      fireEvent.input(paragraph);
      paragraph.innerHTML = 'one more word';
      fireEvent.input(paragraph);
      expect(renders).toBe(settled);
    });

    it('still numbers a list item added below', async () => {
      render(
        <BlockEditor
          value={[{ id: 'n1', type: 'numbered-list', content: 'first', props: {} }]}
          onChange={vi.fn()}
        />,
      );
      const item = document.getElementById('editor-block-n1') as HTMLElement;
      placeCaret(item, true);
      fireEvent.keyDown(item, { key: 'Enter' });
      expect(await screen.findByText('2.')).toBeTruthy();
    });
  });

  describe('several editors and scoped blocks', () => {
    const SCOPED = 'scoped-test-block';
    const SEEDED = 'seeded-test-block';
    const DUPLICATED = 'duplicated-test-block';
    const seededDefaults = { items: [] as string[] };
    let registrations: { dispose: () => void }[] = [];
    beforeAll(() => {
      registrations = [
        blockRegistry.register({
          type: SCOPED,
          label: 'Scoped Test',
          desc: 'Only in its scope',
          icon: BoxIcon,
          category: 'Data & Layout',
          scope: 'scoped-test',
          markdownShortcut: '%%',
          Renderer: () => <div>scoped</div>,
        }),
        blockRegistry.register({
          type: DUPLICATED,
          label: 'Duplicated Test',
          desc: 'Drops its address on copy',
          icon: BoxIcon,
          category: 'Data & Layout',
          duplicateProps: ({ stop: _stop, ...rest }) => rest,
          Renderer: () => <div>duplicated</div>,
        }),
        blockRegistry.register({
          type: SEEDED,
          label: 'Seeded Test',
          desc: 'Has default props',
          icon: BoxIcon,
          category: 'Data & Layout',
          props: seededDefaults,
          Renderer: () => <div>seeded</div>,
        }),
      ];
    });
    afterAll(() => registrations.forEach((r) => r.dispose()));

    it('moves the caret within its own editor when the same note is open twice', async () => {
      const value: Block[] = [
        { id: 'p1', type: 'paragraph', content: 'one', props: {} },
        { id: 'p2', type: 'paragraph', content: 'two', props: {} },
      ];
      render(
        <>
          <BlockEditor value={value} onChange={vi.fn()} />
          <BlockEditor value={value} onChange={vi.fn()} />
        </>,
      );
      const second = (id: string) => document.querySelectorAll(`[id="editor-block-${id}"]`)[1]!;
      placeCaret(second('p1') as HTMLElement, true);
      expect(fireEvent.keyDown(second('p1'), { key: 'ArrowDown' })).toBe(false);
      await nextFrame();
      expect(document.activeElement).toBe(second('p2'));
    });

    it('turns a markdown shortcut into a scoped block only in that scope', () => {
      const value: Block[] = [{ id: 'p1', type: 'paragraph', content: '%%', props: {} }];
      const { unmount } = render(<BlockEditor value={value} onChange={vi.fn()} />);
      const typed = () => document.getElementById('editor-block-p1') as HTMLElement;
      expect(fireEvent.keyDown(typed(), { key: ' ' })).toBe(true);
      unmount();
      render(<BlockEditor value={value} onChange={vi.fn()} scope="scoped-test" />);
      expect(fireEvent.keyDown(typed(), { key: ' ' })).toBe(false);
    });

    it('seeds a block inserted from the slash menu with its own copy of the defaults', async () => {
      const onChange = vi.fn();
      render(
        <BlockEditor
          value={[{ id: 'p1', type: 'paragraph', content: '', props: {} }]}
          onChange={onChange}
        />,
      );
      const el = document.getElementById('editor-block-p1') as HTMLElement;
      placeCaret(el, true);
      fireEvent.keyDown(el, { key: '/' });
      await waitFor(() =>
        expect(document.querySelector('.block-editor-slash-menu')).not.toBeNull(),
      );
      for (const key of 'seeded test') fireEvent.keyDown(el, { key });
      fireEvent.keyDown(el, { key: 'Enter' });
      await waitFor(() => expect(onChange).toHaveBeenCalled());
      const [saved] = onChange.mock.lastCall![0] as Block[];
      expect(saved!.type).toBe(SEEDED);
      expect(saved!.props).toEqual(seededDefaults);
      expect(saved!.props).not.toBe(seededDefaults);
      expect(saved!.props!.items).not.toBe(seededDefaults.items);
    });

    it('Backspace with no selection range leaves the block alone', () => {
      const errors: unknown[] = [];
      const onError = (event: ErrorEvent) => {
        errors.push(event.error);
        event.preventDefault();
      };
      window.addEventListener('error', onError);
      try {
        render(
          <BlockEditor
            value={[{ id: 'p1', type: 'paragraph', content: 'text', props: {} }]}
            onChange={vi.fn()}
          />,
        );
        window.getSelection()!.removeAllRanges();
        const el = document.getElementById('editor-block-p1') as HTMLElement;
        expect(() => fireEvent.keyDown(el, { key: 'Backspace' })).not.toThrow();
        expect(errors).toEqual([]);
      } finally {
        window.removeEventListener('error', onError);
      }
    });

    it('lets a block type choose the props its duplicate keeps', async () => {
      const onChange = vi.fn();
      render(
        <BlockEditor
          value={[{ id: 'd1', type: DUPLICATED, content: '', props: { stop: 3, room: 'Hall' } }]}
          onChange={onChange}
        />,
      );
      fireEvent.click(grips()[0]!);
      fireEvent.click(await screen.findByText('Duplicate block'));
      await waitFor(() => expect(onChange).toHaveBeenCalled());
      const saved = onChange.mock.lastCall![0] as Block[];
      expect(saved.map((block) => block.props)).toEqual([
        { stop: 3, room: 'Hall' },
        { room: 'Hall' },
      ]);
    });

    it('keeps a re-registered block type when the earlier registration is disposed', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const plugin = { type: 'override-test-block', desc: '', icon: BoxIcon, category: 'Basic' };
      const first = blockRegistry.register({ ...plugin, label: 'First' });
      const second = blockRegistry.register({ ...plugin, label: 'Second' });
      first.dispose();
      expect(blockRegistry.get('override-test-block')?.label).toBe('Second');
      second.dispose();
      expect(blockRegistry.get('override-test-block')).toBeUndefined();
    });

    it('groups the blocks under one label instead of one textbox with a region per block', () => {
      render(
        <BlockEditor
          value={[
            { id: 'p1', type: 'paragraph', content: 'one', props: {} },
            { id: 'p2', type: 'paragraph', content: 'two', props: {} },
          ]}
          onChange={vi.fn()}
        />,
      );
      expect(screen.getByRole('group', { name: 'Block editor' })).toBeTruthy();
      expect(screen.queryByRole('textbox', { name: 'Block editor' })).toBeNull();
      expect(screen.queryAllByRole('region')).toHaveLength(0);
    });

    it('releases a deleted block’s upload once', async () => {
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      render(
        <StrictMode>
          <BlockEditor
            value={[
              { id: 'p1', type: 'paragraph', content: 'one', props: {} },
              { id: 'p2', type: 'paragraph', content: '', props: { url: 'blob:upload-1' } },
            ]}
            onChange={vi.fn()}
          />
        </StrictMode>,
      );
      fireEvent.click(grips()[1]!);
      fireEvent.click(await screen.findByText('Delete block'));
      await waitFor(() => expect(document.getElementById('editor-block-p2')).toBeNull());
      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:upload-1');
    });
  });

  describe('keys', () => {
    const typed = (id: string) => document.getElementById(`editor-block-${id}`) as HTMLElement;

    it('converts a markdown shortcut only in a paragraph, on the text before the caret', async () => {
      const onChange = vi.fn();
      render(
        <BlockEditor
          value={[
            { id: 'c1', type: 'callout', content: '#', props: { type: 'info' } },
            { id: 'p1', type: 'paragraph', content: '#Title', props: {} },
          ]}
          onChange={onChange}
        />,
      );
      await waitFor(() => expect(typed('c1')).not.toBeNull());
      placeCaret(typed('c1'), true);
      expect(fireEvent.keyDown(typed('c1'), { key: ' ' })).toBe(true);

      const text = typed('p1').firstChild!;
      const range = document.createRange();
      range.setStart(text, 1);
      range.collapse(true);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      expect(fireEvent.keyDown(typed('p1'), { key: ' ' })).toBe(false);
      await waitFor(() => expect(onChange).toHaveBeenCalled());
      expect((onChange.mock.lastCall![0] as Block[]).map((b) => [b.type, b.content])).toEqual([
        ['callout', '#'],
        ['heading-1', 'Title'],
      ]);
    });

    it('`---` makes a divider and carries on typing in a paragraph below it', async () => {
      const onChange = vi.fn();
      render(
        <BlockEditor
          value={[{ id: 'p1', type: 'paragraph', content: '---', props: {} }]}
          onChange={onChange}
        />,
      );
      placeCaret(typed('p1'), true);
      fireEvent.keyDown(typed('p1'), { key: ' ' });
      await waitFor(() => expect(onChange).toHaveBeenCalled());
      const saved = onChange.mock.lastCall![0] as Block[];
      expect(saved.map((b) => b.type)).toEqual(['divider', 'paragraph']);
      await nextFrame();
      expect(document.activeElement).toBe(typed(saved[1]!.id));
    });

    it('Enter leaves a list item the browser left a `<br>` in, and that `<br>` saves as empty', async () => {
      const onChange = vi.fn();
      render(
        <BlockEditor
          value={[{ id: 'l1', type: 'bullet-list', content: 'x', props: {} }]}
          onChange={onChange}
        />,
      );
      await waitFor(() => expect(typed('l1')).not.toBeNull());
      typed('l1').innerHTML = '<br>';
      fireEvent.input(typed('l1'));
      placeCaret(typed('l1'), true);
      fireEvent.keyDown(typed('l1'), { key: 'Enter' });
      await waitFor(() => expect(onChange).toHaveBeenCalled());
      expect(onChange.mock.lastCall![0]).toEqual([
        expect.objectContaining({ id: 'l1', type: 'paragraph', content: '' }),
      ]);
    });

    it('Backspace merge puts the caret at the join and keeps the merged block’s comments', async () => {
      const onChange = vi.fn();
      const comment = { id: 'k1', text: 'check', author: 'A', timestamp: 1 };
      render(
        <BlockEditor
          value={[
            { id: 'p1', type: 'paragraph', content: 'hello', props: {} },
            { id: 'p2', type: 'paragraph', content: 'world', props: { comments: [comment] } },
          ]}
          onChange={onChange}
        />,
      );
      placeCaret(typed('p2'), false);
      fireEvent.keyDown(typed('p2'), { key: 'Backspace' });
      await waitFor(() => expect(onChange).toHaveBeenCalled());
      expect(onChange.mock.lastCall![0]).toEqual([
        expect.objectContaining({
          id: 'p1',
          content: 'helloworld',
          props: { comments: [comment] },
        }),
      ]);
      await nextFrame();
      const caret = window.getSelection()!.getRangeAt(0);
      expect(typed('p1').contains(caret.startContainer)).toBe(true);
      expect(caret.startOffset).toBe(5);
    });

    it('names the slash menu’s current option on the focused block, not the listbox', async () => {
      render(
        <BlockEditor
          value={[{ id: 'p1', type: 'paragraph', content: '', props: {} }]}
          onChange={vi.fn()}
        />,
      );
      placeCaret(typed('p1'), true);
      fireEvent.keyDown(typed('p1'), { key: '/' });
      const listbox = await screen.findByRole('listbox', { name: 'Block type picker' });
      const selected = () => listbox.querySelector('[aria-selected="true"]')!;
      await waitFor(() =>
        expect(typed('p1').getAttribute('aria-activedescendant')).toBe(selected().id),
      );
      expect(typed('p1').getAttribute('aria-controls')).toBe(listbox.id);
      expect(listbox.hasAttribute('aria-activedescendant')).toBe(false);
      expect(selected().getAttribute('tabindex')).toBe('-1');
      const first = selected().id;

      fireEvent.keyDown(typed('p1'), { key: 'ArrowDown' });
      await waitFor(() =>
        expect(typed('p1').getAttribute('aria-activedescendant')).not.toBe(first),
      );
      expect(typed('p1').getAttribute('aria-activedescendant')).toBe(selected().id);

      fireEvent.keyDown(typed('p1'), { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
      expect(typed('p1').hasAttribute('aria-activedescendant')).toBe(false);
      expect(typed('p1').hasAttribute('aria-controls')).toBe(false);
    });

    it('BlockNotesEditor offers only the block types its host allows', async () => {
      const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: '', props: {} }]);
      render(
        <BlockNotesEditor value={value} onChange={vi.fn()} allowedTypes={['paragraph', 'quote']} />,
      );
      placeCaret(typed('p1'), true);
      fireEvent.keyDown(typed('p1'), { key: '/' });
      const listbox = await screen.findByRole('listbox', { name: 'Block type picker' });
      const labels = [...listbox.querySelectorAll('[role="option"]')].map(
        (option) => option.querySelector('.text-sm')?.textContent,
      );
      expect(labels).toEqual(['Text', 'Quote']);
    });

    it('puts focus back in the block when its comments close with Escape', async () => {
      const comment = { id: 'k1', text: 'check', user: 'A', timestamp: 1 };
      render(
        <BlockEditor
          value={[{ id: 'p1', type: 'paragraph', content: 'one', props: { comments: [comment] } }]}
          onChange={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByTitle('View Comments'));
      const input = await screen.findByLabelText('Add a comment');
      fireEvent.keyDown(input, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByLabelText('Add a comment')).toBeNull());
      await nextFrame();
      expect(document.activeElement).toBe(typed('p1'));
    });

    it('moves the floating toolbar with a scroll and below a selection at the top', async () => {
      render(
        <BlockEditor
          value={[{ id: 'p1', type: 'paragraph', content: 'some text', props: {} }]}
          onChange={vi.fn()}
        />,
      );
      let top = 10;
      const range = document.createRange();
      range.selectNodeContents(typed('p1'));
      range.getBoundingClientRect = () =>
        ({ top, bottom: top + 20, left: 100, width: 40, height: 20 }) as DOMRect;
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
      const toolbar = () => document.querySelector<HTMLElement>('[data-block-floating-toolbar]');
      await waitFor(() => expect(toolbar()).not.toBeNull());
      expect(toolbar()!.style.top).toBe('38px');

      top = 300;
      window.dispatchEvent(new Event('scroll'));
      await nextFrame();
      await waitFor(() => expect(toolbar()!.style.top).toBe('250px'));
    });
  });
});
