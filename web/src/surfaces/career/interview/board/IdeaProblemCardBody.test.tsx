/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { fireEvent, render, screen } from '@testing-library/react';
import { PROBLEM_NODE } from './IdeaProblemCardBody';
import { STUDIO_ACTION_IDS } from './ideaBoardViewer';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { ITEMS, similar } = vi.hoisted(() => {
  const base = { status: 'todo', prereqs: [], learningObjectives: [], courseId: 'arrays' };
  return {
    ITEMS: {
      'two-sum': {
        ...base,
        id: 'two-sum',
        kind: 'problem',
        title: 'Two Sum',
        difficulty: 'Easy',
        tags: ['array', 'hash-table'],
        summary: 'Find indices of two numbers adding up to target.',
        estimatedMinutes: 15,
        topicId: 'searching',
      },
      'three-sum': {
        ...base,
        id: 'three-sum',
        kind: 'problem',
        title: '3Sum',
        difficulty: 'Medium',
        tags: ['array', 'two-pointers'],
        topicId: 'other',
      },
      'two-sum-sorted': {
        ...base,
        id: 'two-sum-sorted',
        kind: 'problem',
        title: 'Two Sum II',
        difficulty: 'Hard',
        tags: ['two-pointers'],
        topicId: 'searching',
      },
      'lru-cache-core': {
        ...base,
        id: 'lru-cache-core',
        kind: 'problem',
        title: 'LRU Cache',
        difficulty: 'Medium',
        tags: ['design'],
        topicId: 'design',
        courseId: 'design',
      },
    } as Record<string, Record<string, unknown>>,
    similar: {
      ensure: vi.fn(async () => undefined),
      list: vi.fn((): { itemId: string; title: string; relationLabel: string }[] => []),
    },
  };
});

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = {
    items: Object.values(ITEMS),
    getItem: (id: string) => ITEMS[id],
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return {
    ...actual,
    useCatalogItem: (id: string) => ITEMS[id],
    getLiveCatalog: () => catalog,
  };
});

vi.mock('@/content/similarProblems', () => ({
  ensureSimilarProblemsIndex: similar.ensure,
  similarProblemsFor: similar.list,
}));

const { BRIEF, access, plugin } = vi.hoisted(() => ({
  BRIEF: {
    statements: ['Find indices of two numbers adding up to target.'],
    points: [
      {
        kind: 'description',
        label: 'Recognize it',
        text: 'Find indices of two numbers adding up to target.',
      },
      {
        kind: 'constraints',
        label: 'Bounds',
        text: '2 ≤ n ≤ 10^4 · one valid answer',
        items: ['2 ≤ n ≤ 10^4', 'one valid answer'],
      },
      { kind: 'recipe', label: 'Remember', text: 'Keep a map of what you have seen.' },
      { kind: 'pitfall', label: 'Watch out', text: 'Do not pair an element with itself.' },
    ],
    cases: [
      {
        label: 'Example 1',
        input: 'nums=[2,7,11,15], target=9',
        output: '[0,1]',
        note: '2 + 7 = 9',
      },
      { label: 'Example 2', input: { nums: [3, 3], target: 6 }, output: [0, 1] },
    ],
    runnerCases: [],
  },
  access: { current: { read: true, reason: null as string | null }, practice: 'open' },
  plugin: {
    code: { lang: 'go', text: 'func twoSum(nums []int, target int) []int { return nil }' },
  },
}));

const briefEnabled = vi.hoisted(() => ({ calls: [] as boolean[] }));
vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: (_item: unknown, _inputs: unknown, enabled = true) => {
    briefEnabled.calls.push(enabled);
    return { brief: enabled ? BRIEF : undefined, retry: vi.fn() };
  },
}));
vi.mock('./appEntities/appEntityAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./appEntities/appEntityAccess')>();
  return { ...actual, useAppEntityAccess: () => access.current };
});
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => ({ state: access.practice }),
}));
vi.mock('@/surfaces/learning/learn/premium/practiceAccess', () => ({
  usePracticeAccess: () => ({ state: 'open' }),
  mergeCatalogItemAccess: (_inherited: unknown, keyed: unknown) => keyed,
}));
vi.mock('@/surfaces/learning/panels/problem/problemStudioMemory', () => ({
  useProblemStudioMemory: () => ({ memory: undefined, isCovered: false, isLoading: false }),
  enrichProblemBriefWithMemory: (brief: unknown) => brief,
}));
vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: (item: { id: string }) =>
    item.id === 'two-sum' ? [{ id: 'two-sum', title: 'Two Sum' }] : [],
}));
vi.mock('./appEntities/dojoAdapter', () => ({
  dojoGameIdForProblem: (id: string) => (id === 'two-sum' ? 'problem-arcade:two-sum' : null),
}));
vi.mock('@/core/prefetchPlugin', () => ({
  loadPluginRegistry: async () => ({
    getLoadedPlugin: () => undefined,
    loadPlugin: async () => plugin,
  }),
}));
vi.mock('@/content/companyInterviews', () => ({
  getProblemCompanyEvidence: (problem: { id: string }) =>
    problem.id === 'two-sum'
      ? [
          { company: { id: 'google', name: 'Google', color: '#4285f4' }, evidence: [] },
          { company: { id: 'meta', name: 'Meta', color: '#0668e1' }, evidence: [] },
        ]
      : [],
}));
const doodles = vi.hoisted(() => ({ asked: [] as boolean[] }));
vi.mock('./ideaDoodleRegistry', () => ({
  useProblemHasDoodles: (_id: string, enabled = true) => {
    doodles.asked.push(enabled);
    return null;
  },
}));
vi.mock('@/components/shared/CompanyAvatar', () => ({
  CompanyAvatar: ({ company }: { company: { id: string } }) => <i data-company={company.id} />,
}));

const ProblemBadge = PROBLEM_NODE.Badge!;

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'note-problem-1',
    title: 'Two Sum',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'problem',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: 'two-sum',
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
    ...overrides,
  };
}

function makeBoard(overrides: Record<string, unknown> = {}): IdeaBoardApi {
  return {
    canEdit: true,
    notes: [],
    links: [],
    voterId: '',
    updateNote: vi.fn(),
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi;
}

function makeEnv(board: IdeaBoardApi, overrides: Partial<IdeaNodeEnv> = {}): IdeaNodeEnv {
  return {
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
    ...overrides,
  };
}

function setup(
  options: {
    note?: Partial<IdeaNote>;
    board?: Record<string, unknown>;
    env?: Partial<IdeaNodeEnv>;
    editing?: boolean;
  } = {},
) {
  const note = makeNote(options.note);
  const board = makeBoard({ notes: [note], ...options.board });
  const env = makeEnv(board, options.env);
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing: vi.fn(),
    selected: true,
    far: false,
  };
  const actions = PROBLEM_NODE.actions!(props);
  const action = (id: string): IdeaNodeAction => {
    const found = actions.find((item) => item.id === id);
    if (!found) throw new Error(`missing action ${id}`);
    return found;
  };
  return { note, board, env, props, actions, action };
}

afterEach(() => {
  vi.restoreAllMocks();
  briefEnabled.calls.length = 0;
  doodles.asked.length = 0;
  similar.list.mockReset();
  similar.list.mockReturnValue([]);
  access.current = { read: true, reason: null };
  access.practice = 'open';
});

describe('PROBLEM_NODE body', () => {
  it('opens on the brief: labelled points, bound chips, tags and the estimate, no editor', () => {
    const { props } = setup();
    const { container } = render(<PROBLEM_NODE.Body {...props} />);

    expect(screen.getByText('Recognize it')).toBeTruthy();
    expect(screen.getByText('Find indices of two numbers adding up to target.')).toBeTruthy();
    expect(screen.getByText('2 ≤ n ≤ 10^4')).toBeTruthy();
    expect(screen.getByText('Keep a map of what you have seen.')).toBeTruthy();
    expect(screen.getByText('#array')).toBeTruthy();
    expect(screen.getByText(/15 min/)).toBeTruthy();
    expect(container.querySelector('textarea')).toBeNull();
    // Only the controls opt out of drag-from-anywhere; the brief itself drags the card.
    expect(container.querySelector('.idea-problem__face .nodrag')).toBeNull();
    expect(screen.getByRole('tab', { name: /Cases/ }).textContent).toContain('2');
  });

  it('switches faces for the room, and a viewer who cannot edit switches locally', () => {
    const { props, board } = setup();
    render(<PROBLEM_NODE.Body {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: /Cases/ }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-problem-1',
      { view: 'cases' },
      { untracked: true },
    );
    expect(screen.getByTestId('idea-problem-cases')).toBeTruthy();
    expect(screen.getByText('nums=[2,7,11,15], target=9')).toBeTruthy();
    expect(screen.getByText('[0,1]')).toBeTruthy();
    expect(screen.getByText('2 + 7 = 9')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next case' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-problem-1',
      { case: 1 },
      { untracked: true },
    );
    expect(screen.getByText('2 of 2')).toBeTruthy();
    expect(screen.getByText(/"nums": \[/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Notes/ }));
    expect(screen.getByText('Double-click or press Enter to add team notes')).toBeTruthy();

    const guest = setup({ board: { canEdit: false } });
    render(<PROBLEM_NODE.Body {...guest.props} />);
    fireEvent.click(screen.getAllByRole('tab', { name: /Cases/ }).at(-1)!);
    expect(guest.board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('shows the face the room chose, team notes read-only, and hides hints when blind', () => {
    const { props } = setup({
      note: { body: 'Use a hash map', meta: { blind: true, view: 'notes' } },
    });
    const { unmount } = render(<PROBLEM_NODE.Body {...props} />);
    expect(screen.getByText('Use a hash map')).toBeTruthy();
    unmount();

    const blind = setup({ note: { meta: { blind: true } } });
    render(<PROBLEM_NODE.Body {...blind.props} />);
    expect(screen.getByText(/Pattern hidden/)).toBeTruthy();
    expect(screen.queryByText('#array')).toBeNull();
    // The recipe gives the approach away; the pitfall does not.
    expect(screen.queryByText('Keep a map of what you have seen.')).toBeNull();
    expect(screen.getByText('Do not pair an element with itself.')).toBeTruthy();
  });

  it('walls a locked problem: a lock line, no brief, no faces', () => {
    access.current = { read: false, reason: 'plan' };
    const { props } = setup();
    render(<PROBLEM_NODE.Body {...props} />);
    expect(screen.getByText('This problem is part of Pro.')).toBeTruthy();
    expect(screen.queryByText('Recognize it')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('zoomed out shows the face alone: no tabs and no spread row', () => {
    const { props } = setup();
    const view = render(<PROBLEM_NODE.Body {...props} far />);
    // Never seen up close: the catalog blurb, no brief fetched.
    expect(screen.getByText('Find indices of two numbers adding up to target.')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Problem page panels' })).toBeNull();
    expect(view.container.querySelector('[data-far]')).toBeTruthy();
    view.rerender(<PROBLEM_NODE.Body {...props} />);
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    view.rerender(<PROBLEM_NODE.Body {...props} far />);
    expect(screen.getByText('Recognize it')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Problem page panels' })).toBeNull();
  });

  it('moves between faces with the arrow keys, keeping one tab stop', () => {
    const { props, board } = setup();
    render(<PROBLEM_NODE.Body {...props} />);
    const brief = screen.getByRole('tab', { name: /Brief/ });
    expect(brief.tabIndex).toBe(0);
    expect(screen.getByRole('tab', { name: /Cases/ }).tabIndex).toBe(-1);
    brief.focus();
    fireEvent.keyDown(brief, { key: 'ArrowRight' });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith(
      'note-problem-1',
      { view: 'cases' },
      { untracked: true },
    );
    const cases = screen.getByRole('tab', { name: /Cases/ });
    expect(document.activeElement).toBe(cases);
    expect(cases.tabIndex).toBe(0);
    fireEvent.keyDown(cases, { key: 'Home' });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith(
      'note-problem-1',
      { view: 'page' },
      { untracked: true },
    );
  });

  it('only real controls opt out of dragging: no nodrag on the tab, case or spread rows', () => {
    const { props } = setup({ note: { meta: { view: 'cases' } } });
    const { container } = render(<PROBLEM_NODE.Body {...props} />);
    expect(screen.getByRole('group', { name: 'Problem page panels' })).toBeTruthy();
    expect(container.querySelector('.nodrag')).toBeNull();
  });

  it('asks the doodle registry only once a study card has been seen up close', () => {
    const { props } = setup({ note: { meta: { view: 'page' } } });
    const view = render(<PROBLEM_NODE.Body {...props} onStage={false} />);
    expect(doodles.asked.length).toBeGreaterThan(0);
    expect(doodles.asked.every((enabled) => !enabled)).toBe(true);
    view.rerender(<PROBLEM_NODE.Body {...props} onStage />);
    expect(doodles.asked.at(-1)).toBe(true);
  });

  it('says so for a card whose problem is not in the catalog', () => {
    const { props } = setup({ note: { referenceId: 'gone' } });
    render(<PROBLEM_NODE.Body {...props} />);
    expect(screen.getByText('Not in this catalog.')).toBeTruthy();
  });

  it('spread row: adds the replay, memory room and game as linked cards, or jumps to them', async () => {
    const { props, env } = setup();
    render(<PROBLEM_NODE.Body {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add the animation card' }));
    expect(env.addLinked).toHaveBeenLastCalledWith(
      'note-problem-1',
      expect.objectContaining({
        kind: 'animation',
        referenceId: 'two-sum',
        title: 'Two Sum · replay',
      }),
      { side: 'right', label: 'replay' },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add the game card' }));
    expect(env.addLinked).toHaveBeenLastCalledWith(
      'note-problem-1',
      expect.objectContaining({ kind: 'app', referenceId: 'two-sum', meta: { entity: 'dojo' } }),
      { side: 'bottom', label: 'game' },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add the solution card' }));
    expect(env.addLinked).toHaveBeenLastCalledWith(
      'note-problem-1',
      expect.objectContaining({
        kind: 'code',
        title: 'Two Sum — reference',
        language: 'java',
        meta: { problem: 'two-sum', reference: true },
      }),
      { side: 'bottom', label: 'reference' },
    );
    // The shared doc gets only the problem and Java default, never the code itself.
    const preset = vi.mocked(env.addLinked).mock.lastCall?.[1];
    expect(preset?.body ?? '').toBe('');
    expect(JSON.stringify(vi.mocked(env.addLinked).mock.calls)).not.toContain(plugin.code.text);

    const anim = makeNote({ id: 'anim-1', kind: 'animation', title: 'Two Sum · replay' });
    const existing = setup({ board: { notes: [anim] } });
    render(<PROBLEM_NODE.Body {...existing.props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show the animation card' }));
    expect(existing.env.select).toHaveBeenCalledWith('anim-1');
    expect(existing.env.reveal).toHaveBeenCalledWith('anim-1');
  });

  it('keeps the reference solution from viewers who may not practise, and from read-only boards', () => {
    access.practice = 'locked';
    const { props } = setup();
    const { unmount } = render(<PROBLEM_NODE.Body {...props} />);
    expect(screen.queryByRole('button', { name: 'Add the solution card' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add the animation card' })).toBeTruthy();
    expect(PROBLEM_NODE.actions!(props).find((item) => item.id === 'reference')?.disabled).toBe(
      true,
    );
    unmount();

    const guest = setup({ board: { canEdit: false } });
    render(<PROBLEM_NODE.Body {...guest.props} />);
    expect(screen.queryByRole('group', { name: 'Problem page panels' })).toBeNull();
  });

  it('badges the companies the problem was reported at', () => {
    const { props } = setup();
    const { container } = render(<ProblemBadge {...props} />);
    expect(container.querySelectorAll('[data-company]').length).toBe(2);
    expect(screen.getByRole('img', { name: 'Community-reported at Google, Meta' })).toBeTruthy();
  });

  it('edits team notes only in edit mode and leaves it on Escape', () => {
    const { props, board } = setup({ editing: true });
    render(<PROBLEM_NODE.Body {...props} />);
    const field = screen.getByRole('textbox', { name: 'Team notes' });
    fireEvent.change(field, { target: { value: 'Use a hash map' } });
    expect(board.updateNote).toHaveBeenCalledWith('note-problem-1', { body: 'Use a hash map' });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(props.setEditing).toHaveBeenCalledWith(false);
  });

  it('adopts a peer edit to the notes so the next keystroke never writes stale text', () => {
    const { props, board } = setup({ editing: true, note: { body: 'Use a map' } });
    const view = render(<PROBLEM_NODE.Body {...props} />);
    const field = screen.getByRole('textbox', { name: 'Team notes' }) as HTMLTextAreaElement;
    expect(field.maxLength).toBe(4000);
    fireEvent.change(field, { target: { value: 'Use a map.' } });
    fireEvent.change(field, { target: { value: 'Use a map. O(n)' } });
    // A late echo of our own first write must not roll the draft back.
    view.rerender(<PROBLEM_NODE.Body {...props} note={{ ...props.note, body: 'Use a map.' }} />);
    expect(field.value).toBe('Use a map. O(n)');
    view.rerender(
      <PROBLEM_NODE.Body {...props} note={{ ...props.note, body: 'Use a map. O(n)' }} />,
    );
    // A peer prepends a line: the draft takes it, caret stays on the same text.
    field.focus();
    field.setSelectionRange(5, 5);
    view.rerender(
      <PROBLEM_NODE.Body {...props} note={{ ...props.note, body: 'Ada: Use a map. O(n)' }} />,
    );
    expect(field.value).toBe('Ada: Use a map. O(n)');
    expect(field.selectionStart).toBe(10);
    fireEvent.change(field, { target: { value: 'Ada: Use a map. O(n) time' } });
    expect(board.updateNote).toHaveBeenLastCalledWith('note-problem-1', {
      body: 'Ada: Use a map. O(n) time',
    });
  });

  it('stays static for read-only viewers even when asked to edit', () => {
    const { props } = setup({
      editing: true,
      board: { canEdit: false },
      note: { meta: { view: 'notes' } },
    });
    render(<PROBLEM_NODE.Body {...props} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('No team notes yet.')).toBeTruthy();
  });

  it('badges difficulty with the matching tone', () => {
    const { props } = setup({ note: { referenceId: 'two-sum-sorted' } });
    render(<ProblemBadge {...props} />);
    const chip = screen.getByText('Hard');
    expect(chip.className).toContain('idea-node__chip--bad');
  });
});

describe('PROBLEM_NODE features', () => {
  it('links to the Studio and opens it from the menu', () => {
    const { note, action } = setup();
    expect(PROBLEM_NODE.href!(note)).toContain('item=two-sum');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    action('studio').run();
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining('item=two-sum'),
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('has no canvas actions and keeps at most three primaries', () => {
    const standalone = setup();
    expect(standalone.actions.some((item) => item.id === 'send-canvas')).toBe(false);
    expect(standalone.actions.filter((item) => item.primary).map((item) => item.id)).toEqual([
      'notes',
      'spread',
      'timed',
    ]);
    expect(standalone.actions.length).toBeGreaterThanOrEqual(10);
  });

  it('starts a timed attempt sized by difficulty and marks the card working', () => {
    const { action, env, board } = setup();
    action('timed').run();
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      { intents: [{ type: 'timebox', name: 'Solve: Two Sum', minutes: 15, start: true }] },
      expect.stringContaining('15 min'),
    );
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-problem-1', {
      timedAt: expect.any(Number),
    });
    expect(board.updateNote).toHaveBeenCalledWith('note-problem-1', { status: 'working' });
    const hard = setup({ note: { referenceId: 'two-sum-sorted', title: 'Two Sum II' } });
    expect(hard.action('timed').label).toBe('Timed attempt · 40 min');
    // The room's chosen length wins over the difficulty default.
    const chosen = setup({ note: { meta: { timedMinutes: 10 } } });
    expect(chosen.action('timed').label).toBe('Timed attempt · 10 min');
  });

  it('adds a linked solution code card and approach cards', () => {
    const { action, env } = setup();
    action('solution').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'note-problem-1',
      expect.objectContaining({
        kind: 'code',
        language: 'java',
        title: 'Two Sum — solution',
      }),
      { side: 'right', label: 'solution' },
    );
    action('approaches').run();
    const [, presets, side] = vi.mocked(env.addLinkedMany).mock.calls[0]!;
    expect(presets.map((item) => item.preset.title)).toEqual(['Brute force', 'Optimal']);
    expect(side).toBe('bottom');
  });

  it('runs confidence polls, agenda notes and mark-solved', () => {
    const { action, env, board } = setup();
    action('confidence').run();
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      {
        intents: [
          { type: 'poll', kind: 'confidence', question: 'How confident are you solving Two Sum?' },
        ],
        open: 'polls',
      },
      'Confidence poll started',
    );
    action('agenda').run();
    expect(env.sendToToolkit).toHaveBeenLastCalledWith(
      { intents: [{ type: 'note', list: 'agenda', text: 'Solve: Two Sum' }] },
      'Added to the session agenda',
    );
    action('solved').run();
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.updateNote).toHaveBeenCalledWith('note-problem-1', { status: 'done' });
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-problem-1', {
      solvedAt: expect.any(Number),
    });
    action('blind').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-problem-1', { blind: true });
  });

  it('adds up to three similar problems that are not on the board yet', async () => {
    similar.list.mockReturnValue([
      { itemId: 'two-sum', title: 'Two Sum', relationLabel: 'Same pattern' },
      { itemId: 'three-sum', title: '3Sum', relationLabel: 'Same pattern' },
      { itemId: 'lru-cache-core', title: 'LRU Cache', relationLabel: 'Shared code shape' },
    ]);
    const { action, env } = setup();
    action('similar').run();
    await vi.waitFor(() => expect(env.addLinkedMany).toHaveBeenCalled());
    const [, presets, side] = vi.mocked(env.addLinkedMany).mock.calls[0]!;
    expect(presets.map((item) => item.preset.referenceId)).toEqual([
      'three-sum',
      'lru-cache-core',
      'two-sum-sorted',
    ]);
    expect(presets[0]!.label).toBe('same pattern');
    expect(side).toBe('right');
  });

  it('falls back to shared-tag neighbours and says so when nothing is new', async () => {
    const { action, env } = setup();
    action('similar').run();
    await vi.waitFor(() => expect(env.addLinkedMany).toHaveBeenCalled());
    const [, presets] = vi.mocked(env.addLinkedMany).mock.calls[0]!;
    expect(presets.map((item) => item.preset.referenceId)).toContain('three-sum');

    const crowded = setup({
      board: {
        notes: Object.keys(ITEMS).map((id) => makeNote({ id: `n-${id}`, referenceId: id })),
      },
    });
    crowded.action('similar').run();
    await vi.waitFor(() =>
      expect(crowded.env.notify).toHaveBeenCalledWith('No new similar problems to add'),
    );
    expect(crowded.env.addLinkedMany).not.toHaveBeenCalled();
  });

  it('adds similar problems once per click burst and reports what was actually added', async () => {
    similar.list.mockReturnValue([
      { itemId: 'three-sum', title: '3Sum', relationLabel: 'Same pattern' },
    ]);
    const addLinkedMany = vi.fn(() => ['a', 'b']);
    const runtime = createTestRuntime();
    const { action, env } = setup({ env: { addLinkedMany, runtime } });
    action('similar').run();
    action('similar').run();
    await vi.waitFor(() => expect(env.notify).toHaveBeenCalled());
    expect(addLinkedMany).toHaveBeenCalledTimes(1);
    expect(env.notify).toHaveBeenCalledWith('Added 2 similar problems');

    action('similar').run();
    await vi.waitFor(() => expect(addLinkedMany).toHaveBeenCalledTimes(2));

    const refused = setup({ env: { addLinkedMany: vi.fn(() => []) } });
    refused.action('similar').run();
    await vi.waitFor(() =>
      expect(refused.env.notify).toHaveBeenCalledWith('Could not add similar problems'),
    );
  });

  it('adds the approved memory room, or reveals the one already on the board', () => {
    const own = setup({ note: { referenceId: 'two-sum-sorted', title: 'Two Sum II' } });
    own.action('memory-room').run();
    expect(own.env.addLinked).toHaveBeenCalledWith(
      'note-problem-1',
      { kind: 'room', title: 'Two Sum II room', referenceId: 'two-sum-sorted', color: 'mint' },
      { side: 'left', label: 'memory room' },
    );

    const room = makeNote({ id: 'room-card', kind: 'room', referenceId: 'array' });
    const hall = setup({ board: { notes: [room] } });
    expect(hall.action('memory-room').label).toBe('Show its memory room');
    hall.action('memory-room').run();
    expect(hall.env.select).toHaveBeenCalledWith('room-card');
    expect(hall.env.reveal).toHaveBeenCalledWith('room-card');
    expect(hall.env.addLinked).not.toHaveBeenCalled();
  });

  it('disables editing features for read-only viewers but keeps session ones', () => {
    const { action } = setup({ board: { canEdit: false } });
    for (const id of [
      'notes',
      'solved',
      'solution',
      'approaches',
      'edge-cases',
      'similar',
      'blind',
      'spread',
      'animation',
      'game',
    ]) {
      expect(action(id).disabled).toBe(true);
    }
    for (const id of ['timed', 'confidence', 'agenda', 'studio']) {
      expect(action(id).disabled).toBeFalsy();
    }
  });

  it('lays the problem page out around the card in one go', () => {
    const { action, env, board } = setup();
    render(<PROBLEM_NODE.Body {...setup().props} />);
    action('spread').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'note-problem-1',
      expect.objectContaining({ kind: 'animation' }),
      { side: 'right', label: 'replay' },
    );
    expect(env.addLinked).toHaveBeenCalledWith(
      'note-problem-1',
      expect.objectContaining({ kind: 'room' }),
      { side: 'left', label: 'memory room' },
    );
    expect(env.addLinkedMany).toHaveBeenCalledWith(
      'note-problem-1',
      [expect.objectContaining({ label: 'game' })],
      'bottom',
    );
    expect(env.notify).toHaveBeenCalledWith(expect.stringMatching(/Laid out the problem page/));
    expect(board.checkpoint).not.toHaveBeenCalled();
  });

  it('cycles the shared face from the menu and switches replay/game cards to "show" once present', () => {
    const { action, board } = setup({ note: { meta: { view: 'cases' } } });
    expect(action('view').label).toBe('Show the team notes');
    action('view').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-problem-1',
      { view: 'notes' },
      { untracked: true },
    );
    const anim = makeNote({ id: 'anim-1', kind: 'animation' });
    const present = setup({ board: { notes: [anim] } });
    expect(present.action('animation').label).toBe('Show the animation card');
    present.action('animation').run();
    expect(present.env.reveal).toHaveBeenCalledWith('anim-1');
  });

  it('summarises difficulty, statement and notes for export', () => {
    const { note } = setup({ note: { body: 'Hash map, one pass' } });
    expect(PROBLEM_NODE.summary!(note)).toBe(
      'Easy\nFind indices of two numbers adding up to target.\nNotes: Hash map, one pass',
    );
  });

  it('reopens a solved problem as open, clearing the stale attempt', () => {
    const { action, board } = setup({
      note: { status: 'done', meta: { solvedAt: Date.now(), timedAt: 1 } },
    });
    expect(action('solved').label).toBe('Reopen problem');
    action('solved').run();
    expect(board.updateNote).toHaveBeenCalledWith('note-problem-1', { status: 'open' });
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-problem-1', {
      solvedAt: null,
      timedAt: null,
    });
  });

  it('badges when the problem was solved', () => {
    const { props } = setup({
      note: { status: 'done', meta: { solvedAt: Date.now() - 2 * 86_400_000 } },
    });
    render(<ProblemBadge {...props} />);
    expect(screen.getByText(/Solved 2d ago/)).toBeTruthy();
    const open = setup();
    const { container } = render(<ProblemBadge {...open.props} />);
    expect(container.querySelector('.idea-problem__solved')).toBeNull();
  });

  it('loads the brief only once the card is on stage, and keeps it after', () => {
    const { props } = setup();
    const view = render(<PROBLEM_NODE.Body {...props} onStage={false} />);
    expect(briefEnabled.calls.every((enabled) => !enabled)).toBe(true);
    expect(screen.queryByText('Recognize it')).toBeNull();
    view.rerender(<PROBLEM_NODE.Body {...props} onStage />);
    expect(screen.getByText('Recognize it')).toBeTruthy();
    view.rerender(<PROBLEM_NODE.Body {...props} onStage={false} far />);
    expect(briefEnabled.calls.at(-1)).toBe(true);
    expect(screen.getByText('Recognize it')).toBeTruthy();
  });

  it('names its Studio actions so a candidate with hidden solutions loses them', () => {
    const { props } = setup({
      env: {
        role: () => 'guest',
        candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions: true }),
      },
    });
    const ids = PROBLEM_NODE.actions!(props).map((item) => item.id);
    expect(ids).toContain('copy-studio-link');
    // ideaNodeCommonActions filters these by STUDIO_ACTION_IDS.
    expect(ids.filter((id) => STUDIO_ACTION_IDS.has(id)).sort()).toEqual([
      'copy-studio-link',
      'studio',
    ]);
  });
});

describe('PROBLEM_NODE settings', () => {
  const Settings = PROBLEM_NODE.Settings!;

  it('sets the face, blind mode, attempt length, example case and solved state', () => {
    const { props, board } = setup();
    render(<Settings {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cases' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-problem-1',
      { view: 'cases' },
      { untracked: true },
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Blind mode' }));
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-problem-1', { blind: true });

    const minutes = screen.getByRole('spinbutton', { name: 'Timed attempt minutes' });
    expect((minutes as HTMLInputElement).value).toBe('15');
    fireEvent.change(minutes, { target: { value: '30' } });
    fireEvent.blur(minutes);
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-problem-1', { timedMinutes: 30 });

    fireEvent.change(screen.getByRole('combobox', { name: 'Example case' }), {
      target: { value: '1' },
    });
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-problem-1',
      { case: 1 },
      { untracked: true },
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Solved' }));
    expect(board.updateNote).toHaveBeenCalledWith('note-problem-1', { status: 'done' });
  });

  it('disables every control for read-only viewers and when the host forces blind', () => {
    const guest = setup({ board: { canEdit: false } });
    const { container, unmount } = render(<Settings {...guest.props} />);
    const controls = container.querySelectorAll('button, input, select');
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) expect((control as HTMLButtonElement).disabled).toBe(true);
    unmount();

    const forced = setup({
      env: {
        role: () => 'guest',
        candidatePolicy: () => ({ codeEditable: true, hideHints: true, hideSolutions: false }),
      },
    });
    render(<Settings {...forced.props} />);
    const blind = screen.getByRole('switch', { name: 'Blind mode' }) as HTMLButtonElement;
    expect(blind.disabled).toBe(true);
    expect(blind.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('The host hides pattern hints in this room')).toBeTruthy();
  });
});
