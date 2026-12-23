import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import { allNodeActions } from './ideaNodeCommonActions';
import { familyOf, nodeTypeActionId, switchNodeType, type NodeType } from './ideaNodeFamilies';

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const problems: Record<string, unknown> = {
    'two-sum': { id: 'two-sum', title: 'Two Sum', kind: 'problem', tags: [] },
    'lru-cache': { id: 'lru-cache', title: 'LRU Cache', kind: 'problem', tags: [] },
    offline: { id: 'offline', title: 'Offline', kind: 'problem', tags: [] },
    'three-sum': { id: 'three-sum', title: '3Sum', kind: 'problem', tags: [] },
  };
  return { ...actual, getLiveCatalog: () => ({ getItem: (id: string) => problems[id] }) };
});
// Two Sum has a replay and doodles; LRU Cache has neither.
vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: (item: { id: string }) => (item.id === 'two-sum' ? [{ id: 'a' }] : []),
}));
// The registry answers for every problem but `offline`, whose chunk does not load.
const doodles = vi.hoisted(() => ({ known: new Map<string, boolean>(), asked: [] as string[] }));
vi.mock('./ideaDoodleRegistry', () => ({
  problemHasDoodles: (id: string) => {
    doodles.asked.push(id);
    if (id !== 'offline') doodles.known.set(id, id === 'two-sum');
    return Promise.resolve(id === 'two-sum');
  },
  knownProblemDoodles: (id: string) => doodles.known.get(id),
}));

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'n1',
    title: 'Card',
    body: '',
    blocksJson: '',
    rich: '',
    referenceId: '',
    palaceId: '',
    media: '',
    language: 'java',
    color: 'sun',
    kind: 'idea',
    shape: 'card',
    strokes: [],
    x: 0,
    y: 0,
    votes: [],
    priority: false,
    status: 'open',
    assignee: '',
    tags: [],
    sectionId: null,
    meta: {},
    author: 'Ada',
    createdAt: 1,
    ...overrides,
  };
}

function makeBoard(): IdeaNodeBodyProps['board'] {
  return {
    canEdit: true,
    checkpoint: vi.fn(),
    updateNote: vi.fn(),
    updateNoteRich: vi.fn(),
    updateNoteBlocks: vi.fn(),
    setNoteMeta: vi.fn(),
  } as unknown as IdeaNodeBodyProps['board'];
}

const makeEnv = (overrides: Partial<IdeaNodeEnv> = {}, runtime = createTestRuntime()) =>
  ({ runtime, notify: vi.fn(), selfName: () => 'Ada', ...overrides }) as unknown as IdeaNodeEnv;

/** The family type with this id, for `note`'s family. */
function typeOf(note: IdeaNote, id: string): NodeType {
  const type = familyOf(note)?.types.find((entry) => entry.id === id);
  if (!type) throw new Error(`no ${id} type for ${note.kind}`);
  return type;
}

function switchTo(note: IdeaNote, id: string, env = makeEnv()) {
  const board = makeBoard();
  const changed = switchNodeType({ note, board, env }, typeOf(note, id));
  return { board, changed };
}

describe('node families', () => {
  it('groups the kinds that are one card seen different ways', () => {
    const family = (overrides: Partial<IdeaNote>) => familyOf(makeNote(overrides))?.id ?? null;
    expect(family({ kind: 'question' })).toBe('note');
    expect(family({ kind: 'doodle' })).toBe('study');
    expect(family({ kind: 'trace-table' })).toBe('tools');
    expect(family({ kind: 'metric' })).toBe('metric');
    expect(family({ kind: 'interview' })).toBe('interview');
    expect(family({ kind: 'whiteboard' })).toBeNull();
    expect(family({ kind: 'room' })).toBeNull();
  });

  it('keeps a guest from turning a note into code they could not edit', () => {
    const note = makeNote({ title: 'Plan' });
    const family = familyOf(note)!;
    const guest = (codeEditable: boolean) =>
      makeEnv({
        role: () => 'guest',
        candidatePolicy: () => ({ hideHints: false, hideSolutions: false, codeEditable }),
      });
    expect(family.blocked!(note, guest(false), typeOf(note, 'code'))).toMatch(/read-only/);
    expect(family.blocked!(note, guest(false), typeOf(note, 'doc'))).toBeNull();
    expect(family.blocked!(note, guest(true), typeOf(note, 'code'))).toBeNull();
    expect(family.blocked!(note, makeEnv(), typeOf(note, 'code'))).toBeNull();
  });

  it('keeps the long-standing action ids for kinds and adds variant ids', () => {
    const note = makeNote({ kind: 'metric', meta: { tier: 'kpi' } });
    expect(nodeTypeActionId(typeOf(makeNote(), 'code'))).toBe('turn-into-code');
    expect(nodeTypeActionId(typeOf(note, 'north-star'))).toBe('turn-into-metric-north-star');
  });

  describe('problem views', () => {
    const problem = (overrides: Partial<IdeaNote> = {}) =>
      makeNote({ kind: 'problem', title: 'Two Sum', referenceId: 'two-sum', ...overrides });

    it('turns a problem card into its replay, keeping the problem and naming the view', () => {
      const { board, changed } = switchTo(problem({ meta: { view: 'cases' } }), 'animation');
      expect(changed).toBe(true);
      expect(board.checkpoint).toHaveBeenCalledTimes(1);
      expect(board.updateNote).toHaveBeenCalledWith('n1', {
        kind: 'animation',
        referenceId: 'two-sum',
        palaceId: '',
      });
      expect(board.updateNote).toHaveBeenLastCalledWith('n1', { title: 'Two Sum · replay' });
      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });

    it('gives a default-titled view the problem name back and leaves own titles alone', () => {
      const similar = problem({ kind: 'similar', title: 'Similar problems' });
      expect(switchTo(similar, 'problem').board.updateNote).toHaveBeenLastCalledWith('n1', {
        title: 'Two Sum',
      });
      const mine = switchTo(problem({ kind: 'doodle', title: 'My walkthrough' }), 'similar');
      expect(mine.board.updateNote).toHaveBeenCalledTimes(1);
    });

    it('names a replay card the way the board does, and knows that name back', () => {
      const replay = problem({ kind: 'animation', title: 'Two Sum · replay' });
      expect(switchTo(replay, 'problem').board.updateNote).toHaveBeenLastCalledWith('n1', {
        title: 'Two Sum',
      });
    });

    it('says why a view cannot be had', () => {
      const family = familyOf(problem())!;
      const replay = typeOf(problem(), 'animation');
      const code = typeOf(problem(), 'anim-code');
      expect(family.blocked!(problem({ referenceId: '' }), makeEnv(), replay)).toMatch(/not tied/);
      const candidate = makeEnv({
        role: () => 'guest',
        candidatePolicy: () => ({ hideHints: false, hideSolutions: true, codeEditable: true }),
      });
      // As on the problem card's spread: the replay's code is hidden, the replay is not.
      expect(family.blocked!(problem(), candidate, code)).toMatch(/hidden/);
      expect(family.blocked!(problem(), candidate, replay)).toBeNull();
      const noSimilar = makeEnv({ similarProblemsEnabled: () => false });
      expect(family.blocked!(problem(), noSimilar, typeOf(problem(), 'similar'))).toMatch(/off/);
      const noDoodles = makeEnv({ doodlesEnabled: () => false });
      expect(family.blocked!(problem(), noDoodles, typeOf(problem(), 'doodle'))).toMatch(/off/);
      expect(family.blocked!(problem(), makeEnv(), replay)).toBeNull();
    });

    it('learns which views a problem lacks once probed', async () => {
      const env = makeEnv();
      const family = familyOf(problem())!;
      const lru = problem({ referenceId: 'lru-cache', title: 'LRU Cache' });
      const view = (id: string) => family.blocked!(lru, env, typeOf(lru, id));
      expect(view('animation')).toBeNull();
      await family.probe!(lru, env);
      expect(view('animation')).toMatch(/no replay/);
      expect(view('anim-code')).toMatch(/no replay/);
      expect(view('doodle')).toMatch(/no doodles/);
      expect(view('similar')).toBeNull();
      await family.probe!(problem(), env);
      expect(family.blocked!(problem(), env, typeOf(problem(), 'doodle'))).toBeNull();
      // An id the catalog does not know yet is asked about again later.
      const unknown = problem({ referenceId: 'unknown' });
      await family.probe!(unknown, env);
      expect(family.blocked!(unknown, env, typeOf(unknown, 'animation'))).toBeNull();
    });

    it('asks again when the doodle registry did not load, and skips it while doodles are off', async () => {
      const env = makeEnv();
      const family = familyOf(problem())!;
      const offline = problem({ referenceId: 'offline', title: 'Offline' });
      await family.probe!(offline, env);
      await family.probe!(offline, env);
      expect(doodles.asked.filter((id) => id === 'offline')).toHaveLength(2);
      expect(family.blocked!(offline, env, typeOf(offline, 'doodle'))).toBeNull();
      expect(family.blocked!(offline, env, typeOf(offline, 'animation'))).toMatch(/no replay/);

      const off = makeEnv({ doodlesEnabled: () => false }, env.runtime);
      const three = problem({ referenceId: 'three-sum', title: '3Sum' });
      await family.probe!(three, off);
      expect(doodles.asked).not.toContain('three-sum');
      expect(family.blocked!(three, off, typeOf(three, 'animation'))).toMatch(/no replay/);
      expect(family.blocked!(three, off, typeOf(three, 'doodle'))).toMatch(/off/);
      // Doodles turned on later in the session: the problem is asked about then.
      await family.probe!(three, env);
      expect(doodles.asked).toContain('three-sum');
      expect(family.blocked!(three, env, typeOf(three, 'doodle'))).toMatch(/no doodles/);
    });

    it('locks only the replay code in a hidden-solution session', () => {
      const env = makeEnv({
        role: () => 'guest',
        candidatePolicy: () => ({ hideHints: false, hideSolutions: true, codeEditable: true }),
      });
      const actions = allNodeActions(
        {
          note: problem(),
          board: makeBoard(),
          env,
          selected: true,
          editing: false,
          setEditing: vi.fn(),
          far: false,
        },
        { rename: vi.fn(), duplicate: vi.fn() },
      ).filter((action) => action.group === 'convert');
      expect(actions.map((action) => action.id)).toEqual([
        'turn-into-animation',
        'turn-into-anim-code',
        'turn-into-similar',
        'turn-into-doodle',
      ]);
      expect(actions.filter((action) => action.disabled).map((action) => action.id)).toEqual([
        'turn-into-anim-code',
      ]);
    });
  });

  describe('algorithm tools', () => {
    it('keeps the old tool settings when the card has room, so switching back finds them', () => {
      const note = makeNote({
        kind: 'trace-table',
        title: 'Trace table',
        meta: { traceRows: '[]' },
      });
      const { board } = switchTo(note, 'recursion-tree');
      expect(board.setNoteMeta).not.toHaveBeenCalled();
      expect(board.updateNote).toHaveBeenCalledWith('n1', {
        kind: 'recursion-tree',
        referenceId: '',
        palaceId: '',
      });
      expect(board.updateNote).toHaveBeenLastCalledWith('n1', { title: 'Recursion tree' });
    });

    it('sheds the old tool settings when the card nears the meta cap', () => {
      const meta: IdeaNote['meta'] = { dsMode: 'graph', graphEdges: '1-2', bstValues: '5,3' };
      for (let index = 0; meta && Object.keys(meta).length < 18; index++) meta[`k${index}`] = 1;
      meta['row-a'] = true;
      const { board } = switchTo(makeNote({ kind: 'ds-visualizer', meta }), 'test-matrix');
      expect(board.setNoteMeta).toHaveBeenCalledWith(
        'n1',
        expect.objectContaining({ dsMode: null, graphEdges: null, bstValues: null }),
      );
      expect(board.updateNote).toHaveBeenCalledWith('n1', {
        kind: 'test-matrix',
        referenceId: '',
        palaceId: '',
      });
    });
  });

  describe('variants', () => {
    it('moves a metric between tiers and renames a default-titled one', () => {
      const kpi = makeNote({ kind: 'metric', title: 'KPI', meta: { tier: 'kpi', agg: 'avg' } });
      expect(familyOf(kpi)!.typeOf(kpi)!.id).toBe('kpi');
      const { board } = switchTo(kpi, 'north-star');
      // The KPI's stock average follows the tier: a north star adds up.
      expect(board.setNoteMeta).toHaveBeenCalledWith('n1', { tier: 'north-star', agg: 'sum' });
      expect(board.updateNote).toHaveBeenCalledWith('n1', { title: 'North star' });
      const untiered = makeNote({ kind: 'metric' });
      expect(familyOf(untiered)!.typeOf(untiered)!.id).toBe('input');
    });

    it('keeps a rollup someone chose and knows the criterion preset title', () => {
      const counted = makeNote({
        kind: 'metric',
        title: 'Criterion',
        meta: { tier: 'criterion', agg: 'count' },
      });
      const { board } = switchTo(counted, 'kpi');
      expect(board.setNoteMeta).toHaveBeenCalledWith('n1', { tier: 'kpi' });
      expect(board.updateNote).toHaveBeenCalledWith('n1', { title: 'KPI' });
      const input = makeNote({ kind: 'metric', meta: { tier: 'input', agg: 'manual' } });
      expect(switchTo(input, 'criterion').board.setNoteMeta).toHaveBeenCalledWith('n1', {
        tier: 'criterion',
        agg: 'score',
      });
      // An unset rollup already follows the tier's default.
      const unset = makeNote({ kind: 'metric', meta: { tier: 'input' } });
      expect(switchTo(unset, 'criterion').board.setNoteMeta).toHaveBeenCalledWith('n1', {
        tier: 'criterion',
      });
    });

    it('names a default-titled note after the type the board calls it', () => {
      const question = makeNote({ kind: 'question', title: 'Question' });
      expect(switchTo(question, 'idea').board.updateNote).toHaveBeenLastCalledWith('n1', {
        title: 'Note',
      });
    });

    it('moves an interview card to another panel', () => {
      const setup = makeNote({
        kind: 'interview',
        title: 'Interview setup',
        meta: { panel: 'setup' },
      });
      const { board } = switchTo(setup, 'plan');
      expect(board.setNoteMeta).toHaveBeenCalledWith('n1', { panel: 'plan' });
      expect(board.updateNote).toHaveBeenCalledWith(
        'n1',
        expect.objectContaining({ title: expect.any(String) }),
      );
    });

    it('hides a revealed panel from the candidate when it becomes another tool', () => {
      const brief = makeNote({
        kind: 'interview',
        title: 'Brief',
        meta: { panel: 'brief', revealedToCandidate: true },
      });
      const env = makeEnv();
      const { board } = switchTo(brief, 'notes', env);
      expect(board.setNoteMeta).toHaveBeenCalledWith('n1', {
        panel: 'notes',
        revealedToCandidate: null,
      });
      expect(env.notify).toHaveBeenCalledWith(expect.stringMatching(/^Hidden .* from candidate/));
    });

    it('leaves interview tools to the interviewer', () => {
      const card = makeNote({ kind: 'interview', meta: { panel: 'brief' } });
      const family = familyOf(card)!;
      const guest = makeEnv({ role: () => 'guest' });
      expect(family.blocked!(card, guest, typeOf(card, 'notes'))).toMatch(/interviewer/);
      expect(family.blocked!(card, makeEnv(), typeOf(card, 'notes'))).toBeNull();
    });

    it('does nothing for the type a card already is', () => {
      const kpi = makeNote({ kind: 'metric', meta: { tier: 'kpi' } });
      const { board, changed } = switchTo(kpi, 'kpi');
      expect(changed).toBe(false);
      expect(board.checkpoint).not.toHaveBeenCalled();
    });
  });
});
