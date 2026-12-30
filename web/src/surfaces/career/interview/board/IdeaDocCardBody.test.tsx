/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { blocksFromJson } from '@/components/shared/tiptapBlockCompat';
import { IDEA_PAGE_LIMIT, type IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

/** Every value the inline editor was rendered with. */
const editorValues = vi.hoisted(() => [] as string[]);

vi.mock('@/components/shared/TiptapBlockEditor', () => ({
  TiptapBlockNotesEditor: ({
    value,
    onChange,
    readOnly,
  }: {
    value: string;
    onChange: (json: string, base?: string) => void;
    readOnly?: boolean;
  }) => {
    editorValues.push(value);
    return (
      <textarea
        data-testid="block-editor"
        readOnly={readOnly}
        defaultValue={value}
        onChange={(event) => onChange(event.target.value, value)}
      />
    );
  },
}));

const downloadBoardFile = vi.hoisted(() => vi.fn());
const copyTextToClipboard = vi.hoisted(() => vi.fn(async (_text: string) => true));
vi.mock('../interviewControls', () => ({ copyTextToClipboard }));
vi.mock('./ideaBoardImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ideaBoardImage')>()),
  downloadBoardFile,
}));

import {
  DOC_NODE,
  IdeaDocCardBody,
  docBlocks,
  docMarkdownFile,
  docChecklist,
  docMarkdown,
  docSections,
  docWordCount,
  sanitizeInline,
} from './IdeaDocCardBody';
import { queueTypedStart } from './ideaTypedStart';

/** Mirrors IdeaNodeCard's NODE_NO_DRAG: anything matching it never starts a card move. */
const NO_DRAG =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="toolbar"], .nodrag';

const PAGE = [
  { id: 'b1', type: 'heading-1', content: 'Plan', props: {} },
  { id: 'b2', type: 'paragraph', content: 'Ship the <strong>doc</strong> card.', props: {} },
  { id: 'b3', type: 'check-list', content: 'Write tests', props: { checked: true } },
  { id: 'b4', type: 'check-list', content: 'Lint', props: { checked: false } },
  { id: 'b5', type: 'heading-2', content: 'Notes', props: {} },
  { id: 'b6', type: 'bullet-list', content: 'one', props: {} },
  { id: 'b7', type: 'bullet-list', content: 'two', props: {} },
  { id: 'b8', type: 'numbered-list', content: 'first', props: {} },
  { id: 'b9', type: 'numbered-list', content: 'second', props: {} },
  { id: 'b10', type: 'quote', content: 'Keep it calm', props: {} },
  { id: 'b11', type: 'code', content: 'const x = 1;', props: { language: 'typescript' } },
  { id: 'b12', type: 'divider', content: '', props: {} },
  {
    id: 'b13',
    type: 'paragraph',
    content:
      '<img src=x onerror="alert(1)">tail <a href="javascript:alert(1)" onclick="x">bad</a> <a href="https://a.b/c">ok</a> <strong onmouseover="x">b</strong> <script>1</script> 1 < 2',
    props: {},
  },
];

function makeNote(over: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'doc-1',
    title: 'Roadmap',
    body: '',
    blocksJson: JSON.stringify(PAGE),
    rich: '',
    color: 'sun',
    kind: 'doc',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...over,
  };
}

function makeBoard(over: Record<string, unknown> = {}): IdeaBoardApi {
  return {
    canEdit: true,
    notes: [],
    links: [],
    updateNote: vi.fn(),
    updateNoteBlocks: vi.fn(),
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
    ...over,
  } as unknown as IdeaBoardApi;
}

function makeEnv(over: Partial<IdeaNodeEnv> = {}): IdeaNodeEnv {
  return {
    board: vi.fn(),
    selfName: () => 'me',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    inspect: vi.fn(),
    addLinked: vi.fn(() => 'new-card'),
    addLinkedMany: vi.fn(() => ['a', 'b']),
    sendToToolkit: vi.fn(),
    openTool: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
    reportActivity: vi.fn(),
    ...over,
  } as unknown as IdeaNodeEnv;
}

function makeProps(over: Partial<IdeaNodeBodyProps> = {}): IdeaNodeBodyProps {
  return {
    note: makeNote(),
    board: makeBoard(),
    env: makeEnv(),
    editing: false,
    setEditing: vi.fn(),
    selected: true,
    far: false,
    ...over,
  };
}

function action(props: IdeaNodeBodyProps, id: string) {
  const found = DOC_NODE.actions?.(props).find((entry) => entry.id === id);
  if (!found) throw new Error(`missing action ${id}`);
  return found;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('IdeaDocCardBody — preview', () => {
  it('renders the page as a static, readable view that drags from anywhere', () => {
    const { container } = render(<IdeaDocCardBody {...makeProps()} />);
    expect(container.querySelector('.nodrag')).toBeNull();
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('h1.idea-doc__h1')?.textContent).toBe('Plan');
    expect(container.querySelector('h2.idea-doc__h2')?.textContent).toBe('Notes');
    expect(container.querySelector('.idea-doc__p strong')?.textContent).toBe('doc');
    expect(container.querySelectorAll('ul.idea-doc__list--bullet li')).toHaveLength(2);
    expect(container.querySelectorAll('ol.idea-doc__list--number li')).toHaveLength(2);
    expect(container.querySelector('.idea-doc__quote')?.textContent).toBe('Keep it calm');
    expect(container.querySelector('.idea-doc__code')?.textContent).toBe('const x = 1;');
    expect(container.querySelector('.idea-doc__hr')).not.toBeNull();
    expect(container.querySelector('.idea-doc__h1')?.closest(NO_DRAG)).toBeNull();
  });

  it('sanitises block html before rendering it', () => {
    const { container } = render(<IdeaDocCardBody {...makeProps()} />);
    const last = container.querySelector('.idea-doc__page > p:last-child')!;
    expect(last.innerHTML).toBe(
      'tail <a>bad</a> <a href="https://a.b/c" target="_blank" rel="noopener noreferrer">ok</a> <strong>b</strong> 1 1 &lt; 2',
    );
    expect(container.querySelector('img, script, [onerror], [onclick], [onmouseover]')).toBeNull();
    expect(sanitizeInline('<b>x</b><img src=x onerror=alert(1)')).toBe(
      '<b>x</b>&lt;img src=x onerror=alert(1)',
    );
    expect(sanitizeInline('<a href="&#106;avascript:alert(1)">x</a>')).toBe('<a>x</a>');
  });

  it('keeps the strikethrough and redline marks the editor saves', () => {
    expect(sanitizeInline('<strike>a</strike><del>b</del><ins>c</ins><s>d</s>')).toBe(
      '<strike>a</strike><del>b</del><ins>c</ins><s>d</s>',
    );
    expect(sanitizeInline('<p>x</p>')).toBe('x');
  });

  it('rejects data:image/svg+xml in image blocks while allowing safe raster data URLs', () => {
    const blocks = [
      {
        id: 'img-svg',
        type: 'image',
        content: '',
        props: { url: 'data:image/svg+xml;base64,PHN2Zy8+' },
      },
      {
        id: 'img-png',
        type: 'image',
        content: '',
        props: { url: 'data:image/png;base64,iVBORw0KGgo=' },
      },
    ];
    const { container } = render(
      <IdeaDocCardBody
        {...makeProps({ note: makeNote({ blocksJson: JSON.stringify(blocks) }) })}
      />,
    );
    const imgs = Array.from(container.querySelectorAll('img'));
    expect(imgs).toHaveLength(1);
    expect(imgs[0]?.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');
  });

  it('renders check-list items with their state and toggles them through the document', () => {
    const board = makeBoard();
    const env = makeEnv();
    const { container } = render(<IdeaDocCardBody {...makeProps({ board, env })} />);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    expect(boxes[0]?.getAttribute('aria-checked')).toBe('true');
    expect(boxes[1]?.getAttribute('aria-checked')).toBe('false');
    // Each box is named by its item, so a screen reader can tell them apart.
    expect(screen.getByRole('checkbox', { name: 'Lint' })).toBe(boxes[1]);
    expect(container.querySelector('button')).toBeNull();

    fireEvent.click(boxes[1]!);
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.updateNoteBlocks).toHaveBeenCalledTimes(1);
    const [id, json, base] = (board.updateNoteBlocks as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      string,
      string,
    ];
    expect(id).toBe('doc-1');
    const next = JSON.parse(json) as typeof PAGE;
    expect(next.find((b) => b.id === 'b4')?.props.checked).toBe(true);
    expect(next.find((b) => b.id === 'b3')?.props.checked).toBe(true);
    // The base is the page as the card read it (normalised, so check-list items
    // carry a top-level `checked` too), untouched by the toggle.
    expect(JSON.parse(base)).toEqual(blocksFromJson(JSON.stringify(PAGE)));
    expect(env.reportActivity).toHaveBeenCalledWith('board', 'doc-1');
  });

  it('does not toggle for viewers who cannot edit', () => {
    const board = makeBoard({ canEdit: false });
    render(<IdeaDocCardBody {...makeProps({ board })} />);
    fireEvent.click(screen.getAllByRole('checkbox')[1]!);
    expect(board.updateNoteBlocks).not.toHaveBeenCalled();
  });

  it('shows a placeholder on an empty page and reads a plain body when there is no page yet', () => {
    render(<IdeaDocCardBody {...makeProps({ note: makeNote({ blocksJson: '' }) })} />);
    expect(screen.getByText('Double-click or press Enter to write')).toBeTruthy();
    cleanup();
    render(
      <IdeaDocCardBody
        {...makeProps({ note: makeNote({ blocksJson: '' }), board: makeBoard({ canEdit: false }) })}
      />,
    );
    expect(screen.getByText('No content yet.')).toBeTruthy();
    cleanup();
    const { container } = render(
      <IdeaDocCardBody {...makeProps({ note: makeNote({ blocksJson: '', body: 'one\ntwo' }) })} />,
    );
    expect(
      Array.from(container.querySelectorAll('.idea-doc__p')).map((p) => p.textContent),
    ).toEqual(['one', 'two']);
  });
});

describe('IdeaDocCardBody — editing', () => {
  // The plain body becomes paragraphs with fresh ids; a new page per render
  // made the editor remount the block being typed in.
  it('hands the editor one page for a plain-body card across board re-renders', async () => {
    const note = makeNote({ blocksJson: '', body: 'one\ntwo' });
    const props = makeProps({ note, editing: true });
    const { rerender } = render(<IdeaDocCardBody {...props} />);
    await screen.findByTestId('block-editor');
    editorValues.length = 0;

    rerender(<IdeaDocCardBody {...props} selected={false} />);
    rerender(<IdeaDocCardBody {...props} selected far={false} note={{ ...note }} />);

    expect(editorValues.length).toBeGreaterThanOrEqual(2);
    expect(new Set(editorValues).size).toBe(1);
    expect(blocksFromJson(editorValues[0]!).map((block) => block.content)).toEqual(['one', 'two']);
  });

  it('mounts the block editor, checkpoints once and writes through updateNoteBlocks', async () => {
    const board = makeBoard();
    const env = makeEnv();
    const { container } = render(<IdeaDocCardBody {...makeProps({ board, env, editing: true })} />);
    const editor = (await screen.findByTestId('block-editor')) as HTMLTextAreaElement;
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(editor.value).toBe(JSON.stringify(PAGE));
    expect(container.querySelector('.idea-doc[data-editing]')).not.toBeNull();

    const next = JSON.stringify([{ id: 'n1', type: 'paragraph', content: 'hello', props: {} }]);
    fireEvent.change(editor, { target: { value: next } });
    expect(board.updateNoteBlocks).toHaveBeenCalledWith('doc-1', next, JSON.stringify(PAGE));
    expect(env.reportActivity).toHaveBeenCalledWith('board', 'doc-1');
  });

  it('leaves edit mode on Escape and when focus leaves the card', async () => {
    const setEditing = vi.fn();
    render(<IdeaDocCardBody {...makeProps({ editing: true, setEditing })} />);
    const editor = await screen.findByTestId('block-editor');
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(setEditing).toHaveBeenCalledWith(false);

    cleanup();
    const setEditingCmdEnter = vi.fn();
    render(<IdeaDocCardBody {...makeProps({ editing: true, setEditing: setEditingCmdEnter })} />);
    const editorCmd = await screen.findByTestId('block-editor');
    fireEvent.keyDown(editorCmd, { key: 'Enter', metaKey: true });
    expect(setEditingCmdEnter).toHaveBeenCalledWith(false);

    cleanup();
    const setEditing2 = vi.fn();
    const { container } = render(
      <IdeaDocCardBody {...makeProps({ editing: true, setEditing: setEditing2 })} />,
    );
    await screen.findByTestId('block-editor');
    const wrapper = container.querySelector('.idea-doc__editor')!;
    const slashMenu = document.createElement('div');
    slashMenu.setAttribute('data-slash-menu', '');
    document.body.appendChild(slashMenu);
    fireEvent.blur(wrapper, { relatedTarget: slashMenu });
    expect(setEditing2).not.toHaveBeenCalled();
    slashMenu.remove();

    fireEvent.blur(wrapper, { relatedTarget: document.body });
    await waitFor(() => expect(setEditing2).toHaveBeenCalledWith(false));
  });

  it('consumes queued type-to-edit characters on mount', async () => {
    const runtime = createTestRuntime();
    const board = makeBoard();
    const note = makeNote({ blocksJson: '' });
    queueTypedStart(note.id, 'H', runtime);
    queueTypedStart(note.id, 'i', runtime);
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaDocCardBody {...makeProps({ note, board, editing: true })} />
      </RuntimeProvider>,
    );
    await screen.findByTestId('block-editor');
    expect(board.updateNoteBlocks).toHaveBeenCalledWith(
      note.id,
      JSON.stringify([{ id: 'doc-1-0', type: 'paragraph', content: 'Hi', props: {} }]),
      undefined,
    );
  });

  it('keeps the editor read-only for viewers and never checkpoints for them', async () => {
    const board = makeBoard({ canEdit: false });
    render(<IdeaDocCardBody {...makeProps({ board, editing: true })} />);
    const editor = (await screen.findByTestId('block-editor')) as HTMLTextAreaElement;
    expect(editor.readOnly).toBe(true);
    expect(board.checkpoint).not.toHaveBeenCalled();
  });
});

describe('IdeaDocCardBody — markdown, badge and actions', () => {
  it('converts the page to Markdown (the shared Copy as Markdown action uses the summary)', () => {
    const markdown = docMarkdown(docBlocks(makeNote()));
    expect(markdown).toBe(
      [
        '# Plan',
        '',
        'Ship the **doc** card.',
        '',
        '- [x] Write tests',
        '- [ ] Lint',
        '',
        '## Notes',
        '',
        '- one',
        '- two',
        '1. first',
        '2. second',
        '',
        '> Keep it calm',
        '',
        '```typescript',
        'const x = 1;',
        '```',
        '',
        '---',
        '',
        'tail bad [ok](https://a.b/c) **b** 1 1 < 2',
      ].join('\n'),
    );
    expect(DOC_NODE.summary?.(makeNote())).toBe(markdown);
    expect(DOC_NODE.summary?.(makeNote({ blocksJson: '' }))).toBe('');
  });

  it('counts words and checklist progress for the badge', () => {
    const blocks = docBlocks(makeNote());
    expect(docChecklist(blocks)).toEqual({ done: 1, total: 2 });
    expect(docWordCount(blocks)).toBe(24);
    const Badge = DOC_NODE.Badge!;
    render(<Badge {...makeProps()} />);
    expect(screen.getByTitle('1 of 2 checked').textContent).toBe('1/2');
    cleanup();
    const prose = makeNote({
      blocksJson: JSON.stringify([
        { id: 'p', type: 'paragraph', content: 'one two three', props: {} },
      ]),
    });
    render(<Badge {...makeProps({ note: prose })} />);
    expect(screen.getByTitle('3 words').textContent).toBe('3 words');
    cleanup();
    const setEditing = vi.fn();
    render(<Badge {...makeProps({ note: prose, editing: true, setEditing })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Done editing Roadmap' }));
    expect(setEditing).toHaveBeenCalledWith(false);
  });

  it('offers edit / read, the full editor and splitting headings into linked cards', () => {
    const env = makeEnv();
    const setEditing = vi.fn();
    const props = makeProps({ env, setEditing });
    const ids = DOC_NODE.actions!(props).map((entry) => entry.id);
    expect(ids).toEqual([
      'edit-page',
      'open-editor',
      'download-md',
      'copy-page-md',
      'split-headings',
    ]);
    expect(DOC_NODE.actions!(props).filter((entry) => entry.primary)).toHaveLength(2);

    expect(action(props, 'edit-page').label).toBe('Edit page');
    action(props, 'edit-page').run();
    expect(setEditing).toHaveBeenCalledWith(true);
    // A viewer reads in the full-size reader (as double-click does), with no duplicate entry.
    const viewer = makeProps({ board: makeBoard({ canEdit: false }), env: makeEnv() });
    expect(action(viewer, 'edit-page').label).toBe('Read page');
    action(viewer, 'edit-page').run();
    expect(viewer.env.openEditor).toHaveBeenCalledWith('doc-1');
    expect(viewer.setEditing).not.toHaveBeenCalled();
    expect(DOC_NODE.actions!(viewer).some((entry) => entry.id === 'open-editor')).toBe(false);
    expect(DOC_NODE.reader).toBe(true);

    action(props, 'open-editor').run();
    expect(env.openEditor).toHaveBeenCalledWith('doc-1');

    expect(docSections(docBlocks(makeNote()))).toEqual([
      { title: 'Plan', body: 'Ship the **doc** card.\n\n- [x] Write tests\n- [ ] Lint' },
      {
        title: 'Notes',
        body: '- one\n- two\n1. first\n2. second\n\n> Keep it calm\n\n```typescript\nconst x = 1;\n```\n\n---\n\ntail bad [ok](https://a.b/c) **b** 1 1 < 2',
      },
    ]);
    action(props, 'split-headings').run();
    expect(env.addLinkedMany).toHaveBeenCalledTimes(1);
    const [from, presets, side] = (env.addLinkedMany as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      { preset: { kind: string; title: string; body: string } }[],
      string,
    ];
    expect(from).toBe('doc-1');
    expect(side).toBe('right');
    expect(presets.map((entry) => [entry.preset.kind, entry.preset.title])).toEqual([
      ['idea', 'Plan'],
      ['idea', 'Notes'],
    ]);
    expect(env.notify).toHaveBeenCalledWith('Split into 2 cards');

    const flat = makeProps({
      note: makeNote({
        blocksJson: JSON.stringify([
          { id: 'p', type: 'paragraph', content: 'no headings', props: {} },
        ]),
      }),
    });
    expect(action(flat, 'split-headings').disabled).toBe(true);
  });

  it('registers as an inline-edited document kind', () => {
    expect(DOC_NODE.kind).toBe('doc');
    expect(DOC_NODE.edit).toBe('inline');
    expect(DOC_NODE.size).toEqual({ width: 310, height: 230 });
    expect(DOC_NODE.minSize).toEqual({ width: 220, height: 140 });
  });
});

describe('IdeaDocCardBody — settings and Markdown download', () => {
  it('downloads the page as a Markdown file headed by the card title', async () => {
    const env = makeEnv();
    const props = makeProps({ env });
    action(props, 'download-md').run();
    expect(downloadBoardFile).toHaveBeenCalledTimes(1);
    const [blob, name] = downloadBoardFile.mock.calls[0]! as [Blob, string];
    expect(name).toBe('roadmap.md');
    expect(blob.type).toContain('text/markdown');
    const text = await blob.text();
    expect(text.startsWith('# Roadmap\n\n# Plan\n')).toBe(true);
    expect(text).toBe(docMarkdownFile(makeNote()));
    expect(env.notify).toHaveBeenCalledWith('Downloaded roadmap.md');
    expect(action(makeProps({ note: makeNote({ blocksJson: '' }) }), 'download-md').disabled).toBe(
      true,
    );
  });

  it('sets the page width in meta as one undo step and the body honours it', () => {
    const Settings = DOC_NODE.Settings!;
    const props = makeProps();
    render(<Settings {...props} />);
    const group = screen.getByRole('group', { name: 'Page width' });
    expect(group.querySelector('[aria-pressed="true"]')?.textContent).toBe('Normal');
    fireEvent.click(screen.getByRole('button', { name: 'Wide' }));
    expect(props.board.checkpoint).toHaveBeenCalled();
    expect(props.board.setNoteMeta).toHaveBeenCalledWith('doc-1', { page: 'wide' });
    cleanup();

    const { container } = render(
      <IdeaDocCardBody {...makeProps({ note: makeNote({ meta: { page: 'wide' } }) })} />,
    );
    expect(container.querySelector('.idea-doc')?.getAttribute('data-page')).toBe('wide');
  });

  it('disables the page width for a read-only viewer', () => {
    const Settings = DOC_NODE.Settings!;
    render(<Settings {...makeProps({ board: makeBoard({ canEdit: false }) })} />);
    for (const button of screen.getAllByRole('button'))
      expect(button).toHaveProperty('disabled', true);
  });
});

describe('IdeaDocCardBody — peer-written pages', () => {
  const page = (blocks: unknown[]) => makeNote({ blocksJson: JSON.stringify(blocks) });

  it('renders block types named after Object.prototype keys as paragraphs', () => {
    const note = page(
      ['constructor', '__proto__', 'toString', 'hasOwnProperty'].map((type, index) => ({
        id: `p${index}`,
        type,
        content: `text ${type}`,
        props: {},
      })),
    );
    const { container } = render(<IdeaDocCardBody {...makeProps({ note })} />);
    expect(container.querySelectorAll('p.idea-doc__p')).toHaveLength(4);
    expect(container.querySelector('h1, h2, h3')).toBeNull();
    const blocks = docBlocks(note);
    expect(docSections(blocks)).toEqual([]);
    expect(docMarkdown(blocks)).toBe(
      'text constructor\n\ntext __proto__\n\ntext toString\n\ntext hasOwnProperty',
    );
  });

  it('keeps relative links on the site and loads doc images without a referrer', () => {
    expect(sanitizeInline('<a href="//evil.example/x">a</a>')).toBe('<a>a</a>');
    expect(sanitizeInline('<a href="/\\evil.example/x">a</a>')).toBe('<a>a</a>');
    expect(sanitizeInline('<a href="/learn/two-sum">a</a>')).toContain('href="/learn/two-sum"');
    expect(sanitizeInline('<a href="#notes">a</a>')).toContain('href="#notes"');
    const note = page([
      { id: 'i', type: 'image', content: '', props: { url: 'https://img.example/a.png' } },
    ]);
    const { container } = render(<IdeaDocCardBody {...makeProps({ note })} />);
    expect(container.querySelector('img')?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('refuses an edit past the page cap instead of writing it', async () => {
    const board = makeBoard();
    const env = makeEnv();
    render(<IdeaDocCardBody {...makeProps({ board, env, editing: true })} />);
    const editor = await screen.findByTestId('block-editor');
    const huge = JSON.stringify([
      {
        id: 'img',
        type: 'image',
        content: '',
        props: { url: `data:image/png;base64,${'A'.repeat(IDEA_PAGE_LIMIT)}` },
      },
    ]);
    fireEvent.change(editor, { target: { value: huge } });
    expect(board.updateNoteBlocks).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('This page is full'));
  });

  it('measures a full board once, in the write, and says so when it refuses', async () => {
    const pageFits = vi.fn(() => true);
    const board = makeBoard({ pageFits, updateNoteBlocks: vi.fn(() => false) });
    const env = makeEnv();
    render(<IdeaDocCardBody {...makeProps({ board, env, editing: true })} />);
    const editor = await screen.findByTestId('block-editor');
    const big = JSON.stringify([
      { id: 'p', type: 'paragraph', content: 'x'.repeat(100_000), props: {} },
    ]);
    fireEvent.change(editor, { target: { value: big } });
    expect(pageFits).not.toHaveBeenCalled();
    expect(board.updateNoteBlocks).toHaveBeenCalledTimes(1);
    expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('This board is full'));
  });

  it('saves an edit that shrinks a page already past the cap', async () => {
    const board = makeBoard();
    const env = makeEnv();
    const image = {
      id: 'img',
      type: 'image',
      content: '',
      props: { url: `data:image/png;base64,${'A'.repeat(IDEA_PAGE_LIMIT)}` },
    };
    const note = page([image, { id: 'p', type: 'paragraph', content: 'drop me' }]);
    render(<IdeaDocCardBody {...makeProps({ note, board, env, editing: true })} />);
    const editor = await screen.findByTestId('block-editor');
    const smaller = JSON.stringify([image]);
    fireEvent.change(editor, { target: { value: smaller } });
    expect(board.updateNoteBlocks).toHaveBeenCalledWith(note.id, smaller, note.blocksJson);
    expect(env.notify).not.toHaveBeenCalled();
  });

  it('copies the page as a Markdown file headed by the card title', async () => {
    const env = makeEnv();
    action(makeProps({ env }), 'copy-page-md').run();
    expect(copyTextToClipboard).toHaveBeenCalledWith(docMarkdownFile(makeNote()));
    await waitFor(() => expect(env.notify).toHaveBeenCalledWith('Page copied as Markdown'));
    expect(action(makeProps({ note: makeNote({ blocksJson: '' }) }), 'copy-page-md').disabled).toBe(
      true,
    );
  });

  it('renders an embedded article-simulator block in DocPreview and serializes it in docMarkdown', () => {
    const note = page([
      {
        id: 'sim-1',
        type: 'article-simulator',
        content: 'anomaly-mahalanobis',
        meta: {
          simulatorId: 'anomaly-mahalanobis',
          title: 'Mahalanobis Lab',
        },
      },
    ]);
    expect(docMarkdown(docBlocks(note))).toContain(
      ':::simulator{id="anomaly-mahalanobis" title="Mahalanobis Lab"}',
    );
    render(<IdeaDocCardBody {...makeProps({ note })} />);
    expect(screen.getByText('Mahalanobis Lab')).toBeTruthy();
  });
});
