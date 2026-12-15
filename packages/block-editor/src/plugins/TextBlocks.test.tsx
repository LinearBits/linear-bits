/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  CodeLanguageDetectorContext,
  type CodeLanguageDetector,
} from '../pasteLanguageSuggestion';
import { CalloutBlock, CodeBlock, codeLineCount, ToggleBlock } from './TextBlocks';
import { blocksFromJson } from '../serialize';
import { blocksEqual } from '../utils';
import type { Block } from '../types';
import { blockRegistry } from '../blockRegistry';
import './register';

afterEach(cleanup);

describe('code block controls', () => {
  it('names its buttons and starts new blocks in Java', () => {
    const block = { id: 'c1', type: 'code', content: '', props: {} };
    render(<CodeBlock block={block as Block} onUpdate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Copy code' }).getAttribute('type')).toBe('button');
    expect(screen.getByRole('button', { name: 'Hide line numbers' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Language: JavaScript' })).toBeTruthy();
    expect(blockRegistry.get('code')?.props).toEqual({ language: 'java' });
  });
});

describe('code block copy', () => {
  it('copies the code text, not its HTML encoding', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const block = {
      id: 'c1',
      type: 'code',
      content: 'if (a &lt; b &amp;&amp; c &gt; 0) {<br>  go()<br>}',
      props: {},
    };
    const { container } = render(<CodeBlock block={block as Block} onUpdate={vi.fn()} />);
    fireEvent.click(container.querySelector('[title="Copy code"]')!);
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText).toHaveBeenCalledWith('if (a < b && c > 0) {\n  go()\n}');
  });
});

describe('code block language suggestion on paste', () => {
  const SNIPPET = 'def f(xs):\n    total = 0\n    for x in xs:\n        total += x';
  const paste = (container: HTMLElement) =>
    fireEvent.paste(container.querySelector('#editor-block-c3')!, {
      clipboardData: { getData: () => SNIPPET },
    });

  it('offers the detected language from the host detector and switches only on request', async () => {
    const detect = vi.fn<CodeLanguageDetector>().mockResolvedValue({
      lang: 'python',
      confidence: 0.9,
    });
    const onUpdate = vi.fn();
    const block = { id: 'c3', type: 'code', content: '', props: { language: 'javascript' } };
    const { container } = render(
      <CodeLanguageDetectorContext.Provider value={detect}>
        <CodeBlock block={block as Block} onUpdate={onUpdate} />
      </CodeLanguageDetectorContext.Provider>,
    );

    paste(container);
    expect(await screen.findByText('Looks like Python — switch?')).toBeTruthy();
    expect(detect).toHaveBeenCalledWith(SNIPPET);
    expect(onUpdate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Switch the language to Python' }));
    expect(onUpdate).toHaveBeenCalledWith({ props: { language: 'python' } });
  });

  it('asks nothing without a detector', async () => {
    const block = { id: 'c3', type: 'code', content: '', props: {} };
    const { container } = render(<CodeBlock block={block as Block} onUpdate={vi.fn()} />);
    paste(container);
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(screen.queryByText(/Looks like/)).toBeNull();
  });
});

describe('code block line numbers', () => {
  it('counts `<br>` breaks as well as newlines, and no line for a trailing break', () => {
    expect(codeLineCount('')).toBe(1);
    expect(codeLineCount('a\nb\nc')).toBe(3);
    expect(codeLineCount('a<br>b<br/>c')).toBe(3);
    // The browser's extra break after a new last line: the caret's line, not two.
    expect(codeLineCount('a\n\n')).toBe(2);
    expect(codeLineCount('a<br><br>')).toBe(2);
    expect(codeLineCount('a\n')).toBe(1);
  });

  it('numbers the gutter by the lines shown', () => {
    const block = { id: 'c2', type: 'code', content: 'one<br>two<br>three', props: {} };
    const { container } = render(<CodeBlock block={block as Block} onUpdate={vi.fn()} />);
    const gutter = container.querySelector('.select-none.font-mono')!;
    expect([...gutter.children].map((line) => line.textContent)).toEqual(['1', '2', '3']);
  });
});

describe('callout block custom cue icons and blocksEqual undefined props', () => {
  it('renders custom calloutIcon (e.g. 🎬) instead of generic error icon and clears it on type switch', () => {
    const onUpdate = vi.fn();
    const block = {
      id: 'cam-1',
      type: 'callout',
      content: '[ON CAMERA]',
      calloutIcon: '🎬',
      calloutColor: 'red',
      props: { type: 'error' },
    };
    const { container } = render(<CalloutBlock block={block as Block} onUpdate={onUpdate} />);
    expect(screen.getByTestId('callout-custom-icon').textContent).toBe('🎬');
    expect(container.querySelector('[data-callout-icon="🎬"]')).toBeTruthy();

    fireEvent.click(screen.getByTitle('Info'));
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        calloutIcon: undefined,
        calloutColor: undefined,
        props: expect.objectContaining({ type: 'info' }),
      }),
    );
  });

  it('treats undefined prop keys as equal to omitted keys after JSON round-trip', () => {
    const beforeJson = [
      { id: 'img-1', type: 'image', content: '', props: { url: undefined, caption: 'hero' } },
    ];
    const afterJson = JSON.parse(JSON.stringify(beforeJson));
    expect(blocksEqual(beforeJson, afterJson)).toBe(true);
  });

  it('sees a change to a top-level block field such as checked or calloutIcon', () => {
    const todo = { id: 't', type: 'check-list', content: 'Ship', checked: false, props: {} };
    expect(blocksEqual([todo], [{ ...todo, checked: true }])).toBe(false);
    const cue = { id: 'c', type: 'callout', content: 'Cut', calloutIcon: '🎬', props: {} };
    expect(blocksEqual([cue], [{ ...cue, calloutIcon: '🎤' }])).toBe(false);
    expect(blocksEqual([cue], [{ ...cue, props: {} }])).toBe(true);
  });
});

describe('legacy callouts', () => {
  it('render in the colour their saved note chose', () => {
    const json = JSON.stringify([
      { id: 'l1', type: 'callout', content: 'Careful', props: { calloutColor: 'amber' } },
      { id: 'l2', type: 'callout', content: 'Cut', calloutColor: 'red', props: {} },
    ]);
    const kinds = blocksFromJson(json).map((block) => {
      const { container, unmount } = render(<CalloutBlock block={block} onUpdate={vi.fn()} />);
      const kind = container
        .querySelector('[data-callout-type]')!
        .getAttribute('data-callout-type');
      unmount();
      return kind;
    });
    expect(kinds).toEqual(['warning', 'error']);
  });
});

describe('toggle block body', () => {
  it('is editable and saved with the block', () => {
    const onUpdate = vi.fn();
    const block = { id: 't1', type: 'toggle', content: 'Details', props: { body: 'first line' } };
    render(<ToggleBlock block={block as Block} onUpdate={onUpdate} />);
    expect(screen.queryByText('Toggle content area')).toBeNull();
    const body = screen.getByRole('textbox', { name: 'Toggle content' }) as HTMLTextAreaElement;
    expect(body.value).toBe('first line');
    fireEvent.change(body, { target: { value: 'first line\nsecond line' } });
    expect(onUpdate).toHaveBeenCalledWith({ props: { body: 'first line\nsecond line' } });
  });

  it('hides the body while collapsed', () => {
    const block = { id: 't2', type: 'toggle', content: 'Details', props: { isOpen: false } };
    render(<ToggleBlock block={block as Block} onUpdate={vi.fn()} />);
    expect(screen.queryByRole('textbox', { name: 'Toggle content' })).toBeNull();
  });
});

describe('code block keyboard', () => {
  const renderCode = (content: string) => {
    const onInput = vi.fn();
    const onKeyDown = vi.fn();
    const block = { id: 'k1', type: 'code', content, props: {} };
    const { container } = render(
      <CodeBlock
        block={block as Block}
        onUpdate={vi.fn()}
        onInput={onInput}
        onKeyDown={onKeyDown}
      />,
    );
    const code = container.querySelector<HTMLElement>('#editor-block-k1')!;
    // happy-dom's DOMPurify drops a leading text node; write the lines as a browser has them.
    code.innerHTML = content;
    return { code, onInput, onKeyDown };
  };
  const caretAt = (node: Node, offset: number) => {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  };

  it('outdents the caret’s line on Shift+Tab', () => {
    const { code, onInput } = renderCode('loop:<br>    go()<br>done');
    const line = [...code.childNodes].find((node) => node.textContent === '    go()')!;
    caretAt(line, 6);
    expect(fireEvent.keyDown(code, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(code.innerHTML).toBe('loop:<br>  go()<br>done');
    expect(onInput).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(code, { key: 'Tab', shiftKey: true });
    expect(code.innerHTML).toBe('loop:<br>go()<br>done');
    // Nothing left to outdent: no change, and the key still stays in the block.
    expect(fireEvent.keyDown(code, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(onInput).toHaveBeenCalledTimes(2);
  });

  it('lets Escape then Tab leave the block, and says how', () => {
    const { code, onKeyDown } = renderCode('x');
    caretAt(code.firstChild!, 1);
    expect(fireEvent.keyDown(code, { key: 'Tab' })).toBe(false);
    fireEvent.keyDown(code, { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(code, { key: 'Shift' });
    expect(fireEvent.keyDown(code, { key: 'Tab', shiftKey: true })).toBe(true);
    // Only the Tab right after Escape leaves; the next one indents again.
    expect(fireEvent.keyDown(code, { key: 'Tab' })).toBe(false);
    const hint = document.getElementById(code.getAttribute('aria-describedby')!)!;
    expect(hint.textContent).toMatch(/Escape, then Tab/);
  });
});
