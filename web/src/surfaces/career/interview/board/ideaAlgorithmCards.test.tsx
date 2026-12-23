/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { ComponentType } from 'react';
import { COMPLEXITY_CALC_NODE, crossoverAt, fitAt, parseInputN } from './IdeaComplexityCardBody';
import { DOJO_MINI_NODE } from './IdeaDojoMiniCardBody';
import { DS_VISUALIZER_NODE } from './IdeaDsVisualizerCardBody';
import { PATTERN_ARCHETYPE_NODE, searchPatterns } from './IdeaPatternCardBody';
import { RECURSION_TREE_NODE, buildCallTree } from './IdeaRecursionTreeCardBody';
import { SCENE_LINK_NODE } from './IdeaSceneLinkCardBody';
import { TEST_MATRIX_NODE } from './IdeaTestMatrixCardBody';
import { TRACE_TABLE_NODE } from './IdeaTraceTableCardBody';
import * as Y from 'yjs';
import {
  IDEA_META_VALUE_LIMIT,
  addIdeaNote,
  readIdeaBoard,
  setIdeaNoteMeta,
  type IdeaKind,
  type IdeaNote,
} from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useAppEntity } from './appEntities/appEntityStore';

const { copyTextToClipboard, sceneState, sceneSearch } = vi.hoisted(() => ({
  copyTextToClipboard: vi.fn(async (_text: string) => true),
  sceneState: { current: { status: 'loading' } as unknown },
  sceneSearch: vi.fn(async (_query: string, _limit: number) => [
    { type: 'scene' as const, id: 'coin-change', title: 'Coin Change', detail: 'Scene Book · DP' },
  ]),
}));
vi.mock('../interviewControls', () => ({ copyTextToClipboard }));
vi.mock('./appEntities/sceneAdapter', () => ({
  sceneAdapter: {
    type: 'scene',
    label: 'Scene',
    href: (id: string) => `/learn/scenes#p/${encodeURIComponent(id)}`,
    search: sceneSearch,
  },
}));
vi.mock('./appEntities/appEntityStore', () => ({
  useAppEntity: vi.fn(() => sceneState.current),
  refreshAppEntity: vi.fn(async () => undefined),
}));
vi.mock('./appEntities/appEntityAccess', () => ({
  useAppEntityAccess: () => ({ read: true, reason: null }),
  lockedLine: () => 'Locked',
}));

function makeNote(kind: IdeaKind, meta: IdeaNote['meta'] = {}): IdeaNote {
  return {
    id: 'card-1',
    title: '',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind,
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta,
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
  };
}

function setup(
  Component: ComponentType<IdeaNodeBodyProps>,
  kind: IdeaKind,
  options: {
    meta?: IdeaNote['meta'];
    canEdit?: boolean;
    editing?: boolean;
    far?: boolean;
    onStage?: boolean;
    selected?: boolean;
    /** Render inside the card's <article>, so focus can return to the card. */
    inCard?: boolean;
    env?: Partial<IdeaNodeEnv>;
  } = {},
) {
  const note = makeNote(kind, options.meta);
  const board = {
    canEdit: options.canEdit ?? true,
    notes: [note],
    setNoteMeta: vi.fn(),
    updateNote: vi.fn(),
    checkpoint: vi.fn(),
  } as unknown as IdeaBoardApi;
  const runtime = createTestRuntime();
  const env = {
    runtime,
    board: () => board,
    selfName: () => 'Ada',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    inspect: vi.fn(),
    addLinked: vi.fn(() => 'new-id'),
    addLinkedMany: vi.fn(() => []),
    sendToToolkit: vi.fn(),
    openTool: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
    ...options.env,
  } as IdeaNodeEnv;
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing: vi.fn(),
    selected: options.selected ?? true,
    far: options.far ?? false,
    onStage: options.onStage,
  };
  const view = render(
    <RuntimeProvider runtime={runtime}>
      {options.inCard ? (
        <article data-note-id={note.id} tabIndex={-1}>
          <Component {...props} />
        </article>
      ) : (
        <Component {...props} />
      )}
    </RuntimeProvider>,
  );
  const metaCalls = () => vi.mocked(board.setNoteMeta).mock.calls;
  return { note, board, env, props, view, metaCalls, runtime };
}

const guest = (hideSolutions: boolean): Partial<IdeaNodeEnv> => ({
  role: () => 'guest',
  candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions }),
});

function commitText(label: string | RegExp, value: string) {
  const field = screen.getByLabelText(label) as HTMLInputElement;
  fireEvent.focus(field);
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
}

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  sceneState.current = { status: 'loading' };
});

describe('complexity-calc', () => {
  const Body = COMPLEXITY_CALC_NODE.Body;

  it('edits a solution name and Big-O class as one undo step each', () => {
    const { board, metaCalls } = setup(Body, 'complexity-calc');
    commitText('Solution A name', 'Two loops');
    fireEvent.change(screen.getByLabelText('Solution B time'), { target: { value: 'O(N)' } });
    expect(board.checkpoint).toHaveBeenCalledTimes(2);
    expect(JSON.parse(metaCalls()[0]![1].solA as string)).toMatchObject({ label: 'Two loops' });
    expect(JSON.parse(metaCalls()[1]![1].solB as string)).toMatchObject({ time: 'O(N)' });
  });

  it('prices each class at N and reads N in common notations', () => {
    expect(parseInputN('2*10^5')).toBe(200_000);
    expect(parseInputN('1e5')).toBe(100_000);
    expect(parseInputN('n/a')).toBeNull();
    expect(fitAt('O(N log N)', 1e5)).toBe('good');
    expect(fitAt('O(N²)', 1e5)).toBe('bad');
    expect(fitAt('O(V + E)', 1e5)).toBeNull();
  });

  it('shows read-only viewers text instead of inputs', () => {
    setup(Body, 'complexity-calc', { canEdit: false });
    expect(screen.queryByLabelText('Solution A name')).toBeNull();
    expect(screen.getByText('Brute Force')).toBeTruthy();
  });

  it('exposes names and classes in Settings', () => {
    const { metaCalls } = setup(COMPLEXITY_CALC_NODE.Settings!, 'complexity-calc');
    fireEvent.change(screen.getByLabelText('Solution A space'), { target: { value: 'O(N)' } });
    expect(JSON.parse(metaCalls()[0]![1].solA as string)).toMatchObject({ space: 'O(N)' });
  });

  it('falls back instead of crashing on a bottleneck that is not text', () => {
    const solA = JSON.stringify({
      label: 'Peer write',
      time: 'O(N)',
      space: 'O(1)',
      bottleneck: { boom: 1 },
    });
    setup(Body, 'complexity-calc', { canEdit: false, meta: { solA } });
    expect(screen.getByText('Brute Force')).toBeTruthy();
    expect(screen.queryByText('Peer write')).toBeNull();
  });

  it('finds where two solutions cross over inside the card’s N', () => {
    expect(crossoverAt('O(2ᴺ)', 'O(N³)', 1e5)).toEqual({ n: 10, cheaper: 'solB' });
    expect(crossoverAt('O(√N)', 'O(log N)', 100)).toEqual({ n: 16, cheaper: 'solB' });
    expect(crossoverAt('O(N!)', 'O(2ᴺ)', 50)).toEqual({ n: 4, cheaper: 'solB' });
    // Never the slower one, past the card's N, or a class it cannot price.
    expect(crossoverAt('O(N log N)', 'O(N²)', 1e5)).toBeNull();
    expect(crossoverAt('O(2ᴺ)', 'O(N³)', 8)).toBeNull();
    expect(crossoverAt('O(V + E)', 'O(N)', 1e5)).toBeNull();
    expect(crossoverAt('O(N)', 'O(N)', 1e5)).toBeNull();
  });

  it('shows the crossover beside the comparison', () => {
    const solution = (label: string, time: string) =>
      JSON.stringify({ label, time, space: 'O(N)', bottleneck: '' });
    const view = setup(Body, 'complexity-calc', {
      meta: { solA: solution('Subsets', 'O(2ᴺ)'), solB: solution('Cubic', 'O(N³)'), inputN: '20' },
    });
    expect(screen.getByRole('note').textContent).toBe(
      'Crossover at N = 10: Cubic is cheaper from there on.',
    );
    view.view.unmount();
    setup(Body, 'complexity-calc');
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('trace-table', () => {
  const Body = TRACE_TABLE_NODE.Body;

  it('steps without an undo entry', () => {
    const { board, metaCalls } = setup(Body, 'trace-table');
    fireEvent.click(screen.getByLabelText('Go to step 3'));
    expect(board.checkpoint).not.toHaveBeenCalled();
    expect(metaCalls()[0]).toEqual(['card-1', { activeStep: 2 }, { untracked: true }]);
  });

  it('edits a step in its own key and deletes rows while editing', () => {
    const { metaCalls } = setup(Body, 'trace-table', { editing: true });
    commitText('Step 1 variables', 'i=9');
    // One step's edit leaves the list alone: edits to different steps merge.
    const edit = metaCalls()[0]![1];
    const key = Object.keys(edit).find((name) => name.startsWith('row-'))!;
    expect(edit.traceRows).toBeUndefined();
    expect(JSON.parse(edit[key] as string).vars).toBe('i=9');
    expect(edit.tracePreset).toBe('custom');
    fireEvent.click(screen.getByLabelText('Delete step 2'));
    const left = JSON.parse(metaCalls()[1]![1].traceRows as string);
    expect(left).toHaveLength(4);
    expect(metaCalls()[1]![1].tracePreset).toBe('custom');
  });

  it('reads a step’s own edit over the list, and clears it when the step goes', () => {
    const rows = JSON.stringify([
      { id: 'a', line: 1, vars: 'i=0', condition: '', result: '' },
      { id: 'b', line: 2, vars: 'i=1', condition: '', result: '' },
    ]);
    const edit = JSON.stringify({ line: 2, vars: 'i=1, j=5', condition: 'j>i', result: '' });
    const { metaCalls } = setup(Body, 'trace-table', {
      editing: true,
      meta: { traceRows: rows, 'row-b': edit },
    });
    expect((screen.getByLabelText('Step 2 variables') as HTMLInputElement).value).toBe('i=1, j=5');
    fireEvent.click(screen.getByLabelText('Delete step 2'));
    expect(metaCalls()[0]![1]).toMatchObject({ 'row-b': null });
    expect(JSON.parse(metaCalls()[0]![1].traceRows as string)).toHaveLength(1);
  });

  it('gives an old id-less step its id through the list before using its own key', () => {
    const rows = JSON.stringify([{ line: 1, vars: 'x', condition: '', result: '' }]);
    const { metaCalls } = setup(Body, 'trace-table', { editing: true, meta: { traceRows: rows } });
    commitText('Step 1 variables', 'y');
    const written = JSON.parse(metaCalls()[0]![1].traceRows as string);
    expect(written[0]).toMatchObject({ id: 'r0', vars: 'y' });
    expect(written[0].stored).toBeUndefined();
  });

  it('adds an empty row and opens it for editing', () => {
    const { props, metaCalls } = setup(Body, 'trace-table');
    fireEvent.click(screen.getByRole('button', { name: /Add step/ }));
    const rows = JSON.parse(metaCalls()[0]![1].traceRows as string);
    expect(rows).toHaveLength(6);
    expect(rows[5]).toMatchObject({ vars: '', condition: '', result: '' });
    expect(props.setEditing).toHaveBeenCalledWith(true);
  });

  it('offers editing and adding a step in the card menus', () => {
    const { props, metaCalls } = setup(Body, 'trace-table');
    const actions = TRACE_TABLE_NODE.actions!(props);
    expect(actions.map((action) => action.id)).toEqual(['edit-steps', 'add-step', 'copy-markdown']);
    actions[1]!.run();
    expect(JSON.parse(metaCalls()[0]![1].traceRows as string)).toHaveLength(6);
    expect(props.setEditing).toHaveBeenCalledWith(true);
  });

  it('copies the trace as a Markdown table', async () => {
    const traceRows = JSON.stringify([
      { id: 'a', line: 3, vars: 'a|b', condition: 'x\ny', result: 'done' },
      { id: 'b', line: 4, vars: '', condition: '', result: '' },
    ]);
    const { props, env } = setup(Body, 'trace-table', { meta: { traceRows } });
    await act(async () =>
      TRACE_TABLE_NODE.actions!(props)
        .find((action) => action.id === 'copy-markdown')!
        .run(),
    );
    expect(copyTextToClipboard).toHaveBeenCalledWith(
      [
        '| # | Line | Variables | Condition | Action |',
        '| --- | --- | --- | --- | --- |',
        '| 1 | L3 | a\\|b | x y | done |',
        '| 2 | L4 |  |  |  |',
      ].join('\n'),
    );
    expect(env.notify).toHaveBeenCalledWith('Trace copied as a Markdown table');
  });

  it('reads peer-written rows with unique ids, so a delete removes one row', () => {
    const traceRows = JSON.stringify([
      { id: 'a', vars: 'x' },
      { id: 'a', vars: 'y' },
      { vars: 'z' },
      { id: 'r2', vars: 'w' },
    ]);
    const { metaCalls } = setup(Body, 'trace-table', { editing: true, meta: { traceRows } });
    fireEvent.click(screen.getByLabelText('Delete step 2'));
    const left = JSON.parse(metaCalls()[0]![1].traceRows as string) as {
      id: string;
      vars: string;
    }[];
    expect(left.map((item) => item.vars)).toEqual(['x', 'z', 'w']);
    expect(new Set(left.map((item) => item.id)).size).toBe(3);
  });

  it('reads only its own presets from a peer-written key', () => {
    setup(TRACE_TABLE_NODE.Settings!, 'trace-table', { meta: { tracePreset: 'constructor' } });
    expect((screen.getByLabelText('Trace preset') as HTMLSelectElement).value).toBe('custom');
  });
});

describe('ds-visualizer', () => {
  const Body = DS_VISUALIZER_NODE.Body;

  it('edits the two-pointer array and target', () => {
    const { metaCalls } = setup(Body, 'ds-visualizer', { meta: { dsMode: 'two-pointers' } });
    commitText('Array values', '1, 2, 3, 9');
    expect(metaCalls()[0]![1]).toEqual({ twoPointerArray: '[1,2,3,9]' });
    commitText('Target sum', '12');
    expect(metaCalls().some(([, patch]) => patch.targetSum === 12)).toBe(true);
  });

  it('moves pointers as untracked room state', () => {
    const { board, metaCalls } = setup(Body, 'ds-visualizer', { meta: { dsMode: 'two-pointers' } });
    fireEvent.click(screen.getByRole('button', { name: 'L++' }));
    expect(board.checkpoint).not.toHaveBeenCalled();
    expect(metaCalls()[0]).toEqual(['card-1', { leftPtr: 1 }, { untracked: true }]);
  });

  it('renames graph nodes and toggles edges through matrix buttons', () => {
    const { metaCalls } = setup(Body, 'ds-visualizer', { meta: { dsMode: 'graph' } });
    commitText('Node labels', 'S, T, U');
    expect(metaCalls()[0]![1].graphLabels).toBe('S,T,U');
    // Edges into the dropped nodes D and E go with them.
    expect(JSON.parse(metaCalls()[0]![1].graphEdges as string)).toEqual([
      [0, 1],
      [0, 2],
    ]);
    fireEvent.click(screen.getByLabelText('Edge A–E'));
    expect(JSON.parse(metaCalls()[1]![1].graphEdges as string)).toContainEqual([0, 4]);
  });

  it('offers the tree buttons in the card menus', () => {
    const { props, metaCalls } = setup(Body, 'ds-visualizer', { meta: { activeBstVal: '10' } });
    const actions = DS_VISUALIZER_NODE.actions!(props);
    expect(actions.map((action) => action.id)).toEqual([
      'insert-value',
      'remove-value',
      'reset-tree',
    ]);
    actions[1]!.run();
    expect(JSON.parse(metaCalls()[0]![1].bstValues as string)).not.toContain(10);
    expect(metaCalls()[1]).toEqual(['card-1', { activeBstVal: '' }, { untracked: true }]);
  });

  it('disables edits for read-only viewers', () => {
    setup(Body, 'ds-visualizer', { canEdit: false, meta: { dsMode: 'graph' } });
    expect((screen.getByLabelText('Edge A–B') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText('Node labels')).toBeNull();
  });

  it('drops fractional, out-of-range, looped and repeated edges a peer wrote', () => {
    const graphEdges = JSON.stringify([
      [0, 1],
      [1, 0],
      [0.5, 1],
      [0, 1],
      [2, 9],
      [3, 3],
      [1, 2],
    ]);
    const meta = { dsMode: 'graph', graphEdges };
    expect(DS_VISUALIZER_NODE.summary!(makeNote('ds-visualizer', meta))).toBe(
      'Graph A, B, C, D, E: A-B, B-C',
    );
    const { metaCalls } = setup(Body, 'ds-visualizer', { meta });
    expect(screen.getByText('A–B, B–C')).toBeTruthy();
    // One click removes the edge, however many times a peer wrote it.
    fireEvent.click(screen.getByLabelText('Edge A–B'));
    expect(JSON.parse(metaCalls()[0]![1].graphEdges as string)).toEqual([[1, 2]]);
  });
});

describe('recursion-tree', () => {
  it('solves coin change with the fewest coins', () => {
    expect(buildCallTree('coin', 5, true).root.val).toBe(1);
    expect(buildCallTree('coin', 6, true).root.val).toBe(2);
    expect(buildCallTree('coin', 4, false).root.val).toBe(2);
    const pure = buildCallTree('coin', 5, false);
    const memo = buildCallTree('coin', 5, true);
    expect(pure.calls).toBe(21);
    expect(memo.calls).toBeLessThan(pure.calls);
    expect(memo.pruned).toBeGreaterThan(0);
  });

  it('offers coin change and keeps the inspected frame local', () => {
    const { metaCalls } = setup(RECURSION_TREE_NODE.Body, 'recursion-tree', {
      meta: { recProblem: 'coin', depthN: 3 },
    });
    expect(screen.getByRole('option', { name: /Coin Change/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^coins\(3\) returns 2$/ }));
    expect(screen.getByRole('status').textContent).toContain('returns 2');
    expect(metaCalls()).toHaveLength(0);
  });
});

describe('pattern-archetype', () => {
  const Body = PATTERN_ARCHETYPE_NODE.Body;

  it('keeps the current pattern selectable while a search hides it', () => {
    setup(Body, 'pattern-archetype', { meta: { patternId: 'union-find' } });
    fireEvent.change(screen.getByLabelText('Search patterns'), { target: { value: 'window' } });
    const select = screen.getByLabelText('Pattern') as HTMLSelectElement;
    expect(select.value).toBe('union-find');
    expect(searchPatterns('window').map((item) => item.id)).toEqual(['sliding-window']);
  });

  it('inserts the template as a linked code card', () => {
    const { env } = setup(Body, 'pattern-archetype');
    fireEvent.click(screen.getByRole('button', { name: /Insert as code card/ }));
    expect(env.addLinked).toHaveBeenCalledWith(
      'card-1',
      expect.objectContaining({ kind: 'code', language: 'typescript', body: expect.any(String) }),
      { label: 'template' },
    );
  });

  it('hides the template when the host hides solutions', () => {
    const { props } = setup(Body, 'pattern-archetype', { env: guest(true) });
    expect(screen.queryByText('Template')).toBeNull();
    expect(screen.queryByRole('button', { name: /Insert as code card/ })).toBeNull();
    expect(PATTERN_ARCHETYPE_NODE.actions!(props)).toEqual([]);
  });
});

describe('test-matrix', () => {
  const Body = TEST_MATRIX_NODE.Body;
  const cases = JSON.stringify([
    { id: 'a', category: 'array', input: '[]', expected: '0', reason: 'Empty', checked: false },
    { id: 'b', category: 'array', input: '[1]', expected: '1', reason: 'One', checked: true },
  ]);

  it('offers its body buttons in the card menus, the new-case form included', () => {
    const { props } = setup(Body, 'test-matrix', { meta: { testCases: cases } });
    const actions = TEST_MATRIX_NODE.actions!(props);
    expect(actions.map((action) => action.id)).toEqual(['edit-cases', 'add-case', 'copy-suite']);
    act(() => actions[1]!.run());
    expect(screen.getByRole('form', { name: 'New test case' })).toBeTruthy();
    actions[0]!.run();
    expect(props.setEditing).toHaveBeenCalledWith(true);
  });

  it('saves a case field on Escape and leaves edit mode', () => {
    const { props, metaCalls } = setup(Body, 'test-matrix', {
      meta: { testCases: cases },
      editing: true,
    });
    const field = screen.getByLabelText('Case 1 reason');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'Nothing in it' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(JSON.parse(metaCalls()[0]![1].testCases as string)[0].reason).toBe('Nothing in it');
    expect(props.setEditing).toHaveBeenCalledWith(false);
  });

  it('offers to add the first case when the matrix is empty', () => {
    setup(Body, 'test-matrix', { meta: { testCases: '[]' } });
    fireEvent.click(screen.getByRole('button', { name: /Add edge case/ }));
    expect(screen.getByRole('form', { name: 'New test case' })).toBeTruthy();
  });

  it('ticks a case through a checkbox button, in the row’s own key', () => {
    const { metaCalls } = setup(Body, 'test-matrix', { meta: { testCases: cases } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Empty' }));
    // The list is left alone: ticks on different rows merge.
    expect(metaCalls()[0]![1]).toEqual({ 'row-a': true });
  });

  it('ticks an old id-less case through the list, giving it its id', () => {
    const legacy = JSON.stringify([{ category: 'array', input: '[]', reason: 'Empty' }]);
    const { metaCalls } = setup(Body, 'test-matrix', { meta: { testCases: legacy } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Empty' }));
    const written = JSON.parse(metaCalls()[0]![1].testCases as string);
    expect(written[0]).toMatchObject({ id: 'tc-0', checked: true });
    expect(written[0].stored).toBeUndefined();
  });

  it('a fresh pass clears every tick key, leftovers included', () => {
    const { props, metaCalls } = setup(Body, 'test-matrix', {
      meta: { testCases: cases, 'row-a': true, 'row-gone': true },
    });
    const Settings = TEST_MATRIX_NODE.Settings!;
    render(<Settings {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Untick' }));
    expect(metaCalls().at(-1)![1]).toMatchObject({ 'row-a': null, 'row-gone': null });
  });

  it('reads a row’s own tick over the list’s', () => {
    setup(Body, 'test-matrix', { meta: { testCases: cases, 'row-a': true, 'row-b': false } });
    expect(screen.getByRole('checkbox', { name: 'Empty' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('checkbox', { name: 'One' }).getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  it('edits and deletes cases while editing', () => {
    const { metaCalls } = setup(Body, 'test-matrix', { meta: { testCases: cases }, editing: true });
    commitText('Case 2 expected', '42');
    expect(JSON.parse(metaCalls()[0]![1].testCases as string)[1].expected).toBe('42');
    fireEvent.click(screen.getByLabelText('Delete case 1'));
    expect(
      JSON.parse(metaCalls()[1]![1].testCases as string).map((item: { id: string }) => item.id),
    ).toEqual(['b']);
  });

  it('adds a case from the form', () => {
    const { metaCalls } = setup(Body, 'test-matrix', { meta: { testCases: cases } });
    fireEvent.click(screen.getByRole('button', { name: /Add edge case/ }));
    fireEvent.change(screen.getByLabelText('Input'), { target: { value: '[-1, -1]' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add case' }));
    const next = JSON.parse(metaCalls()[0]![1].testCases as string);
    expect(next).toHaveLength(3);
    expect(next[2]).toMatchObject({ input: '[-1, -1]', category: 'custom' });
  });

  it('keeps both of two cases added at once on different screens', () => {
    const a = new Y.Doc();
    const id = addIdeaNote(a, { x: 0, y: 0 }, 'Ann', null, {
      kind: 'test-matrix',
      meta: { testCases: cases },
    })!;
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    const view = (doc: Y.Doc) => {
      const note = readIdeaBoard(doc).notes[0]!;
      const board = {
        canEdit: true,
        notes: [note],
        checkpoint: vi.fn(),
        setNoteMeta: (noteId: string, patch: Parameters<typeof setIdeaNoteMeta>[2]) =>
          setIdeaNoteMeta(doc, noteId, patch),
      } as unknown as IdeaBoardApi;
      const env = { notify: vi.fn() } as unknown as IdeaNodeEnv;
      render(
        <Body
          note={note}
          board={board}
          env={env}
          editing={false}
          setEditing={vi.fn()}
          selected
          far={false}
        />,
      );
    };
    const add = (doc: Y.Doc, input: string) => {
      view(doc);
      fireEvent.click(screen.getByRole('button', { name: /Add edge case/ }));
      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: input } });
      fireEvent.change(screen.getByLabelText('Input'), { target: { value: input } });
      fireEvent.click(screen.getByRole('button', { name: 'Add case' }));
      cleanup();
    };
    add(a, 'from Ann');
    add(b, 'from Bob');
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    expect(readIdeaBoard(a).notes[0]!.id).toBe(id);
    view(a);
    const names = screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'));
    expect(names).toEqual(expect.arrayContaining(['Empty', 'One', 'from Ann', 'from Bob']));
    expect(names).toHaveLength(4);
  });

  it('refuses a case edit too long for its row key instead of letting the stale copy win', () => {
    const row = JSON.stringify({ checked: false, input: '[]', expected: '0', reason: 'Empty' });
    const { env, metaCalls } = setup(Body, 'test-matrix', {
      meta: { testCases: cases, 'row-a': row },
      editing: true,
    });
    commitText('Case 1 input', '"'.repeat(1200));
    expect(metaCalls()).toHaveLength(0);
    expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('too long'));
  });

  it('refuses a write past the meta value limit and says so', () => {
    const huge = 'x'.repeat(IDEA_META_VALUE_LIMIT - 200);
    const full = JSON.stringify([
      { id: 'a', category: 'custom', input: huge, expected: '', reason: 'Big', checked: false },
    ]);
    const { env, metaCalls } = setup(Body, 'test-matrix', { meta: { testCases: full } });
    fireEvent.click(screen.getByRole('button', { name: /Add edge case/ }));
    fireEvent.change(screen.getByLabelText('Input'), { target: { value: 'y'.repeat(230) } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'z'.repeat(150) } });
    fireEvent.click(screen.getByRole('button', { name: 'Add case' }));
    expect(metaCalls()).toHaveLength(0);
    expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('full'));
  });
});

describe('scene-link', () => {
  const Body = SCENE_LINK_NODE.Body;
  const ready = {
    status: 'ready',
    entity: {
      view: {
        title: '0/1 Knapsack',
        subtitle: 'Scene Book · Dynamic programming',
        facts: ['Medium'],
      },
      gate: { type: 'open' },
    },
  };

  it('opens a scene by id without a Scene Book link', () => {
    sceneState.current = ready;
    setup(Body, 'scene-link', { meta: { sceneId: 'zero-one-knapsack' } });
    expect(screen.getByText('0/1 Knapsack')).toBeTruthy();
    expect(useAppEntity).toHaveBeenCalledWith('scene', 'zero-one-knapsack');
    expect(screen.queryByRole('link', { name: /Open in Scene Book/ })).toBeNull();
    expect(SCENE_LINK_NODE.href).toBeUndefined();
    expect(SCENE_LINK_NODE.actions).toBeUndefined();
  });

  it('leaves the link out when the host hides solutions', () => {
    sceneState.current = ready;
    setup(Body, 'scene-link', {
      meta: { sceneId: 'coin-change' },
      env: guest(true),
    });
    expect(screen.queryByRole('link')).toBeNull();
    expect(SCENE_LINK_NODE.actions).toBeUndefined();
  });

  it('shows loading, missing and error states', () => {
    setup(Body, 'scene-link', { meta: { sceneId: 'coin-change' } });
    expect(screen.getByText('Loading the scene…')).toBeTruthy();
    sceneState.current = { status: 'missing' };
    setup(Body, 'scene-link', { meta: { sceneId: 'gone' } });
    expect(screen.getByText(/no longer in the Scene Book/)).toBeTruthy();
    sceneState.current = { status: 'error' };
    setup(Body, 'scene-link', { meta: { sceneId: 'coin-change' } });
    expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
  });

  it('picks a scene from the Scene Book search', async () => {
    const { board, metaCalls } = setup(Body, 'scene-link');
    const hit = await screen.findByRole('button', { name: /Coin Change/ });
    fireEvent.click(hit);
    expect(metaCalls()[0]![1]).toEqual({ sceneId: 'coin-change' });
    expect(board.updateNote).toHaveBeenCalledWith('card-1', { title: 'Coin Change' });
  });
});

describe('dojo-mini', () => {
  const Body = DOJO_MINI_NODE.Body;

  it('stops at zero and shows this viewer the answer without revealing it for the room', () => {
    vi.useFakeTimers();
    const { metaCalls } = setup(Body, 'dojo-mini', { meta: { drillSeconds: 3, drillStreak: 2 } });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('timer').textContent).toContain('0s');
    expect(screen.getByText(/Time's up/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /right-- because/ })).toHaveProperty(
      'disabled',
      true,
    );
    // A peer who picked the card later still has time on their own clock.
    expect(metaCalls()).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('timer').textContent).toContain('0s');
  });

  it('ends the streak when this viewer moves on from a drill that ran out', () => {
    vi.useFakeTimers();
    const { metaCalls } = setup(Body, 'dojo-mini', { meta: { drillSeconds: 2, drillStreak: 2 } });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    fireEvent.click(screen.getByRole('button', { name: /Next drill/ }));
    expect(metaCalls()[0]![1]).toMatchObject({ drillIdx: 1, drillRevealed: false, drillStreak: 0 });
  });

  it('does not tick off stage or zoomed out', () => {
    vi.useFakeTimers();
    const off = setup(Body, 'dojo-mini', { meta: { drillSeconds: 2 }, onStage: false });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(off.metaCalls()).toHaveLength(0);
    expect(screen.getByRole('timer').textContent).toContain('2s');
    off.view.unmount();
    const far = setup(Body, 'dojo-mini', { meta: { drillSeconds: 2 }, far: true });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(far.metaCalls()).toHaveLength(0);
  });

  it('says no answer was picked after a bare reveal', () => {
    setup(Body, 'dojo-mini', { meta: { drillRevealed: true } });
    expect(screen.queryByText(/Incorrect/)).toBeNull();
    expect(screen.getByText(/no answer picked/)).toBeTruthy();
  });

  it('scores an answer as untracked room state', () => {
    const { board, metaCalls } = setup(Body, 'dojo-mini', { meta: { drillSeconds: 0 } });
    fireEvent.click(screen.getByRole('button', { name: /right-- because/ }));
    expect(board.checkpoint).not.toHaveBeenCalled();
    expect(metaCalls()[0]).toEqual([
      'card-1',
      { drillSelectedOpt: 1, drillRevealed: true, drillScore: 100, drillStreak: 1 },
      { untracked: true },
    ]);
  });

  it('reads a fractional or endless drill index as a whole drill', () => {
    const summary = (drillIdx: number) =>
      DOJO_MINI_NODE.summary!(makeNote('dojo-mini', { drillIdx }));
    expect(summary(2.5)).toBe('Dojo drill 3/4 (Binary Search Midpoint Overflow), 0 pts');
    expect(summary(Infinity)).toBe('Dojo drill 1/4 (Two Pointers & Invariants), 0 pts');
    setup(Body, 'dojo-mini', { far: true, meta: { drillIdx: 6.9 } });
    expect(screen.getByText('Drill 3/4')).toBeTruthy();
  });

  it('sets the timer length in Settings', () => {
    const { board, metaCalls } = setup(DOJO_MINI_NODE.Settings!, 'dojo-mini');
    const field = screen.getByLabelText('Seconds per drill');
    fireEvent.change(field, { target: { value: '90' } });
    fireEvent.blur(field);
    expect(board.checkpoint).toHaveBeenCalled();
    expect(metaCalls()[0]![1]).toEqual({ drillSeconds: 90 });
  });
});

describe('algorithm cards — fields, keys and clocks', () => {
  it('warns once for a refused draft and shows the saved value again on blur', () => {
    const { env, metaCalls } = setup(DS_VISUALIZER_NODE.Body, 'ds-visualizer', {
      meta: { dsMode: 'two-pointers' },
    });
    const field = screen.getByLabelText('Array values') as HTMLInputElement;
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'one, two' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    // Enter keeps the refused text so it can be fixed…
    expect(field.value).toBe('one, two');
    fireEvent.blur(field);
    // …blur gives it up without a second warning or write.
    expect(env.notify).toHaveBeenCalledTimes(1);
    expect(metaCalls()).toHaveLength(0);
    expect(field.value).toBe('-4, -1, -1, 0, 1, 2');
  });

  it('lets an untouched focused field follow a peer and never writes it back', () => {
    const { props, view, metaCalls, runtime } = setup(COMPLEXITY_CALC_NODE.Body, 'complexity-calc');
    const field = screen.getByLabelText('Input size N') as HTMLInputElement;
    fireEvent.focus(field);
    const note = { ...props.note, meta: { inputN: '500' } };
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <COMPLEXITY_CALC_NODE.Body {...props} note={note} />
      </RuntimeProvider>,
    );
    expect(field.value).toBe('500');
    fireEvent.blur(field);
    expect(metaCalls()).toHaveLength(0);
  });

  it('explains a refused target or line number', () => {
    const ds = setup(DS_VISUALIZER_NODE.Body, 'ds-visualizer', {
      meta: { dsMode: 'two-pointers' },
    });
    commitText('Target sum', 'ten');
    expect(ds.env.notify).toHaveBeenCalledWith('Enter the target as a whole number');
    ds.view.unmount();
    const trace = setup(TRACE_TABLE_NODE.Body, 'trace-table', { editing: true });
    commitText('Step 1 line', '0');
    expect(trace.env.notify).toHaveBeenCalledWith('A line number is a whole number from 1');
    expect(trace.metaCalls()).toHaveLength(0);
  });

  it('does not offer to remove a value that is no longer in the tree', () => {
    setup(DS_VISUALIZER_NODE.Body, 'ds-visualizer', { meta: { activeBstVal: '99' } });
    expect(
      (screen.getByRole('button', { name: 'Remove highlighted value' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('hands the keyboard back to the card from the insert field', () => {
    setup(DS_VISUALIZER_NODE.Body, 'ds-visualizer', { inCard: true });
    const field = screen.getByLabelText('Value to insert');
    field.focus();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(document.activeElement?.getAttribute('data-note-id')).toBe('card-1');
  });

  it('focuses the first field of a step added from the card', () => {
    const { props, view, runtime } = setup(TRACE_TABLE_NODE.Body, 'trace-table');
    fireEvent.click(screen.getByRole('button', { name: /Add step/ }));
    const rows = vi.mocked(props.board.setNoteMeta).mock.calls[0]![1].traceRows as string;
    const note = { ...props.note, meta: { traceRows: rows, tracePreset: 'custom' } };
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <TRACE_TABLE_NODE.Body {...props} note={note} editing />
      </RuntimeProvider>,
    );
    expect(document.activeElement).toBe(screen.getByLabelText('Step 6 variables'));
  });

  it('labels a memoized tree with no repeats as neither exponential nor pruned', () => {
    setup(RECURSION_TREE_NODE.Body, 'recursion-tree', { meta: { depthN: 2, memoMode: true } });
    expect(screen.queryByText('Exponential')).toBeNull();
    expect(screen.queryByText(/pruned/)).toBeNull();
  });

  it('clears the pattern search on Escape, then returns to the card', () => {
    setup(PATTERN_ARCHETYPE_NODE.Body, 'pattern-archetype', { inCard: true });
    const field = screen.getByLabelText('Search patterns') as HTMLInputElement;
    field.focus();
    fireEvent.change(field, { target: { value: 'stack' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(field.value).toBe('');
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(document.activeElement?.getAttribute('data-note-id')).toBe('card-1');
  });

  it('saves a new test case on Escape, or closes an empty form', () => {
    const { metaCalls } = setup(TEST_MATRIX_NODE.Body, 'test-matrix', { inCard: true });
    fireEvent.click(screen.getByRole('button', { name: /Add edge case/ }));
    fireEvent.change(screen.getByLabelText('Input'), { target: { value: '[0]' } });
    fireEvent.keyDown(screen.getByLabelText('Input'), { key: 'Escape' });
    expect(JSON.parse(metaCalls()[0]![1].testCases as string).at(-1)).toMatchObject({
      input: '[0]',
    });
    expect(document.activeElement?.getAttribute('data-note-id')).toBe('card-1');
    fireEvent.click(screen.getByRole('button', { name: /Add edge case/ }));
    fireEvent.keyDown(screen.getByLabelText('Input'), { key: 'Escape' });
    expect(screen.queryByRole('form', { name: 'New test case' })).toBeNull();
    expect(metaCalls()).toHaveLength(1);
  });

  it('does not load the scene until the card is seen up close', () => {
    sceneState.current = { status: 'ready', entity: { view: { title: 'Coin' }, gate: null } };
    const { props, view } = setup(SCENE_LINK_NODE.Body, 'scene-link', {
      meta: { sceneId: 'coin-change' },
      onStage: false,
    });
    expect(useAppEntity).toHaveBeenLastCalledWith('', '');
    view.rerender(<SCENE_LINK_NODE.Body {...props} onStage />);
    expect(useAppEntity).toHaveBeenLastCalledWith('scene', 'coin-change');
    // Panning away again keeps what was loaded.
    view.rerender(<SCENE_LINK_NODE.Body {...props} onStage={false} />);
    expect(useAppEntity).toHaveBeenLastCalledWith('scene', 'coin-change');
  });

  it('runs the drill clock only while the card is picked', () => {
    vi.useFakeTimers();
    const { props, view, metaCalls } = setup(DOJO_MINI_NODE.Body, 'dojo-mini', {
      meta: { drillSeconds: 2 },
      selected: false,
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(metaCalls()).toHaveLength(0);
    expect(screen.getByRole('timer').getAttribute('aria-label')).toContain('paused');
    view.rerender(<DOJO_MINI_NODE.Body {...props} selected />);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(/Time's up/)).toBeTruthy();
    expect(metaCalls()).toHaveLength(0);
  });

  it('starts the next drill on a full clock after one timed out', () => {
    vi.useFakeTimers();
    const { props, view, metaCalls } = setup(DOJO_MINI_NODE.Body, 'dojo-mini', {
      meta: { drillSeconds: 2 },
    });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(/Time's up/)).toBeTruthy();
    const next = { ...props.note, meta: { drillSeconds: 2, drillIdx: 1, drillRevealed: false } };
    view.rerender(<DOJO_MINI_NODE.Body {...props} note={next} />);
    // The zero the last drill left behind must not reveal this one.
    expect(screen.queryByText(/Time's up/)).toBeNull();
    expect(metaCalls()).toHaveLength(0);
    expect(screen.getByRole('timer').textContent).toContain('2s');
  });
});
