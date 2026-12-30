/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

vi.mock('../interviewControls', () => ({ copyTextToClipboard: vi.fn(async () => true) }));
// The lazy Draft editor is heavy; a textarea that speaks its props is enough here.
vi.mock('@/components/shared/TiptapRichNotesEditor', () => ({
  TiptapRichNotesEditor: ({
    value,
    onChange,
    onExit,
    placeholder,
    variant,
  }: {
    value: string;
    onChange: (raw: string) => void;
    onExit?: () => void;
    placeholder?: string;
    variant?: string;
  }) => (
    <textarea
      // Like the real editor, a new value replaces what it shows.
      key={value}
      aria-label="Mock draft editor"
      data-variant={variant}
      defaultValue={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onExit?.();
      }}
    />
  ),
}));

import { DECISION_NODE, IDEA_NODE, QUESTION_NODE, decidedAgo } from './IdeaTextCardBody';
import { queueTypedStart } from './ideaTypedStart';

const block = (key: string, text: string, over: Record<string, unknown> = {}) => ({
  key,
  type: 'unstyled',
  text,
  depth: 0,
  inlineStyleRanges: [],
  entityRanges: [],
  ...over,
});

function makeNote(over: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'idea-1',
    title: 'Idea',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'idea',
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
  } as IdeaNote;
}

function makeBoard(over: Record<string, unknown> = {}): IdeaBoardApi {
  return {
    canEdit: true,
    notes: [],
    links: [],
    updateNote: vi.fn(),
    updateNoteRich: vi.fn(),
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
    addLinkedMany: vi.fn(() => []),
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

const richDoc = JSON.stringify({
  blocks: [
    block('p', 'bold plan', { inlineStyleRanges: [{ offset: 0, length: 4, style: 'BOLD' }] }),
    block('l1', 'first', { type: 'unordered-list-item' }),
    block('l2', 'second', { type: 'unordered-list-item' }),
  ],
  entityMap: {},
});

const checklistDoc = JSON.stringify({
  blocks: [block('t', 'Todo'), block('a', '- [ ] Clarify'), block('b', '- [x] Code')],
  entityMap: {},
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 220)));

describe('IdeaTextCardBody — read view', () => {
  it('renders formatted Draft content without the editor', () => {
    const Body = IDEA_NODE.Body;
    const { container } = render(
      <Body
        {...makeProps({ note: makeNote({ rich: richDoc, body: 'bold plan\nfirst\nsecond' }) })}
      />,
    );
    expect(container.querySelector('.idea-text__rich strong')?.textContent).toBe('bold');
    expect(container.querySelectorAll('.idea-text__rich ul li')).toHaveLength(2);
    expect(screen.queryByLabelText('Mock draft editor')).toBeNull();
    expect(container.querySelector('[contenteditable]')).toBeNull();
  });

  it('falls back to the plain body, and to a click-to-write placeholder', () => {
    const Body = IDEA_NODE.Body;
    const plain = render(<Body {...makeProps({ note: makeNote({ body: 'just text' }) })} />);
    expect(plain.container.querySelector('.idea-text__body')?.textContent).toBe('just text');
    cleanup();
    render(<Body {...makeProps()} />);
    expect(screen.getByText('Double-click or press Enter to write')).toBeTruthy();
    cleanup();
    render(<QUESTION_NODE.Body {...makeProps({ note: makeNote({ kind: 'question' }) })} />);
    expect(
      screen.getByText('Double-click or press Enter to add context or the answer'),
    ).toBeTruthy();
  });

  it('keeps far-out cards on the cheap plain mirror', () => {
    const Body = IDEA_NODE.Body;
    const { container } = render(
      <Body {...makeProps({ far: true, note: makeNote({ rich: richDoc, body: 'bold plan' }) })} />,
    );
    expect(container.querySelector('.idea-text__rich')).toBeNull();
    expect(container.querySelector('.idea-text__body')?.textContent).toBe('bold plan');
  });

  it('idea and question cards edit in place', () => {
    expect(IDEA_NODE.edit).toBe('inline');
    expect(QUESTION_NODE.edit).toBe('inline');
    expect(DECISION_NODE.edit).toBe('inline');
  });
});

describe('IdeaTextCardBody — inline editing', () => {
  it('mounts the inline editor seeded from the note and writes through updateNoteRich', async () => {
    const props = makeProps({
      editing: true,
      note: makeNote({ rich: richDoc, body: 'bold plan' }),
    });
    const onPointerDown = vi.fn();
    render(
      <div onPointerDown={onPointerDown}>
        <IDEA_NODE.Body {...props} />
      </div>,
    );
    const editor = (await screen.findByLabelText('Mock draft editor')) as HTMLTextAreaElement;
    expect(editor.value).toBe(richDoc);
    expect(editor.dataset.variant).toBe('inline');
    expect(editor.closest('.nodrag')).not.toBeNull();
    expect(props.board.checkpoint).toHaveBeenCalled();

    const next = JSON.stringify({ blocks: [block('p', 'changed')], entityMap: {} });
    fireEvent.change(editor, { target: { value: next } });
    expect(props.env.reportActivity).toHaveBeenCalledWith('board', 'idea-1');
    expect(props.board.updateNoteRich).not.toHaveBeenCalled();
    await settle();
    expect(props.board.updateNoteRich).toHaveBeenCalledWith('idea-1', next);

    // A press inside the editor never reaches the card's drag handler.
    fireEvent.pointerDown(editor, { button: 0 });
    expect(onPointerDown).not.toHaveBeenCalled();
  });

  it('keeps a typed first key on a card that already has rich text', async () => {
    const runtime = createTestRuntime();
    queueTypedStart('idea-1', 'Z', runtime);
    const props = makeProps({
      editing: true,
      note: makeNote({ rich: richDoc, body: 'bold plan' }),
    });
    const { rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <IDEA_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    const editor = (await screen.findByLabelText('Mock draft editor')) as HTMLTextAreaElement;
    const written = (props.board.updateNoteRich as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    expect(editor.value).toBe(written);
    // The note still shows the old text for a render, then its own write echoes back.
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IDEA_NODE.Body {...props} note={makeNote({ rich: written, body: 'bold planZ' })} />
      </RuntimeProvider>,
    );
    expect(((await screen.findByLabelText('Mock draft editor')) as HTMLTextAreaElement).value).toBe(
      written,
    );
  });

  it('shows a teammate’s edit while open, and owns up when typing replaces one', async () => {
    const props = makeProps({
      editing: true,
      note: makeNote({ rich: richDoc, body: 'bold plan' }),
    });
    const { rerender } = render(<IDEA_NODE.Body {...props} />);
    await screen.findByLabelText('Mock draft editor');
    // Nothing typed here: their text replaces what the editor shows.
    const theirs = JSON.stringify({ blocks: [block('p', 'theirs')], entityMap: {} });
    rerender(<IDEA_NODE.Body {...props} note={makeNote({ rich: theirs, body: 'theirs' })} />);
    let editor = (await screen.findByLabelText('Mock draft editor')) as HTMLTextAreaElement;
    expect(editor.value).toBe(theirs);
    expect(props.board.updateNoteRich).not.toHaveBeenCalled();

    // Typing, and their next edit lands before this one is written: this one
    // wins, and the writer is told.
    const mine = JSON.stringify({ blocks: [block('p', 'mine')], entityMap: {} });
    fireEvent.change(editor, { target: { value: mine } });
    const again = JSON.stringify({ blocks: [block('p', 'theirs again')], entityMap: {} });
    rerender(<IDEA_NODE.Body {...props} note={makeNote({ rich: again, body: 'theirs again' })} />);
    editor = (await screen.findByLabelText('Mock draft editor')) as HTMLTextAreaElement;
    expect(editor.value).toBe(mine);
    await settle();
    expect(props.board.updateNoteRich).toHaveBeenCalledWith('idea-1', mine);
    expect(props.env.notify).toHaveBeenCalledWith(
      'A teammate edited this card while you typed — your version replaced theirs',
    );
  });

  it('seeds from the plain body when the note has no Draft text', async () => {
    const props = makeProps({ editing: true, note: makeNote({ body: 'one\ntwo' }) });
    render(<IDEA_NODE.Body {...props} />);
    const editor = (await screen.findByLabelText('Mock draft editor')) as HTMLTextAreaElement;
    const parsed = JSON.parse(editor.value) as { blocks: { text: string }[] };
    expect(parsed.blocks.map((item) => item.text)).toEqual(['one', 'two']);
  });

  it('Escape flushes the pending write and leaves edit mode', async () => {
    const props = makeProps({ editing: true, note: makeNote({ body: 'x' }) });
    render(<IDEA_NODE.Body {...props} />);
    const editor = await screen.findByLabelText('Mock draft editor');
    const next = JSON.stringify({ blocks: [block('p', 'y')], entityMap: {} });
    fireEvent.change(editor, { target: { value: next } });
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(props.board.updateNoteRich).toHaveBeenCalledWith('idea-1', next);
    expect(props.setEditing).toHaveBeenCalledWith(false);
  });

  it('blurring to outside the card exits; blurring to the card toolbar does not', async () => {
    const props = makeProps({ editing: true, note: makeNote({ body: 'x' }) });
    render(
      <article>
        <div role="toolbar">
          <button tabIndex={0} type="button">
            Card action
          </button>
        </div>
        <IDEA_NODE.Body {...props} />
      </article>,
    );
    const editor = await screen.findByLabelText('Mock draft editor');
    fireEvent.blur(editor, { relatedTarget: screen.getByText('Card action') });
    expect(props.setEditing).not.toHaveBeenCalled();
    const outside = document.createElement('button');
    document.body.append(outside);
    fireEvent.blur(editor, { relatedTarget: outside });
    expect(props.setEditing).toHaveBeenCalledWith(false);
    outside.remove();
  });

  it('a blur out of the card leaves focus where it went; Esc returns it to the card', async () => {
    const props = makeProps({ editing: true, note: makeNote({ body: 'x' }) });
    const { container } = render(
      <article data-note-id="idea-1" tabIndex={0}>
        <IDEA_NODE.Body {...props} />
      </article>,
    );
    const card = container.querySelector('article') as HTMLElement;
    const focus = vi.spyOn(card, 'focus');
    const editor = await screen.findByLabelText('Mock draft editor');
    const outside = document.createElement('input');
    document.body.append(outside);
    fireEvent.blur(editor, { relatedTarget: outside });
    expect(props.setEditing).toHaveBeenCalledWith(false);
    expect(focus).not.toHaveBeenCalled();
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(focus).toHaveBeenCalledTimes(1);
    outside.remove();
  });

  it('keeps a Draft document past the card limit out of the board and says why', async () => {
    const props = makeProps({ editing: true, note: makeNote({ body: 'x' }) });
    render(<IDEA_NODE.Body {...props} />);
    const editor = await screen.findByLabelText('Mock draft editor');
    const huge = JSON.stringify({ blocks: [block('p', 'y'.repeat(41_000))], entityMap: {} });
    fireEvent.change(editor, { target: { value: huge } });
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(props.board.updateNoteRich).not.toHaveBeenCalled();
    expect(props.env.notify).toHaveBeenCalledWith(
      'This note is full: move long text into a Document card',
    );
  });

  it('takes in a teammate’s option edit while open, so the next keystroke builds on it', () => {
    const note = makeNote({ kind: 'decision', meta: { options: 'A\nB' } });
    const props = makeProps({ editing: true, note });
    const view = render(<DECISION_NODE.Body {...props} />);
    const list = screen.getByLabelText('Decision options, one per line') as HTMLTextAreaElement;
    // Its own write echoing back changes nothing.
    fireEvent.change(list, { target: { value: 'A\nB\n' } });
    view.rerender(<DECISION_NODE.Body {...props} note={{ ...note, meta: { options: 'A\nB' } }} />);
    expect(list.value).toBe('A\nB\n');
    // A teammate adds C: the editor shows it, and typing D keeps C.
    view.rerender(
      <DECISION_NODE.Body {...props} note={{ ...note, meta: { options: 'A\nB\nC' } }} />,
    );
    expect(list.value).toBe('A\nB\nC');
    fireEvent.change(list, { target: { value: 'A\nB\nC\nD' } });
    expect(props.board.setNoteMeta).toHaveBeenLastCalledWith('idea-1', { options: 'A\nB\nC\nD' });
  });

  it('keeps a decision while its chosen option is retyped, and reopens it only if it is gone', () => {
    const note = makeNote({ kind: 'decision', meta: { options: 'A\nBeta', choice: 'Beta' } });
    const props = makeProps({ editing: true, note });
    const view = render(<DECISION_NODE.Body {...props} />);
    const list = screen.getByLabelText('Decision options, one per line');
    fireEvent.change(list, { target: { value: 'A\nBet' } });
    expect(props.board.setNoteMeta).toHaveBeenLastCalledWith('idea-1', { options: 'A\nBet' });
    fireEvent.change(list, { target: { value: 'A\nBeta' } });
    view.rerender(
      <DECISION_NODE.Body
        {...props}
        note={{ ...note, meta: { ...note.meta, options: 'A\nBeta' } }}
      />,
    );
    view.unmount();
    expect(props.board.setNoteMeta).not.toHaveBeenCalledWith('idea-1', {
      choice: null,
      decidedAt: null,
    });

    const gone = makeProps({ editing: true, note });
    const again = render(<DECISION_NODE.Body {...gone} />);
    again.rerender(
      <DECISION_NODE.Body {...gone} note={{ ...note, meta: { ...note.meta, options: 'A\nC' } }} />,
    );
    again.unmount();
    expect(gone.board.setNoteMeta).toHaveBeenCalledWith('idea-1', {
      choice: null,
      decidedAt: null,
    });
    expect(gone.board.updateNote).toHaveBeenCalledWith('idea-1', { status: 'open' });
  });

  it('a decision shows its options and the rich rationale editor together', async () => {
    const props = makeProps({
      editing: true,
      note: makeNote({ kind: 'decision', meta: { options: 'A\nB' }, body: 'because' }),
    });
    render(<DECISION_NODE.Body {...props} />);
    expect(screen.getByLabelText('Decision options, one per line')).toBeTruthy();
    expect(await screen.findByLabelText('Mock draft editor')).toBeTruthy();
  });
});

describe('IdeaTextCardBody — checklists and actions', () => {
  it('toggles a checklist item inside a Draft note through updateNoteRich', () => {
    const props = makeProps({
      note: makeNote({ rich: checklistDoc, body: 'Todo\n- [ ] Clarify\n- [x] Code' }),
    });
    render(<IDEA_NODE.Body {...props} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Clarify' }));
    const [id, raw] = (props.board.updateNoteRich as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      string,
    ];
    expect(id).toBe('idea-1');
    const parsed = JSON.parse(raw) as { blocks: { key: string; text: string }[] };
    expect(parsed.blocks.find((item) => item.key === 'a')?.text).toBe('- [x] Clarify');
    expect(props.board.updateNoteBlocks).not.toHaveBeenCalled();
    expect(props.board.updateNote).toHaveBeenCalledWith('idea-1', { status: 'done' });
  });

  it('"Edit text" edits in place and "Open in editor" opens the dialog', () => {
    const props = makeProps({ note: makeNote({ body: 'x' }) });
    const actions = IDEA_NODE.actions!(props);
    actions.find((action) => action.id === 'edit')!.run();
    expect(props.setEditing).toHaveBeenCalledWith(true);
    actions.find((action) => action.id === 'open-editor')!.run();
    expect(props.env.openEditor).toHaveBeenCalledWith('idea-1');
    const question = makeProps({ note: makeNote({ kind: 'question' }) });
    const questionActions = QUESTION_NODE.actions!(question);
    questionActions.find((action) => action.id === 'edit')!.run();
    expect(question.setEditing).toHaveBeenCalledWith(true);
    expect(questionActions.some((action) => action.id === 'open-editor')).toBe(true);
  });

  it('"Make a checklist" writes `- [ ]` lines into a Draft document', () => {
    const props = makeProps({
      note: makeNote({ rich: richDoc, body: 'bold plan\nfirst\nsecond' }),
    });
    IDEA_NODE.actions!(props)
      .find((action) => action.id === 'make-checklist')!
      .run();
    const raw = (props.board.updateNoteRich as ReturnType<typeof vi.fn>).mock
      .calls[0]![1] as string;
    const parsed = JSON.parse(raw) as { blocks: { text: string }[] };
    expect(parsed.blocks.map((item) => item.text)).toEqual([
      '- [ ] bold plan',
      '- [ ] first',
      '- [ ] second',
    ]);
    expect(props.board.updateNoteBlocks).not.toHaveBeenCalled();
  });

  it('keeps the block-editor path for cards that still carry blocks', () => {
    const blocksJson = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'Do it', props: {} },
    ]);
    const props = makeProps({ note: makeNote({ blocksJson, body: 'Do it' }) });
    IDEA_NODE.actions!(props)
      .find((action) => action.id === 'make-checklist')!
      .run();
    expect(props.board.updateNoteBlocks).toHaveBeenCalled();
    expect(props.board.updateNoteRich).not.toHaveBeenCalled();
  });
});

describe('IdeaTextCardBody — settings', () => {
  it('writes text size and alignment, and every text kind renders with them', () => {
    for (const module of [IDEA_NODE, QUESTION_NODE, DECISION_NODE]) {
      const Settings = module.Settings!;
      const props = makeProps({ note: makeNote({ kind: module.kind }) });
      render(<Settings {...props} />);
      fireEvent.click(screen.getByRole('button', { name: 'L' }));
      expect(props.board.setNoteMeta).toHaveBeenCalledWith('idea-1', { textSize: 'lg' });
      fireEvent.click(screen.getByRole('button', { name: 'Center' }));
      expect(props.board.setNoteMeta).toHaveBeenCalledWith('idea-1', { align: 'center' });
      fireEvent.click(screen.getByRole('button', { name: 'M' }));
      expect(props.board.setNoteMeta).toHaveBeenCalledWith('idea-1', { textSize: null });
      cleanup();

      const styled = makeNote({
        kind: module.kind,
        body: 'Hello',
        meta: { textSize: 'lg', align: 'center' },
      });
      const { container } = render(<module.Body {...makeProps({ note: styled })} />);
      const frame = container.querySelector('.idea-text-frame') as HTMLElement;
      expect(frame.dataset.size).toBe('lg');
      expect(frame.dataset.align).toBe('center');
      cleanup();
    }
  });

  it('ticks the "decided" clock only while the card can be read', () => {
    const note = makeNote({
      kind: 'decision',
      meta: { options: 'A\nB', choice: 'B', decidedAt: Date.now() - 60_000 },
    });
    const tick = vi.spyOn(window, 'setInterval');
    render(<DECISION_NODE.Body {...makeProps({ note, far: true })} />);
    render(<DECISION_NODE.Body {...makeProps({ note, onStage: false })} />);
    expect(tick).not.toHaveBeenCalledWith(expect.any(Function), 60_000);
    render(<DECISION_NODE.Body {...makeProps({ note })} />);
    expect(tick).toHaveBeenCalledWith(expect.any(Function), 60_000);
    tick.mockRestore();
  });

  it('logs "Ask now" and parks a card as their own undo steps', () => {
    const question = makeProps({ note: makeNote({ kind: 'question' }) });
    QUESTION_NODE.actions!(question)
      .find((entry) => entry.id === 'ask-now')!
      .run();
    expect(question.board.checkpoint).toHaveBeenCalledTimes(1);
    expect(question.board.setNoteMeta).toHaveBeenCalledWith('idea-1', {
      askedAt: expect.any(Number),
    });
    const idea = makeProps();
    IDEA_NODE.actions!(idea)
      .find((entry) => entry.id === 'park')!
      .run();
    expect(idea.board.checkpoint).toHaveBeenCalledTimes(1);
    expect(idea.board.updateNote).toHaveBeenCalledWith('idea-1', {
      status: 'open',
      priority: false,
    });
  });

  it('ignores a peer-written decision time past the Date range instead of crashing', () => {
    const note = makeNote({
      kind: 'decision',
      meta: { options: 'A\nB', choice: 'B', decidedAt: 1e16 },
    });
    render(<DECISION_NODE.Body {...makeProps({ note })} />);
    expect(screen.queryByText(/^Decided/)).toBeNull();
  });

  it('shows when a decision was made', () => {
    const now = Date.now();
    const note = makeNote({
      kind: 'decision',
      meta: { options: 'A\nB', choice: 'B', decidedAt: now - 3 * 60_000 },
    });
    render(<DECISION_NODE.Body {...makeProps({ note })} />);
    expect(screen.getByText('Decided 3m ago')).toBeTruthy();
    expect(decidedAgo(now - 30_000, now)).toBe('Decided just now');
    expect(decidedAgo(now - 5 * 3_600_000, now)).toBe('Decided 5h ago');
    expect(decidedAgo(now - 2 * 86_400_000, now)).toBe('Decided 2d ago');
  });

  it('edits the options list and the choice from Settings', () => {
    const Settings = DECISION_NODE.Settings!;
    const note = makeNote({ kind: 'decision', meta: { options: 'A\nB', choice: 'B' } });
    const props = makeProps({ note });
    render(<Settings {...props} />);
    const area = screen.getByRole('textbox', { name: 'Decision options' });
    fireEvent.change(area, { target: { value: 'A\nC\nA' } });
    fireEvent.blur(area);
    // The choice was edited away: the decision reopens.
    expect(props.board.setNoteMeta).toHaveBeenCalledWith('idea-1', {
      options: 'A\nC',
      choice: null,
      decidedAt: null,
    });
    expect(props.board.updateNote).toHaveBeenCalledWith('idea-1', { status: 'open' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Chosen option' }), {
      target: { value: 'A' },
    });
    expect(props.board.setNoteMeta).toHaveBeenCalledWith('idea-1', {
      choice: 'A',
      decidedAt: expect.any(Number),
    });
    expect(props.board.updateNote).toHaveBeenCalledWith('idea-1', { status: 'done' });
    cleanup();

    render(<Settings {...makeProps({ note, board: makeBoard({ canEdit: false }) })} />);
    for (const control of [
      ...screen.getAllByRole('button'),
      screen.getByRole('textbox', { name: 'Decision options' }),
      screen.getByRole('combobox', { name: 'Chosen option' }),
    ])
      expect(control).toHaveProperty('disabled', true);
  });
});

describe('IdeaTextCardBody — decision meta from a peer', () => {
  it('reads options from the stored ceiling only, case-insensitively unique, at most six', () => {
    const flood = Array.from({ length: 8000 }, (_, i) => ['A', 'a', 'B'][i % 3]).join('\n');
    const summary = DECISION_NODE.summary!(
      makeNote({ kind: 'decision', meta: { options: `${flood}\nLate` } }),
    );
    expect(summary).toBe('Options: A / B');
    const many = 'one\ntwo\nthree\nfour\nfive\nsix\nseven';
    expect(DECISION_NODE.summary!(makeNote({ kind: 'decision', meta: { options: many } }))).toBe(
      'Options: one / two / three / four / five / six',
    );
  });

  it('clamps an oversized choice to what an option can hold', () => {
    const summary = DECISION_NODE.summary!(
      makeNote({ kind: 'decision', meta: { choice: 'x'.repeat(16_000) } }),
    );
    expect(summary).toBe(`Decided: ${'x'.repeat(720)}`);
  });
});
