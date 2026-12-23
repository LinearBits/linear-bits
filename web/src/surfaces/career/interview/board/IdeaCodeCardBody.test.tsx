/** @vitest-environment happy-dom */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { ComponentType } from 'react';
import {
  registerSurfaceSlots,
  type TypeAlongSnippetSlotProps,
} from '@/components/shared/surfaceSlotRegistry';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { setReferenceAccess } from './ideaReferenceAccess';
import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { IdeaLink, IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const copyTextToClipboard = vi.hoisted(() => vi.fn(async (_text: string) => true));
const downloadText = vi.hoisted(() => vi.fn());
vi.mock('../interviewControls', () => ({ copyTextToClipboard }));
const runOnPiston = vi.hoisted(() =>
  vi.fn(async (_request: { code: string; lang: string; stdin?: string; signal?: AbortSignal }) => ({
    ok: true,
    stdout: 'out',
    stderr: '',
    exitCode: 0,
    timeMs: 7,
    engine: 'piston',
  })),
);
vi.mock('@/lib/run/pistonRunner', () => ({ runOnPiston }));
const runJsInWorker = vi.hoisted(() =>
  vi.fn(async (_request: { code: string; lang: string; stdin?: string; signal?: AbortSignal }) => ({
    ok: true,
    stdout: 'worker out',
    stderr: '',
    exitCode: 0,
    timeMs: 2,
    engine: 'worker',
  })),
);
vi.mock('@/lib/run/jsWorkerRunner', () => ({ runJsInWorker }));
const promptLockedAccess = vi.hoisted(() => vi.fn());
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess }),
}));
vi.mock('../toolkit/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../toolkit/shared')>()),
  downloadText,
}));
const itemAccess = vi.hoisted(() => ({
  current: { state: 'open' } as
    | { state: 'open' | 'resolving' }
    | {
        state: 'locked';
        reason: 'sign-in' | 'plan';
      },
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => itemAccess.current,
}));
/** Authorized API rows; `loads` records who asked for a solution. */
const references = vi.hoisted(() => ({
  code: { 'two-sum': 'secret', 'three-sum': 'answer' } as Record<string, string>,
  loads: [] as string[],
  proOnly: false,
}));
vi.mock('@/platform/api/contentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/contentApi')>()),
  pullProblemSolutions: async (id: string) => {
    references.loads.push(id);
    const name = references.code[id];
    return {
      ok: true,
      data: {
        problemId: id,
        recorded: true,
        solutions: name
          ? [
              { language: 'java', file: 'Solution.java', code: `class ${name} {}` },
              ...(references.proOnly
                ? []
                : [
                    { language: 'python', file: 'solution.py', code: `def ${name}(): pass` },
                    { language: 'go', file: 'solution.go', code: `func ${name}() {}` },
                  ]),
            ]
          : [],
        proSolutionLanguages: references.proOnly ? ['python', 'go'] : [],
      },
    };
  },
}));

import {
  CODE_NODE,
  IdeaCodeCardBody,
  backspaceEdit,
  codeFileName,
  codeLanguageOf,
  commentEdit,
  detectCodeLanguage,
  highlightCode,
  indentEdit,
  lastRunMeta,
  LAST_RUN_OUTPUT_LIMIT,
  newlineEdit,
  pairEdit,
  tidyCode,
} from './IdeaCodeCardBody';
import { IDEA_META_VALUE_LIMIT } from './ideaBoardDocument';
import { allNodeActions } from './ideaNodeCommonActions';
import { referenceCodeHidden } from './ideaNodeKinds';
import { REFERENCE_SOLUTION_LINE, loadNodeKind } from './ideaNodeLoader';
import { loadReferenceCode, resetReferenceCodeForTests } from './ideaReferenceCode';

/** Mirrors IdeaNodeCard's NODE_NO_DRAG: anything matching it never starts a card move. */
const NO_DRAG =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="toolbar"], .nodrag';

function makeNote(over: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'code-1',
    title: 'Two Sum',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'code',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: 'typescript',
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
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
    ...over,
  } as unknown as IdeaBoardApi;
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

function makeEnv(over: Partial<IdeaNodeEnv> = {}): IdeaNodeEnv {
  return {
    runtime,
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
  const found = CODE_NODE.actions?.(props).find((entry) => entry.id === id);
  if (!found) throw new Error(`missing action ${id}`);
  return found;
}

beforeAll(() => {
  registerSurfaceSlots({
    TypeAlongSnippet: TypeAlongSnippet as unknown as ComponentType<TypeAlongSnippetSlotProps>,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  references.proOnly = false;
  references.code['two-sum'] = 'secret';
});

describe('IdeaCodeCardBody — views', () => {
  it('uses the reusable Type-along view while keeping source editing explicit', () => {
    const props = makeProps({ note: makeNote({ body: 'const x = 1; // one\nreturn "hi";' }) });
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );

    expect(container.querySelector('.tal-snippet')).toBeTruthy();
    expect(container.querySelector('.tal-root--embed')).toBeTruthy();
    expect(container.querySelector('.idea-code__input')).toBeNull();
    expect(container.querySelector('.tal-line')?.closest(NO_DRAG)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit source' }));
    expect(props.setEditing).toHaveBeenCalledWith(true);
  });

  it('mounts the typing node when it reaches the stage and keeps it while panning away', () => {
    const props = makeProps({ note: makeNote({ body: 'const x = 1;' }), onStage: false });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    expect(view.container.querySelector('.tal-snippet')).toBeNull();

    view.rerender(<IdeaCodeCardBody {...props} onStage />);
    const snippet = view.container.querySelector('.tal-snippet');
    expect(snippet).toBeTruthy();

    view.rerender(<IdeaCodeCardBody {...props} onStage={false} />);
    expect(view.container.querySelector('.tal-snippet')).toBe(snippet);
  });

  it('keeps the Type-along gutter in sync with the card setting', () => {
    const note = makeNote({ body: 'const x = 1;' });
    const board = makeBoard();
    const props = makeProps({ note, board });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Hide line numbers' }));
    expect(board.checkpoint).toHaveBeenCalledOnce();
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { numbers: false });

    view.rerender(<IdeaCodeCardBody {...props} note={{ ...note, meta: { numbers: false } }} />);
    expect(view.container.querySelector('.tal-gutter')).toBeNull();
  });

  it('allows a read-only viewer to hide line numbers without changing the board', () => {
    const board = makeBoard({ canEdit: false });
    const view = render(
      <IdeaCodeCardBody {...makeProps({ note: makeNote({ body: 'const x = 1;' }), board })} />,
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Hide line numbers' }));
    expect(view.container.querySelector('.tal-gutter')).toBeNull();
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('keeps an intentionally empty card empty and never offers to run code', () => {
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps()} />
      </RuntimeProvider>,
    );
    expect(screen.getByText('Double-click or press Enter to write or paste code')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /run/i })).toBeNull();
  });

  it('shows Big-O chips from meta at rest', () => {
    const props = makeProps({ note: makeNote({ body: 'x', meta: { time: 'n', space: 'O(1)' } }) });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    expect(screen.getByTitle('Time complexity: O(n)')).toBeTruthy();
    expect(screen.getByTitle('Space complexity: O(1)')).toBeTruthy();
  });

  it('edits inline: typing writes the body, Tab indents, Esc leaves edit mode', () => {
    const board = makeBoard();
    const setEditing = vi.fn();
    const props = makeProps({ note: makeNote({ body: 'a' }), board, editing: true, setEditing });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );

    const input = screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement;
    expect(input.value).toBe('a');
    expect(board.checkpoint).toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'ab' } });
    expect(board.updateNote).toHaveBeenLastCalledWith('code-1', { body: 'ab' });

    // The editor keeps its own draft while the board's echo is outstanding.
    expect(input.value).toBe('ab');
    input.setSelectionRange(0, 0);
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(board.updateNote).toHaveBeenLastCalledWith('code-1', { body: '  ab' });

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(setEditing).toHaveBeenCalledWith(false);
    // No linked problem → nothing to mirror.
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('keeps keystrokes and the caret in place when the board echoes them late', () => {
    const board = makeBoard();
    const props = makeProps({ note: makeNote({ body: 'ab' }), board, editing: true });
    const { rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    const input = screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement;

    input.setSelectionRange(1, 1);
    fireEvent.change(input, { target: { value: 'aXb' } });
    input.setSelectionRange(2, 2);
    fireEvent.change(input, { target: { value: 'aXYb' } });
    input.setSelectionRange(3, 3);
    // The first keystroke's echo arrives after the second was typed: ignored.
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} note={makeNote({ body: 'aXb' })} />
      </RuntimeProvider>,
    );
    expect(input.value).toBe('aXYb');
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} note={makeNote({ body: 'aXYb' })} />
      </RuntimeProvider>,
    );
    expect(input.value).toBe('aXYb');
    expect(input.selectionStart).toBe(3);
  });

  it("adopts a teammate's edit and shifts the caret past text inserted before it", () => {
    const board = makeBoard();
    const props = makeProps({ note: makeNote({ body: 'abc' }), board, editing: true });
    const { rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    const input = screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement;
    input.focus();
    input.setSelectionRange(2, 2);
    rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} note={makeNote({ body: '12abc' })} />
      </RuntimeProvider>,
    );
    expect(input.value).toBe('12abc');
    expect(input.selectionStart).toBe(4);
  });

  it('auto-closes brackets and quotes, steps over closers and deletes empty pairs', () => {
    const board = makeBoard();
    render(
      <IdeaCodeCardBody {...makeProps({ note: makeNote({ body: 'f' }), board, editing: true })} />,
    );
    const input = screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement;
    input.setSelectionRange(1, 1);
    fireEvent.keyDown(input, { key: '(' });
    expect(board.updateNote).toHaveBeenLastCalledWith('code-1', { body: 'f()' });
    expect(input.selectionStart).toBe(2);
    // Typing the closer steps over it, and the next keystroke stays put.
    fireEvent.keyDown(input, { key: ')' });
    expect(input.selectionStart).toBe(3);
    fireEvent.change(input, { target: { value: 'f();' } });
    expect(input.selectionStart).toBe(4);
    input.setSelectionRange(2, 2);
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(board.updateNote).toHaveBeenLastCalledWith('code-1', { body: 'f;' });
  });

  it('edits complexity and language from the edit bar', () => {
    const board = makeBoard();
    render(
      <IdeaCodeCardBody {...makeProps({ note: makeNote({ body: 'x' }), board, editing: true })} />,
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Time complexity' }), {
      target: { value: 'n log n' },
    });
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { time: 'n log n' });

    fireEvent.change(screen.getByRole('combobox', { name: 'Code language' }), {
      target: { value: 'python' },
    });
    expect(board.updateNote).toHaveBeenCalledWith('code-1', { language: 'python' });
  });

  it('Esc anywhere on the edit bar saves and leaves edit mode', () => {
    const setEditing = vi.fn();
    render(
      <IdeaCodeCardBody
        {...makeProps({ note: makeNote({ body: 'x' }), editing: true, setEditing })}
      />,
    );
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Code language' }), { key: 'Escape' });
    expect(setEditing).toHaveBeenCalledTimes(1);
    expect(setEditing).toHaveBeenCalledWith(false);
  });

  it('keeps a zoomed-out card to a few plain rows and no console', () => {
    const body = Array.from({ length: 80 }, (_, index) => `const v${index} = ${index};`).join('\n');
    const lastRun = lastRunMeta({ ok: true, stdout: 'o', stderr: '', exitCode: 0, timeMs: 1 });
    const note = makeNote({ body, meta: { lastRun } });
    const { container } = render(<IdeaCodeCardBody {...makeProps({ note, far: true })} />);
    expect(container.querySelectorAll('.idea-code__row').length).toBeLessThanOrEqual(12);
    expect(container.querySelector('.idea-code__t-kw')).toBeNull();
    expect(container.querySelector('.idea-code__console')).toBeNull();
    cleanup();
    const near = render(<IdeaCodeCardBody {...makeProps({ note })} />);
    expect(near.container.querySelectorAll('.tal-line')).toHaveLength(80);
    expect(near.container.querySelector('.idea-code__console')).not.toBeNull();
  });

  it('keeps Type-along read-only when source editing is unavailable', () => {
    const props = makeProps({
      note: makeNote({ body: 'x' }),
      board: makeBoard({ canEdit: false }),
      editing: true,
    });
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    expect(container.querySelector('.tal-snippet')).toBeTruthy();
    expect(container.querySelector('.idea-code__input')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit source' })).toBeNull();
  });

  it('opens a plain code node in Java and switches language from the Type-along view', () => {
    const props = makeProps({ note: makeNote({ body: 'class Solution {}', language: '' }) });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    const language = screen.getByRole('combobox', { name: 'Code language' });
    expect((language as HTMLSelectElement).value).toBe('java');
    fireEvent.change(language, { target: { value: 'python' } });
    expect(props.board.updateNote).toHaveBeenCalledWith('code-1', { language: 'python' });
  });

  it('labels the header badge with the language and line count', () => {
    const Badge = CODE_NODE.Badge!;
    render(<Badge {...makeProps({ note: makeNote({ body: 'a\nb', language: 'py' }) })} />);
    const chip = screen.getByText('PY');
    expect(chip.getAttribute('title')).toBe('Python · 2 lines');
  });
});

describe('CODE_NODE — actions', () => {
  it('never ends a menu label with an ellipsis', () => {
    const props = makeProps({ note: makeNote({ body: 'x', meta: { scratch: true } }) });
    for (const entry of CODE_NODE.actions!(props)) expect(entry.label).not.toContain('…');
  });

  it('keeps at most three primary actions and enters inline edit', () => {
    const props = makeProps();
    const actions = CODE_NODE.actions!(props);
    expect(actions.filter((entry) => entry.primary).length).toBeLessThanOrEqual(3);
    expect(CODE_NODE.edit).toBe('inline');
    action(props, 'edit-code').run();
    expect(props.setEditing).toHaveBeenCalledWith(true);
  });

  it('disables editing actions on a read-only board but keeps copy and download', () => {
    const props = makeProps({
      note: makeNote({ body: 'x' }),
      board: makeBoard({ canEdit: false }),
    });
    for (const id of [
      'edit-code',
      'language',
      'complexity',
      'wrap',
      'tidy',
      'add-test',
      'ask-code',
    ])
      expect(action(props, id).disabled).toBe(true);
    expect(action(props, 'copy-code').disabled).toBe(false);
    expect(action(props, 'download').disabled).toBe(false);
  });

  it('copies the code and confirms', async () => {
    const props = makeProps({ note: makeNote({ body: 'print(1)' }) });
    action(props, 'copy-code').run();
    expect(copyTextToClipboard).toHaveBeenCalledWith('print(1)');
    await vi.waitFor(() => expect(props.env.notify).toHaveBeenCalledWith('Code copied'));
  });

  it('builds out linked test-case and question cards', () => {
    const props = makeProps({ note: makeNote({ body: 'function twoSum(nums) {}' }) });
    action(props, 'add-test').run();
    expect(props.env.addLinked).toHaveBeenCalledWith(
      'code-1',
      expect.objectContaining({ kind: 'idea', title: 'Test: Two Sum', tags: ['test'] }),
      { side: 'bottom', label: 'tests' },
    );
    action(props, 'ask-code').run();
    expect(props.env.addLinked).toHaveBeenLastCalledWith(
      'code-1',
      expect.objectContaining({ kind: 'question', body: 'Re: function twoSum(nums) {}' }),
      { side: 'right', label: 'asks' },
    );
  });

  it('routes session actions to the toolkit', () => {
    const props = makeProps({ note: makeNote({ body: 'x', meta: { time: 'n' } }) });
    action(props, 'timebox').run();
    expect(props.env.sendToToolkit).toHaveBeenLastCalledWith(
      { intents: [{ type: 'timebox', name: 'Implement: Two Sum', minutes: 15, start: true }] },
      expect.any(String),
    );
    action(props, 'review-poll').run();
    expect(props.env.sendToToolkit).toHaveBeenLastCalledWith(
      {
        intents: [expect.objectContaining({ type: 'poll', kind: 'thumbs' })],
        open: 'polls',
      },
      'Review poll started',
    );
    action(props, 'share-notes').run();
    expect(props.env.sendToToolkit).toHaveBeenLastCalledWith(
      {
        intents: [
          expect.objectContaining({
            type: 'note',
            list: 'decisions',
            text: expect.stringContaining('Time O(n)'),
          }),
        ],
      },
      expect.any(String),
    );
  });

  it('toggles word wrap in meta', () => {
    const props = makeProps();
    action(props, 'wrap').run();
    expect(props.board.setNoteMeta).toHaveBeenCalledWith('code-1', { wrap: true });
    const wrapped = makeProps({ note: makeNote({ meta: { wrap: true } }) });
    expect(action(wrapped, 'wrap').active).toBe(true);
    action(wrapped, 'wrap').run();
    expect(wrapped.board.setNoteMeta).toHaveBeenCalledWith('code-1', { wrap: null });
  });

  it('tidies whitespace as one undo step', () => {
    const props = makeProps({
      note: makeNote({ body: '\tif (x) {   \n\t\treturn 1;\n\n\n}\n\n' }),
    });
    action(props, 'tidy').run();
    expect(props.board.checkpoint).toHaveBeenCalled();
    expect(props.board.updateNote).toHaveBeenCalledWith('code-1', {
      body: '  if (x) {\n    return 1;\n\n}',
    });
  });

  it('downloads a file named from the title and language', () => {
    const props = makeProps({ note: makeNote({ body: 'x = 1', language: 'python' }) });
    action(props, 'download').run();
    expect(downloadText).toHaveBeenCalledWith('Two-Sum.py', 'x = 1\n', 'text/plain;charset=utf-8');
  });

  it('drops "Open my Scratch" while the scratch flag is off, keeping the pull', () => {
    const code = makeNote({ body: 'x', meta: { scratch: true } });
    const problem = makeNote({ id: 'p-1', kind: 'problem', referenceId: 'two-sum' });
    const link = { id: 'l-1', source: 'p-1', target: 'code-1', label: '' } as IdeaLink;
    const board = makeBoard({ notes: [code, problem], links: [link] });
    const ids = (env: IdeaNodeEnv) =>
      CODE_NODE.actions!(makeProps({ note: code, board, env })).map((entry) => entry.id);

    expect(ids(makeEnv())).toContain('open-scratch');
    const off = ids(makeEnv({ scratchEnabled: () => false }));
    expect(off).not.toContain('open-scratch');
    expect(off).toContain('pull-scratch');
  });

  it('opens a linked problem in the studio and mirrors it for the header link', () => {
    const code = makeNote({ body: 'x' });
    const problem = makeNote({ id: 'p-1', kind: 'problem', referenceId: 'two-sum' });
    const link = { id: 'l-1', source: 'p-1', target: 'code-1', label: '' } as IdeaLink;
    const board = makeBoard({ notes: [code, problem], links: [link] });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const props = makeProps({ note: code, board });

    action(props, 'open-problem').run();
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining('item=two-sum'),
      '_blank',
      'noopener,noreferrer',
    );
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { problem: 'two-sum' });
    expect(CODE_NODE.actions!(props).some((entry) => entry.id === 'problem-canvas')).toBe(false);

    expect(CODE_NODE.actions!(makeProps()).some((entry) => entry.id === 'open-problem')).toBe(
      false,
    );
    expect(CODE_NODE.href?.(makeNote({ meta: { problem: 'two-sum' } }))).toContain('item=two-sum');
    expect(CODE_NODE.href?.(makeNote())).toBeNull();
  });

  it('summarises as fenced Markdown with complexity', () => {
    const note = makeNote({ body: 'x = 1\n', language: 'python', meta: { time: 'n', space: '1' } });
    expect(CODE_NODE.summary?.(note)).toBe('```py\nx = 1\n```\nTime O(n) · Space O(1)');
    expect(CODE_NODE.summary?.(makeNote())).toBe('');
  });
});

describe('code helpers', () => {
  it('resolves language aliases and defaults', () => {
    expect(codeLanguageOf({ language: 'py' })).toBe('python');
    expect(codeLanguageOf({ language: 'C++' })).toBe('cpp');
    expect(codeLanguageOf({ language: '' })).toBe('java');
    expect(codeLanguageOf({ language: 'haskell' })).toBe('java');
    expect(codeFileName({ title: 'Solution.java', language: 'go' })).toBe('Solution.go');
    expect(codeFileName({ title: '', language: 'rust' })).toBe('snippet.rs');
  });

  it('highlights across lines and keeps Rust lifetimes plain', () => {
    const lines = highlightCode('/* a\nb */ let s = 1;', 'javascript');
    expect(lines).toHaveLength(2);
    expect(lines[1]?.[0]).toEqual({ t: 'com', v: 'b */' });
    const rust = highlightCode("fn f<'a>(x: &'a str) -> char { 'c' }", 'rust').flat();
    expect(rust.filter((token) => token.t === 'str').map((token) => token.v)).toEqual(["'c'"]);
    expect(highlightCode('SELECT id FROM users', 'sql')[0]?.[0]).toEqual({ t: 'kw', v: 'SELECT' });
  });

  it('detects common languages from pasted code', () => {
    expect(
      detectCodeLanguage(
        'class Solution:\n    def twoSum(self, nums: List[int]) -> List[int]:\n        pass',
      ),
    ).toBe('python');
    expect(detectCodeLanguage('func twoSum(nums []int, target int) []int {\n\treturn nil\n}')).toBe(
      'go',
    );
    expect(detectCodeLanguage('func twoSum(_ nums: [Int]) -> [Int] {\n  return []\n}')).toBe(
      'swift',
    );
    expect(detectCodeLanguage('class Solution {\npublic:\n    vector<int> twoSum() {}\n};')).toBe(
      'cpp',
    );
    expect(detectCodeLanguage('class Solution {\n    public int[] twoSum(int[] nums) {}\n}')).toBe(
      'java',
    );
    expect(detectCodeLanguage('fn main() {\n    let mut v = vec![];\n}')).toBe('rust');
    expect(detectCodeLanguage('{"a": [1, 2]}')).toBe('json');
    expect(detectCodeLanguage('SELECT name FROM users WHERE id = 1;')).toBe('sql');
    expect(detectCodeLanguage('function f(a: number): string {\n  return "";\n}')).toBe(
      'typescript',
    );
    expect(detectCodeLanguage('const f = (a) => a + 1;')).toBe('javascript');
    expect(detectCodeLanguage('Remember to ask about edge cases')).toBeNull();
  });

  it('indents and outdents whole lines for multi-line selections', () => {
    const value = 'a\nb\n\nc';
    expect(indentEdit({ value, start: 0, end: value.length }, '  ', false)).toEqual({
      from: 0,
      to: value.length,
      insert: '  a\n  b\n\n  c',
      selStart: 0,
      selEnd: 12,
    });
    const indented = '    a\n  b';
    expect(indentEdit({ value: indented, start: 0, end: indented.length }, '  ', true).insert).toBe(
      '  a\nb',
    );
    // Caret outdent keeps the caret on its character.
    expect(indentEdit({ value: '    a', start: 5, end: 5 }, '  ', true)).toMatchObject({
      insert: '  a',
      selStart: 3,
    });
  });

  it('keeps indentation on Enter and splits brackets', () => {
    expect(newlineEdit({ value: '  foo();', start: 8, end: 8 }, '  ', 'typescript').insert).toBe(
      '\n  ',
    );
    expect(newlineEdit({ value: 'if (x) {}', start: 8, end: 8 }, '  ', 'typescript')).toEqual({
      from: 8,
      to: 8,
      insert: '\n  \n',
      selStart: 11,
      selEnd: 11,
    });
    expect(newlineEdit({ value: 'def f():', start: 8, end: 8 }, '    ', 'python').insert).toBe(
      '\n    ',
    );
  });

  it('backspaces to the previous indent stop and toggles line comments', () => {
    expect(backspaceEdit({ value: '    x', start: 4, end: 4 }, '  ')).toMatchObject({
      from: 2,
      to: 4,
    });
    expect(backspaceEdit({ value: 'ab', start: 2, end: 2 }, '  ')).toBeNull();
    const on = commentEdit({ value: '  a\n  b', start: 0, end: 7 }, '//');
    expect(on?.insert).toBe('  // a\n  // b');
    expect(commentEdit({ value: on?.insert ?? '', start: 0, end: 13 }, '//')?.insert).toBe(
      '  a\n  b',
    );
    expect(commentEdit({ value: 'x', start: 0, end: 0 }, null)).toBeNull();
  });

  it('tidies without touching Go tab indentation', () => {
    expect(tidyCode('func f() {\n\treturn  \n}\n', 'go')).toBe('func f() {\n\treturn\n}');
    expect(tidyCode('a\u00a0= 1\u200b', 'python')).toBe('a = 1');
  });
});

describe('pairEdit', () => {
  const at = (value: string, start: number, end = start) => ({ value, start, end });
  it('closes an opener before whitespace or a closer, not before a word', () => {
    expect(pairEdit(at('x ', 1), '[', '  ')).toMatchObject({ insert: '[]', selStart: 2 });
    expect(pairEdit(at('ab', 1), '(', '  ')).toBeNull();
  });
  it('wraps a selection in the pair and keeps it selected', () => {
    expect(pairEdit(at('abc', 0, 3), '"', '  ')).toMatchObject({
      insert: '"abc"',
      selStart: 1,
      selEnd: 4,
    });
  });
  it('steps over a matching closer and leaves apostrophes alone', () => {
    expect(pairEdit(at('()', 1), ')', '  ')).toMatchObject({ insert: '', selStart: 2 });
    expect(pairEdit(at('don', 3), "'", '  ')).toBeNull();
  });
  it('leaves a brace typed before code on its line as a plain insert', () => {
    expect(pairEdit(at('{\n    foo', 6), '}', '  ')).toBeNull();
  });
  it('outdents a closing brace typed on an indent-only line', () => {
    expect(pairEdit(at('{\n    ', 6), '}', '  ')).toMatchObject({
      from: 2,
      insert: '  }',
      selStart: 5,
    });
  });
});

describe('IdeaCodeCardBody — interview controls', () => {
  it('lets the interviewer lock the code so a guest can read but not edit it', () => {
    const host = makeProps({ env: makeEnv({ role: () => 'host' }) });
    action(host, 'lock-code').run();
    expect(host.board.setNoteMeta).toHaveBeenCalledWith('code-1', { locked: true });

    const locked = makeNote({ body: 'x = 1', meta: { locked: true } });
    const guest = makeProps({ note: locked, editing: true, env: makeEnv({ role: () => 'guest' }) });
    expect(action(guest, 'edit-code').disabled).toBe(true);
    expect(action(guest, 'lock-code').disabled).toBe(true);
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...guest} />
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('textbox', { name: 'Code editor' })).toBeNull();
    cleanup();
    render(<IdeaCodeCardBody {...guest} env={makeEnv({ role: () => 'host' })} />);
    expect(screen.getByRole('textbox', { name: 'Code editor' })).toBeTruthy();
  });

  it('cycles a shared text size that the card renders with', () => {
    const props = makeProps();
    expect(action(props, 'text-size').label).toBe('Text size: Small');
    action(props, 'text-size').run();
    expect(props.board.setNoteMeta).toHaveBeenCalledWith('code-1', { font: 'md' });
    const large = makeProps({ note: makeNote({ body: 'x', meta: { font: 'lg' } }) });
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...large} />
      </RuntimeProvider>,
    );
    const root = container.querySelector('.idea-code') as HTMLElement;
    expect(root.style.getPropertyValue('--ic-size')).toBe('16px');
    expect(action(large, 'text-size').label).toBe('Text size: Large');
  });
});

describe('IdeaCodeCardBody — candidate settings', () => {
  // `allNodeActions` reads the code kind through the board's code-split registry.
  beforeEach(() => loadNodeKind('code', runtime));

  const guestEnv = (policy: {
    codeEditable: boolean;
    hideHints: boolean;
    hideSolutions: boolean;
  }) => makeEnv({ role: () => 'guest', candidatePolicy: () => policy });

  it('keeps code read-only for a candidate when the room turns code edits off', () => {
    const props = makeProps({
      editing: true,
      env: guestEnv({ codeEditable: false, hideHints: false, hideSolutions: false }),
    });
    expect(action(props, 'edit-code').disabled).toBe(true);
    expect(action(props, 'tidy').disabled).toBe(true);
    expect(action(props, 'language').disabled).toBe(true);
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('textbox', { name: 'Code editor' })).toBeNull();
  });

  it('drops Studio links for a candidate when solutions are hidden', () => {
    const code = makeNote({ body: 'x' });
    const problem = makeNote({ id: 'p-1', kind: 'problem', referenceId: 'two-sum' });
    const link = { id: 'l-1', source: 'p-1', target: 'code-1', label: '' } as IdeaLink;
    const board = makeBoard({ notes: [code, problem], links: [link] });
    const handlers = { rename: vi.fn(), duplicate: vi.fn() };
    const props = makeProps({
      note: code,
      board,
      env: guestEnv({ codeEditable: true, hideHints: true, hideSolutions: true }),
    });
    expect(allNodeActions(props, handlers).map((a) => a.id)).not.toContain('open-problem');
    const hostIds = allNodeActions(makeProps({ note: code, board }), handlers).map((a) => a.id);
    expect(hostIds).toContain('open-problem');
  });
});

describe('IdeaCodeCardBody — live code execution', () => {
  it('renders a Run button when editing code and displays the execution console output drawer', async () => {
    const props = makeProps({
      note: makeNote({
        body: 'console.log("hello world");',
        meta: {
          lastRun: JSON.stringify({
            ok: true,
            stdout: 'hello world\n',
            stderr: '',
            exitCode: 0,
            timeMs: 42,
          }),
        },
      }),
      editing: true,
    });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('button', { name: 'Run code' })).toBeTruthy();
    expect(screen.getByText('Exit 0')).toBeTruthy();
    expect(screen.getByText('42ms')).toBeTruthy();
    expect(screen.getByText('hello world')).toBeTruthy();
  });

  it('exposes run-code in actions menu', () => {
    const props = makeProps({ note: makeNote({ body: 'print("hi")' }) });
    const actions = CODE_NODE.actions!(props);
    const runAction = actions.find((a) => a.id === 'run-code');
    expect(runAction).toBeDefined();
    expect(runAction?.disabled).toBe(false);
  });
});

describe('IdeaCodeCardBody — a run cut short by unmounting', () => {
  it('does not share "Execution aborted" as the room\'s last run', async () => {
    let started = () => {};
    const running = new Promise<void>((resolve) => (started = resolve));
    runOnPiston.mockImplementationOnce(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          started();
          signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
        }),
    );
    const board = makeBoard();
    const env = makeEnv();
    const props = makeProps({
      note: makeNote({ body: 'print(1)', language: 'python' }),
      board,
      env,
    });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    act(() => {
      action(props, 'run-code').run();
    });
    await running;
    view.unmount();
    await act(async () => {
      await Promise.resolve();
    });
    const writes = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, patch]) => 'lastRun' in patch,
    );
    expect(writes).toEqual([]);
    expect(env.notify).not.toHaveBeenCalledWith('Execution error: Execution aborted');
  });
});

describe('IdeaCodeCardBody — one Run everywhere', () => {
  it('runs from the overflow menu exactly like the in-card Run: stdin, shared result, console', async () => {
    const board = makeBoard();
    const env = makeEnv();
    const note = makeNote({ body: 'print(input())', language: 'python', meta: { stdin: '42' } });
    const props = makeProps({ note, board, env });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    await act(async () => {
      action(props, 'run-code').run();
    });
    expect(runOnPiston).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'print(input())',
        lang: 'python',
        stdin: '42',
      }),
    );
    const write = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.find(
      ([, patch]) => 'lastRun' in patch,
    );
    expect(JSON.parse(write![1].lastRun)).toMatchObject({ ok: true, stdout: 'out', timeMs: 7 });
    // A run's output stays out of undo: ⌘Z steps back through the code only.
    expect(write![2]).toEqual({ untracked: true });
    expect(env.notify).toHaveBeenCalledWith('Ran in 7ms (exit 0)');

    // The shared result opens the console on the card.
    cleanup();
    render(
      <IdeaCodeCardBody {...props} note={{ ...note, meta: { ...note.meta, ...write![1] } }} />,
    );
    expect(screen.getByText('Exit 0')).toBeTruthy();
    expect(screen.getByText('out')).toBeTruthy();
  });

  it('raises the access dialog for a refused run and keeps the shared console', async () => {
    runOnPiston.mockResolvedValueOnce({
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'piston',
      error: 'Running code is part of Pro.',
      denied: { reason: 'pro', message: 'Running code is part of Pro.' },
    } as unknown as Awaited<ReturnType<typeof runOnPiston>>);
    const board = makeBoard();
    const env = makeEnv();
    const props = makeProps({
      note: makeNote({ body: 'print(1)', language: 'python' }),
      board,
      env,
    });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );

    await act(async () => {
      action(props, 'run-code').run();
    });

    expect(promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'plan', feature: 'running code' }),
    );
    expect(
      (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.some(
        ([, patch]) => 'lastRun' in patch,
      ),
    ).toBe(false);
    expect(env.notify).not.toHaveBeenCalled();
  });

  it('runs headless with the same stdin when the card is not mounted', async () => {
    const board = makeBoard();
    const props = makeProps({ note: makeNote({ body: 'x', meta: { stdin: 'in' } }), board });
    action(props, 'run-code').run();
    await waitFor(() => expect(board.setNoteMeta).toHaveBeenCalled());
    expect(runOnPiston).toHaveBeenCalledWith({ code: 'x', lang: 'typescript', stdin: 'in' });
  });

  it('never offers Run to a read-only viewer', () => {
    const viewer = makeProps({
      note: makeNote({
        body: 'x',
        meta: {
          lastRun: lastRunMeta({ ok: true, stdout: 'o', stderr: '', exitCode: 0, timeMs: 1 }),
        },
      }),
      board: makeBoard({ canEdit: false }),
    });
    expect(action(viewer, 'run-code').disabled).toBe(true);
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...viewer} />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('button', { name: 'Re-run code' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Close console' })).toHaveProperty('disabled', false);
  });

  it('closing the console is personal: it does not clear the shared result', () => {
    const props = makeProps({
      note: makeNote({
        body: 'x',
        meta: {
          lastRun: lastRunMeta({ ok: true, stdout: 'o', stderr: '', exitCode: 0, timeMs: 1 }),
        },
      }),
    });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close console' }));
    expect(screen.queryByText('Exit 0')).toBeNull();
    expect(props.board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('caps stored output so a chatty program always fits one meta value', () => {
    const huge = '\u0001'.repeat(50_000);
    const json = lastRunMeta({ ok: false, stdout: huge, stderr: huge, exitCode: 1, timeMs: 3 });
    expect(json.length).toBeLessThanOrEqual(IDEA_META_VALUE_LIMIT);
    const plain = JSON.parse(
      lastRunMeta({ ok: true, stdout: 'a'.repeat(9000), stderr: '', exitCode: 0, timeMs: 1 }),
    );
    expect(plain.stdout.startsWith('a'.repeat(LAST_RUN_OUTPUT_LIMIT))).toBe(true);
    expect(plain.stdout).toContain('output truncated');
  });
});

describe('CODE_NODE — settings', () => {
  it('writes every option as one undo step and is disabled for viewers', () => {
    const Settings = CODE_NODE.Settings!;
    const props = makeProps({ note: makeNote({ body: 'x' }) });
    render(<Settings {...props} />);
    const board = props.board;
    fireEvent.change(screen.getByRole('combobox', { name: 'Code language' }), {
      target: { value: 'python' },
    });
    expect(board.updateNote).toHaveBeenCalledWith('code-1', { language: 'python' });
    fireEvent.click(screen.getByRole('group', { name: 'Tab size' }).querySelectorAll('button')[2]!);
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { tab: 4 });
    fireEvent.click(screen.getByRole('switch', { name: 'Line numbers' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { numbers: false });
    fireEvent.click(
      screen.getByRole('group', { name: 'Text size' }).querySelectorAll('button')[2]!,
    );
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { font: 'lg' });
    const stdin = screen.getByRole('textbox', { name: 'Standard input' });
    fireEvent.change(stdin, { target: { value: '1 2' } });
    fireEvent.blur(stdin);
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { stdin: '1 2' });
    const time = screen.getByRole('textbox', { name: 'Time complexity' });
    fireEvent.change(time, { target: { value: ' n log n ' } });
    fireEvent.blur(time);
    expect(board.setNoteMeta).toHaveBeenCalledWith('code-1', { time: 'n log n' });
    expect(board.checkpoint).toHaveBeenCalledTimes(6);
    cleanup();

    render(<Settings {...makeProps({ board: makeBoard({ canEdit: false }) })} />);
    for (const field of [
      ...screen.getAllByRole('button'),
      ...screen.getAllByRole('switch'),
      ...screen.getAllByRole('textbox'),
      ...screen.getAllByRole('combobox'),
    ])
      expect(field).toHaveProperty('disabled', true);
  });

  it('honours tab size and line numbers in the view and the editor', () => {
    const note = makeNote({ body: 'a', meta: { tab: 4, numbers: false } });
    const board = makeBoard();
    const { container } = render(
      <IdeaCodeCardBody {...makeProps({ note, board, editing: true })} />,
    );
    const root = container.querySelector('.idea-code') as HTMLElement;
    expect(root.getAttribute('data-numbers')).toBe('off');
    expect(root.style.getPropertyValue('--ic-tab')).toBe('4');
    const input = screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement;
    input.setSelectionRange(0, 0);
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(board.updateNote).toHaveBeenLastCalledWith('code-1', { body: '    a' });
    expect(tidyCode('\tx', 'typescript', 2)).toBe('  x');
  });
});

describe('IdeaCodeCardBody — locks and reference solutions', () => {
  afterEach(() => {
    itemAccess.current = { state: 'open' };
  });

  it("keeps a locked card's console inputs read-only for the candidate", () => {
    const note = makeNote({
      body: 'x',
      meta: {
        locked: true,
        lastRun: lastRunMeta({ ok: true, stdout: 'o', stderr: '', exitCode: 0, timeMs: 1 }),
      },
    });
    const guest = makeProps({ note, env: makeEnv({ role: () => 'guest' }) });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...guest} />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Stdin/ }));
    expect(screen.getByRole('textbox', { name: 'Standard input' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Tests/ }));
    expect(screen.getByRole('textbox', { name: 'Expected output' })).toHaveProperty(
      'disabled',
      true,
    );
    cleanup();
    const Settings = CODE_NODE.Settings!;
    render(<Settings {...guest} />);
    for (const name of ['Standard input', 'Expected output'])
      expect(screen.getByRole('textbox', { name })).toHaveProperty('disabled', true);
  });

  it('shows a reference solution only to a viewer who may see the solution', async () => {
    resetReferenceCodeForTests(runtime);
    references.loads.length = 0;
    // The card in the doc holds no code: an entitled viewer loads it for themselves.
    const note = makeNote({ meta: { problem: 'two-sum', reference: true } });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note })} />
      </RuntimeProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('secret'));
    expect(view.container.querySelector('.tal-snippet__lang')?.textContent).toBe('java');
    const languages = screen.getByRole('group', { name: 'Source language' });
    fireEvent.click(within(languages).getByRole('button', { name: 'Python' }));
    expect(view.container.textContent).toContain('def secret()');
    expect(CODE_NODE.summary!(note, runtime)).toContain('def secret()');
    action(makeProps({ note }), 'copy-code').run();
    await waitFor(() => expect(copyTextToClipboard).toHaveBeenCalledWith('def secret(): pass'));
    expect(action(makeProps({ note }), 'copy-code').disabled).toBe(false);
    expect(CODE_NODE.summary!(note, runtime)).toContain('secret');
    // Nothing on the card writes that code back into the doc.
    const ids = CODE_NODE.actions!(makeProps({ note })).map((entry) => entry.id);
    expect(ids).not.toContain('edit-code');
    expect(ids).not.toContain('language');
    expect(ids).not.toContain('detect-language');
    expect(ids).not.toContain('tidy');
    cleanup();

    resetReferenceCodeForTests(runtime);
    references.loads.length = 0;
    itemAccess.current = { state: 'locked', reason: 'plan' };
    const locked = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note })} />
      </RuntimeProvider>,
    );
    expect(locked.container.textContent).not.toContain('secret');
    expect(screen.getByText(/This solution is part of Pro/)).toBeTruthy();
    expect(CODE_NODE.actions!(makeProps({ note }))).toEqual([]);
    expect(CODE_NODE.summary!(note, runtime)).toBe(REFERENCE_SOLUTION_LINE);
    // A viewer the gate keeps out never asks for the code at all.
    expect(references.loads).toEqual([]);
    cleanup();

    itemAccess.current = { state: 'open' };
    const env = makeEnv({
      role: () => 'guest',
      candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions: true }),
    });
    const hidden = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note, env })} />
      </RuntimeProvider>,
    );
    expect(hidden.container.textContent).not.toContain('secret');
    expect(screen.getByText(/The host hid solutions/)).toBeTruthy();
    expect(references.loads).toEqual([]);
  });

  it('keeps Pro language source out of a guest reference card', async () => {
    resetReferenceCodeForTests(runtime);
    references.proOnly = true;
    const note = makeNote({ meta: { problem: 'two-sum', reference: true } });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note })} />
      </RuntimeProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('class secret {}'));
    expect(screen.queryByRole('group', { name: 'Source language' })).toBeNull();
    expect(view.container.textContent).not.toContain('def secret()');
    expect((await loadReferenceCode('two-sum', 'python'))?.lang).toBe('java');
  });

  it('reloads a mounted reference card when the content audience changes', async () => {
    resetReferenceCodeForTests(runtime);
    const note = makeNote({ meta: { problem: 'two-sum', reference: true } });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note })} />
      </RuntimeProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('class secret {}'));
    references.code['two-sum'] = 'updated';
    act(() => clearContentBodyCaches());
    await waitFor(() => expect(view.container.textContent).toContain('class updated {}'));
    expect(view.container.textContent).not.toContain('class secret {}');
  });

  it('waits to load an off-stage reference solution until its card is visible', async () => {
    resetReferenceCodeForTests(runtime);
    references.loads.length = 0;
    const note = makeNote({ meta: { problem: 'two-sum', reference: true } });
    const props = makeProps({ note, onStage: false });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} />
      </RuntimeProvider>,
    );
    expect(view.container.textContent).toContain('Reference solution');
    expect(references.loads).toEqual([]);

    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} onStage />
      </RuntimeProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('secret'));
    expect(references.loads).toEqual(['two-sum']);

    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...props} onStage={false} />
      </RuntimeProvider>,
    );
    expect(view.container.textContent).toContain('secret');
  });

  it('never shows code an older board embedded; an entitled editor strips it from the doc', async () => {
    const note = makeNote({
      id: 'ref-legacy',
      body: 'func leaked() {}',
      meta: { problem: 'two-sum', reference: true },
    });
    itemAccess.current = { state: 'locked', reason: 'plan' };
    const locked = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note })} />
      </RuntimeProvider>,
    );
    expect(locked.container.textContent).not.toContain('leaked');
    expect(CODE_NODE.summary!(note, runtime)).toBe(REFERENCE_SOLUTION_LINE);
    cleanup();

    itemAccess.current = { state: 'open' };
    const board = makeBoard();
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note, board })} />
      </RuntimeProvider>,
    );
    expect(board.updateNote).toHaveBeenCalledWith('ref-legacy', { body: '' });
    await waitFor(() => expect(view.container.textContent).toContain('secret'));
    expect(view.container.textContent).not.toContain('leaked');
    expect(CODE_NODE.summary!(note, runtime)).not.toContain('leaked');
    cleanup();

    // A read-only viewer leaves the doc alone.
    const reader = makeBoard({ canEdit: false });
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note, board: reader })} />
      </RuntimeProvider>,
    );
    expect(reader.updateNote).not.toHaveBeenCalled();
  });

  it('never offers to turn a reference solution this viewer may not read into a text card', async () => {
    await loadNodeKind('code', runtime);
    const note = makeNote({
      id: 'ref-convert',
      body: 'func secret() {}',
      meta: { problem: 'two-sum', reference: true },
    });
    const handlers = { rename: vi.fn(), duplicate: vi.fn() };
    const turnInto = (props: ReturnType<typeof makeProps>) =>
      allNodeActions(props, handlers).filter((item) => item.id.startsWith('turn-into-'));

    // No gate has ruled (or it said no): every "Turn into" stays shut.
    expect(referenceCodeHidden(note, runtime)).toBe(true);
    const hidden = turnInto(makeProps({ note }));
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every((item) => item.disabled)).toBe(true);

    setReferenceAccess('two-sum', true, runtime);
    expect(turnInto(makeProps({ note })).every((item) => !item.disabled)).toBe(true);
    setReferenceAccess('two-sum', null, runtime);
  });

  it('counts mounted copies; cards off screen go by the board probe’s verdict', async () => {
    await loadNodeKind('code', runtime);
    const note = makeNote({ id: 'ref-2', meta: { problem: 'three-sum', reference: true } });
    // No gate has ruled yet: copy and export get the title line, not the code.
    expect(CODE_NODE.summary!(note, runtime)).toBe(REFERENCE_SOLUTION_LINE);
    expect(referenceCodeHidden(note, runtime)).toBe(true);

    // A candidate the host lets see solutions: one of two copies unmounting keeps the other's.
    const guest = makeEnv({ role: () => 'guest' });
    const first = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note, env: guest })} />
      </RuntimeProvider>,
    );
    const second = render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note, env: guest })} />
      </RuntimeProvider>,
    );
    first.unmount();
    expect(referenceCodeHidden(note, runtime)).toBe(false);
    await waitFor(() => expect(CODE_NODE.summary!(note, runtime)).toContain('answer'));
    second.unmount();
    expect(referenceCodeHidden(note, runtime)).toBe(true);

    // A card that is not mounted reads the per-problem verdict the board's probe keeps
    // (IdeaReferenceAccessProbe), not whatever card happened to mount last.
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaCodeCardBody {...makeProps({ note, env: makeEnv({ role: () => 'host' }) })} />
      </RuntimeProvider>,
    );
    cleanup();
    expect(referenceCodeHidden({ ...note, id: 'ref-3' }, runtime)).toBe(true);
    setReferenceAccess('three-sum', true, runtime);
    expect(CODE_NODE.summary!({ ...note, id: 'ref-3' }, runtime)).toContain('answer');
    expect(referenceCodeHidden({ ...note, id: 'ref-3' }, runtime)).toBe(false);
    setReferenceAccess('three-sum', null, runtime);
  });

  describe('IdeaCodeCardBody — execution isolation and cancellation', () => {
    it('routes javascript execution to runJsInWorker when Worker is available', async () => {
      const origWorker = globalThis.Worker;
      (globalThis as any).Worker = class Worker {};
      try {
        const board = makeBoard();
        const env = makeEnv();
        const note = makeNote({ body: 'console.log(42);', language: 'javascript' });
        const props = makeProps({ note, board, env });
        render(
          <RuntimeProvider runtime={runtime}>
            <IdeaCodeCardBody {...props} />
          </RuntimeProvider>,
        );
        await act(async () => {
          action(props, 'run-code').run();
        });
        expect(runJsInWorker).toHaveBeenCalledWith(
          expect.objectContaining({
            code: 'console.log(42);',
            lang: 'javascript',
          }),
        );
      } finally {
        (globalThis as any).Worker = origWorker;
      }
    });

    it('cancels execution when Stop button is clicked', async () => {
      let capturedSignal: AbortSignal | undefined;
      runOnPiston.mockImplementationOnce(
        async ({
          signal,
        }: {
          code: string;
          lang: string;
          stdin?: string;
          signal?: AbortSignal;
        }) => {
          capturedSignal = signal;
          return new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => {
              const err = new Error('Execution aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        },
      );
      const board = makeBoard();
      const env = makeEnv();
      const note = makeNote({ body: 'while True: pass', language: 'python' });
      const props = makeProps({ note, board, env, editing: true });
      render(
        <RuntimeProvider runtime={runtime}>
          <IdeaCodeCardBody {...props} />
        </RuntimeProvider>,
      );
      const runBtn = screen.getByRole('button', { name: 'Run code' });
      fireEvent.click(runBtn);
      expect(capturedSignal).toBeDefined();
      expect(capturedSignal!.aborted).toBe(false);

      // Stop button should now be rendered
      const stopBtn = screen.getByRole('button', { name: 'Cancel execution' });
      expect(stopBtn).toBeTruthy();
      fireEvent.click(stopBtn);
      expect(capturedSignal!.aborted).toBe(true);

      await waitFor(() => {
        expect(board.setNoteMeta).toHaveBeenCalledWith(
          note.id,
          expect.objectContaining({
            lastRun: expect.stringContaining('Execution aborted'),
          }),
          { untracked: true },
        );
      });
    });

    it('aborts controller on unmount without throwing errors', async () => {
      let capturedSignal: AbortSignal | undefined;
      runOnPiston.mockImplementationOnce(
        async ({
          signal,
        }: {
          code: string;
          lang: string;
          stdin?: string;
          signal?: AbortSignal;
        }) => {
          capturedSignal = signal;
          return new Promise(() => {}); // never resolves
        },
      );
      const board = makeBoard();
      const env = makeEnv();
      const note = makeNote({ body: 'long_running()', language: 'python' });
      const props = makeProps({ note, board, env, editing: true });
      const { unmount } = render(
        <RuntimeProvider runtime={runtime}>
          <IdeaCodeCardBody {...props} />
        </RuntimeProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Run code' }));
      expect(capturedSignal).toBeDefined();
      expect(capturedSignal!.aborted).toBe(false);

      unmount();
      expect(capturedSignal!.aborted).toBe(true);
    });
  });
});
