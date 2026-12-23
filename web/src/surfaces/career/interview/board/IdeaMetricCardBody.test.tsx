/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { METRIC_NODE } from './IdeaMetricCardBody';
import { publishDockPanels } from './ideaInterviewPanels';
import { publishStudioRubric } from '../console/studioStore';
import type { IdeaLink, IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { copyTextToClipboard } = vi.hoisted(() => ({
  copyTextToClipboard: vi.fn(async (_text: string) => true),
}));
vi.mock('../interviewControls', () => ({ copyTextToClipboard }));

const MetricBadge = METRIC_NODE.Badge!;
const HISTORY = '4000,4200,4400,4500,4530,4570';

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'metric-1',
    title: 'Weekly active users',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'metric',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {
      tier: 'kpi',
      agg: 'manual',
      value: 17_000,
      unit: 'users',
      goal: 50_000,
      goalLabel: 'for 2023',
      history: HISTORY,
    },
    media: '',
    strokes: [],
    x: 600,
    y: 200,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...overrides,
  };
}

function makeLink(source: string, target: string, weight: number | null = null): IdeaLink {
  return {
    id: `${source}->${target}`,
    source,
    target,
    label: '',
    path: 'bezier',
    color: 'accent',
    dash: 'solid',
    marker: 'end',
    animated: false,
    weight,
    relation: 'none',
  };
}

function makeBoard(overrides: Record<string, unknown> = {}): IdeaBoardApi {
  return {
    canEdit: true,
    notes: [],
    links: [],
    sections: [],
    voterId: '',
    addNote: vi.fn(() => 'new-card'),
    addLink: vi.fn(() => 'new-link'),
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
    meta?: IdeaNote['meta'];
    board?: Record<string, unknown>;
    env?: Partial<IdeaNodeEnv>;
    others?: IdeaNote[];
    links?: IdeaLink[];
    editing?: boolean;
    far?: boolean;
  } = {},
) {
  const base = makeNote(options.note);
  const note = options.meta ? { ...base, meta: options.meta } : base;
  const board = makeBoard({
    notes: [note, ...(options.others ?? [])],
    links: options.links ?? [],
    ...options.board,
  });
  const env = makeEnv(board, options.env);
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing: vi.fn(),
    selected: true,
    far: options.far ?? false,
  };
  const actions = METRIC_NODE.actions!(props);
  const action = (id: string): IdeaNodeAction => {
    const found = actions.find((item) => item.id === id);
    if (!found) throw new Error(`missing action ${id}`);
    return found;
  };
  return { note, board, env, props, actions, action };
}

afterEach(() => {
  copyTextToClipboard.mockClear();
  localStorage.clear();
});

describe('METRIC_NODE body', () => {
  it('renders a static, draggable card: value, rollup line, periods and goal', () => {
    const { props } = setup();
    const { container } = render(<METRIC_NODE.Body {...props} />);

    expect(screen.getByText('Metric (KPI) · Manual')).toBeTruthy();
    expect(container.querySelector('.idea-metric__value')?.textContent).toBe('17,000users');
    expect(screen.getByText('Latest')).toBeTruthy();
    expect(screen.getByText('4,570')).toBeTruthy();
    const latest = screen.getByText('+0.88%');
    expect(latest.getAttribute('data-tone')).toBe('good');
    expect(screen.getByText('+7.94%')).toBeTruthy();
    expect(screen.getByText('Last 6').nextElementSibling?.textContent).toBe('4,367');
    expect(screen.getByText('Goal · 50,000 users for 2023 · 34% complete')).toBeTruthy();
    expect(
      screen.getByRole('progressbar', { name: 'Goal progress' }).getAttribute('aria-valuenow'),
    ).toBe('34');
    expect(container.querySelectorAll('.idea-metric__glyph, .idea-metric__spark').length).toBe(2);

    expect(container.querySelector('.nodrag')).toBeNull();
    expect(container.querySelector('button, a, input, select, textarea')).toBeNull();
  });

  it('turns rising figures red when lower is better', () => {
    const { props } = setup({ meta: { value: 120, unit: 'ms', history: '100,110', invert: true } });
    render(<METRIC_NODE.Body {...props} />);
    expect(screen.getByText('+10.0%').getAttribute('data-tone')).toBe('bad');
  });

  it('rolls the value up from weighted incoming metric cards and counts evidence', () => {
    const inputA = makeNote({ id: 'in-a', title: 'Signups', meta: { value: 300 } });
    const inputB = makeNote({ id: 'in-b', title: 'Reactivations', meta: { value: 200 } });
    const evidence = makeNote({ id: 'ev', kind: 'idea', title: 'Cohort chart', meta: {} });
    const { props } = setup({
      meta: { tier: 'kpi', agg: 'sum', unit: 'users' },
      others: [inputA, inputB, evidence],
      links: [
        makeLink('in-a', 'metric-1'),
        makeLink('in-b', 'metric-1', 0.5),
        makeLink('metric-1', 'ev'),
      ],
    });
    const { container } = render(<METRIC_NODE.Body {...props} />);
    expect(container.querySelector('.idea-metric__value')?.textContent).toBe('400users');
    expect(screen.getByText('Rolled up from 2 inputs · 1 evidence')).toBeTruthy();
    expect(screen.getByText('Metric (KPI) · Sum')).toBeTruthy();
    expect(screen.getByText(/No readings yet/)).toBeTruthy();
  });

  it('shows only the figure when zoomed far out', () => {
    const { props } = setup({ far: true, meta: { value: 45_700, unit: '$' } });
    const { container } = render(<METRIC_NODE.Body {...props} />);
    expect(container.textContent).toBe('$45.7K');
    expect(container.querySelector('.idea-metric__periods')).toBeNull();
  });

  it('edits value, unit, tier, rollup and direction only in edit mode', () => {
    const { props, board } = setup({ editing: true });
    render(<METRIC_NODE.Body {...props} />);

    const value = screen.getByRole('spinbutton', { name: 'Value' });
    fireEvent.change(value, { target: { value: '42' } });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { value: 42 });
    fireEvent.change(value, { target: { value: '' } });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { value: null });

    fireEvent.change(screen.getByRole('textbox', { name: 'Unit' }), { target: { value: 'ms' } });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { unit: 'ms' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Tier' }), {
      target: { value: 'criterion' },
    });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { tier: 'criterion' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Aggregation' }), {
      target: { value: 'avg' },
    });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { agg: 'avg' });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Scale' }), { target: { value: '0' } });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { scale: null });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lower is better' }));
    expect(board.setNoteMeta).toHaveBeenLastCalledWith('metric-1', { invert: true });

    fireEvent.keyDown(value, { key: 'Escape' });
    expect(props.setEditing).toHaveBeenCalledWith(false);
  });

  it('keeps a half-typed number and the form focus instead of clearing or dragging', () => {
    const { props, board } = setup({ editing: true, note: { meta: { value: 7 } } });
    const { container } = render(<METRIC_NODE.Body {...props} />);
    const editor = container.querySelector('.idea-metric--editing')!;
    expect(editor.classList.contains('nodrag')).toBe(true);

    const value = screen.getByRole('spinbutton', { name: 'Value' });
    // A number field reports '' (and badInput) while "-" or "1e" is typed.
    Object.defineProperty(value, 'validity', { value: { badInput: true }, configurable: true });
    fireEvent.change(value, { target: { value: '' } });
    expect(board.setNoteMeta).not.toHaveBeenCalled();

    const label = screen.getByText('Goal label');
    expect(fireEvent.mouseDown(label)).toBe(false);
    expect(fireEvent.mouseDown(screen.getByRole('textbox', { name: 'Unit' }))).toBe(true);
  });

  it('stays static for read-only viewers even when asked to edit', () => {
    const { props } = setup({ editing: true, board: { canEdit: false } });
    const { container } = render(<METRIC_NODE.Body {...props} />);
    expect(container.querySelector('input, select')).toBeNull();
    expect(screen.getByText('Metric (KPI) · Manual')).toBeTruthy();
  });

  it('badges the tier with a tone', () => {
    const star = setup({ meta: { tier: 'north-star' } });
    const { unmount } = render(<MetricBadge {...star.props} />);
    expect(screen.getByText('North star').className).toContain('idea-node__chip--warn');
    unmount();
    const crit = setup({ meta: { tier: 'criterion' } });
    render(<MetricBadge {...crit.props} />);
    expect(screen.getByText('Criterion').className).toContain('idea-node__chip--good');
  });
});

describe('METRIC_NODE features', () => {
  it('keeps at most three primaries, chosen by tier, and offers at least ten features', () => {
    const metric = setup();
    expect(metric.actions.filter((item) => item.primary).map((item) => item.id)).toEqual([
      'edit',
      'log',
      'add-input',
    ]);
    expect(metric.actions.length).toBeGreaterThanOrEqual(10);
    const criterion = setup({ meta: { tier: 'criterion' } });
    expect(criterion.actions.filter((item) => item.primary).map((item) => item.id)).toEqual([
      'edit',
      'add-evidence',
      'score-room',
    ]);
  });

  it('logs the current value as a reading in one undo step', () => {
    const { action, board, env } = setup();
    action('log').run();
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.setNoteMeta).toHaveBeenCalledWith('metric-1', {
      history: `${HISTORY},17000`,
    });
    expect(env.notify).toHaveBeenCalledWith('Logged 17,000 users · 7 readings');
    expect(setup({ meta: {} }).action('log').disabled).toBe(true);
  });

  it('adds an input metric on the left that links into this card with weight 1', () => {
    const { action, env } = setup();
    action('add-input').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'metric-1',
      expect.objectContaining({
        kind: 'metric',
        title: 'Input metric',
        meta: { tier: 'input', agg: 'manual', unit: 'users' },
      }),
      {
        side: 'left',
        label: 'input',
        direction: 'into',
        style: { weight: 1, relation: 'supports' },
      },
    );
  });

  it('adds evidence cards and rolls criteria up into a hire signal', () => {
    const { action, env } = setup({ meta: { tier: 'criterion' } });
    action('add-evidence').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'metric-1',
      expect.objectContaining({ kind: 'idea', title: 'Evidence', tags: ['evidence'] }),
      expect.objectContaining({ direction: 'into', label: 'evidence' }),
    );
    expect(action('roll-up').label).toBe('Roll up into a hire signal');
    action('roll-up').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'metric-1',
      {
        kind: 'metric',
        title: 'Hire signal',
        meta: { tier: 'north-star', agg: 'score', scale: 4 },
      },
      { side: 'right', label: 'rolls up' },
    );
    // The top of the tree has nothing to roll up into: no dead action.
    expect(setup({ meta: { tier: 'north-star' } }).actions.map((item) => item.id)).not.toContain(
      'roll-up',
    );
  });

  it('runs a fist-of-five poll, shares to Session Notes and opens the scorecard', () => {
    const { action, env } = setup();
    action('score-room').run();
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      {
        intents: [
          {
            type: 'poll',
            kind: 'fist',
            question: 'Fist of five: how are we tracking on Weekly active users?',
          },
        ],
        open: 'polls',
      },
      'Fist-of-five poll started',
    );
    action('share-notes').run();
    expect(env.sendToToolkit).toHaveBeenLastCalledWith(
      {
        intents: [
          {
            type: 'note',
            list: 'decisions',
            text: expect.stringContaining(
              'Weekly active users: KPI · Manual · 17,000 users · Goal · 50,000 users for 2023 · 34% complete',
            ),
          },
        ],
      },
      'Shared in Session Notes → Decisions',
    );
    action('scorecard').run();
    expect(env.openTool).toHaveBeenCalledWith('rubric');
  });

  it('copies a summary and toggles lower-is-better', async () => {
    const { action, env, board } = setup();
    action('copy').run();
    await vi.waitFor(() => expect(env.notify).toHaveBeenCalledWith('Metric summary copied'));
    expect(copyTextToClipboard.mock.calls[0]![0]).toContain('17,000 users');
    action('invert').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith('metric-1', { invert: true });
    action('clear-history').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith('metric-1', { history: null });
  });

  it('imports a criterion score from the scorecard draft by label', () => {
    const { action, board, env } = setup({
      note: { title: 'problem solving' },
      meta: { tier: 'criterion' },
    });
    action('import-score').run();
    expect(env.notify).toHaveBeenCalledWith('No scorecard score for “problem solving” yet');
    localStorage.setItem(
      'linear-pad:scorecard-draft',
      JSON.stringify({ scores: { 'Problem Solving': 3 } }),
    );
    action('import-score').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith('metric-1', { value: 3, scale: 4 });
    expect(env.notify).toHaveBeenLastCalledWith('Imported 3 / 4 from the scorecard');
    expect(setup().actions.some((item) => item.id === 'import-score')).toBe(false);
  });

  it('imports from the interview scorecard in the dock when the dock holds it', () => {
    const runtime = createTestRuntime();
    publishDockPanels(['scorecard'], runtime);
    publishStudioRubric([{ id: 'c1', label: 'Problem Solving', score: 4, comment: '' }], runtime);
    try {
      const { action, board, env } = setup({
        note: { title: 'problem solving' },
        meta: { tier: 'criterion' },
        env: { runtime },
      });
      action('import-score').run();
      expect(board.setNoteMeta).toHaveBeenCalledWith('metric-1', { value: 4, scale: 5 });
      expect(env.notify).toHaveBeenLastCalledWith('Imported 4 / 5 from the scorecard');
    } finally {
      publishDockPanels([], runtime);
      publishStudioRubric(null, runtime);
    }
  });

  it('offers a hire poll at the top of an evidence tree', () => {
    const { action, env } = setup({ meta: { tier: 'north-star', agg: 'score' } });
    action('hire-poll').run();
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      {
        intents: [{ type: 'poll', kind: 'hire', question: 'Hire signal: Weekly active users' }],
        open: 'polls',
      },
      'Hire poll started',
    );
  });

  it('disables editing features for read-only viewers but keeps session ones', () => {
    const { action, env } = setup({ board: { canEdit: false } });
    for (const id of [
      'edit',
      'log',
      'add-input',
      'add-evidence',
      'roll-up',
      'invert',
      'clear-history',
    ]) {
      expect(action(id).disabled).toBe(true);
    }
    for (const id of ['score-room', 'share-notes', 'scorecard', 'copy']) {
      expect(action(id).disabled).toBeFalsy();
    }
    action('add-input').run();
    expect(env.addLinked).not.toHaveBeenCalled();
  });

  it('summarises for search and export', () => {
    const { note } = setup();
    expect(METRIC_NODE.summary!(note)).toBe(
      'KPI · Manual · 17,000 users · Goal · 50,000 users for 2023 · 34% complete · 6 readings',
    );
  });

  it('exports the rolled-up value the board shows, not the stored fallback', () => {
    const runtime = createTestRuntime();
    const kpi = makeNote({ id: 'kpi', meta: { tier: 'kpi', agg: 'sum', unit: 'users' } });
    const inputs = [
      makeNote({ id: 'a', title: 'A', meta: { tier: 'input', value: 40 } }),
      makeNote({ id: 'b', title: 'B', meta: { tier: 'input', value: 2 } }),
    ];
    const { props } = setup({
      note: kpi,
      meta: kpi.meta,
      others: inputs,
      links: [makeLink('a', 'kpi'), makeLink('b', 'kpi')],
    });
    render(
      <RuntimeProvider runtime={runtime}>
        <METRIC_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(METRIC_NODE.summary!(props.note, runtime)).toBe('KPI · Sum · 42 users · 2 inputs');
    // A copy of the note that changed since the board drew it falls back to its own value.
    expect(METRIC_NODE.summary!({ ...props.note }, runtime)).toBe('KPI · Sum · —');
  });
});

describe('METRIC_NODE settings', () => {
  it('writes every setting as one undo step and refuses text that is not a number', () => {
    const Settings = METRIC_NODE.Settings!;
    const { props, board, env, note } = setup();
    render(<Settings {...props} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Tier' }), { target: { value: 'kpi' } });
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { tier: 'kpi' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Periods' }), {
      target: { value: 'week' },
    });
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { cadence: 'week' });
    const goal = screen.getByRole('textbox', { name: 'Goal' });
    fireEvent.change(goal, { target: { value: '5000' } });
    fireEvent.blur(goal);
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { goal: 5000 });
    const unit = screen.getByRole('textbox', { name: 'Unit' });
    fireEvent.change(unit, { target: { value: ' ms ' } });
    fireEvent.blur(unit);
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { unit: 'ms' });
    fireEvent.click(screen.getByRole('switch', { name: 'Lower is better' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { invert: true });
    expect(board.checkpoint).toHaveBeenCalledTimes(5);

    const scale = screen.getByRole('textbox', { name: 'Scale' });
    fireEvent.change(scale, { target: { value: '-2' } });
    fireEvent.blur(scale);
    expect(env.notify).toHaveBeenCalledWith('Scale must be a number above 0');
    expect((screen.getByRole('textbox', { name: 'Scale' }) as HTMLInputElement).value).toBe('');
    expect(board.checkpoint).toHaveBeenCalledTimes(5);
  });

  it('disables every setting for a read-only viewer', () => {
    const Settings = METRIC_NODE.Settings!;
    const { props } = setup({ board: { canEdit: false } });
    render(<Settings {...props} />);
    for (const control of [
      ...screen.getAllByRole('combobox'),
      ...screen.getAllByRole('textbox'),
      ...screen.getAllByRole('switch'),
      ...screen.getAllByRole('button'),
    ])
      expect(control).toHaveProperty('disabled', true);
  });
});
