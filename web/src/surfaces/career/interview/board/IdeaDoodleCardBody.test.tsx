/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { registerScribbleHost } from '@/lib/memory/scribbleHost';
import { DOODLE_NODE } from './IdeaDoodleCardBody';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { ITEMS, access, loadScribbleExplainer } = vi.hoisted(() => ({
  ITEMS: {
    'two-sum': { id: 'two-sum', kind: 'problem', title: 'Two Sum' },
  } as Record<string, Record<string, unknown>>,
  access: { current: { read: true, reason: null as string | null } },
  loadScribbleExplainer: vi.fn(),
}));

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = { items: Object.values(ITEMS), getItem: (id: string) => ITEMS[id] };
  return { ...actual, useCatalogItem: (id: string) => ITEMS[id], getLiveCatalog: () => catalog };
});
vi.mock('./appEntities/appEntityAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./appEntities/appEntityAccess')>();
  return { ...actual, useAppEntityAccess: () => access.current };
});
beforeEach(() => {
  registerScribbleHost({
    loadRegistry: async () => ({
      hasScribbleExplainer: (id: string) => id === 'two-sum',
      loadScribbleExplainer,
    }),
    loadLayout: () =>
      import('@/surfaces/learning/learn/studio/notebook/scribble/ScribbleStepLayout'),
  });
});

const EXPLAINER = {
  itemId: 'two-sum',
  title: 'Two Sum',
  kicker: 'Hash map',
  steps: [
    { id: 'look', label: 'Look', tone: 'blue', View: () => <p>Look at the pairs</p> },
    { id: 'map', label: 'Map', tone: 'green', View: () => <p>Remember each number</p> },
  ],
};

const WITH_METHODS = {
  ...EXPLAINER,
  methods: [{ label: 'Hash map' }, { approachId: 'brute-force-pairs', label: 'Brute force pairs' }],
};

const PAIRS = {
  itemId: 'two-sum',
  title: 'Two Sum by trying pairs',
  kicker: 'Every pair, one by one',
  method: 'brute-force-pairs',
  steps: [{ id: 'pairs', label: 'Pairs', tone: 'pink', View: () => <p>Try every pair</p> }],
};

function lockedError() {
  const locked = new Error('locked');
  locked.name = 'ScribbleLockedError';
  return locked;
}

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'doodle-1',
    title: 'Two Sum doodles',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'doodle',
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

function setup(
  options: {
    note?: Partial<IdeaNote>;
    canEdit?: boolean;
    far?: boolean;
    env?: Partial<IdeaNodeEnv>;
  } = {},
) {
  const note = makeNote(options.note);
  const board = {
    canEdit: options.canEdit ?? true,
    notes: [note],
    links: [],
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
  } as unknown as IdeaBoardApi;
  const env = {
    board: () => board,
    notify: vi.fn(),
    select: vi.fn(),
    reveal: vi.fn(),
    ...options.env,
  } as unknown as IdeaNodeEnv;
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: false,
    setEditing: vi.fn(),
    selected: true,
    far: options.far ?? false,
  };
  return { note, board, env, props };
}

afterEach(() => {
  cleanup();
  access.current = { read: true, reason: null };
  loadScribbleExplainer.mockReset();
});

describe('DOODLE_NODE body', () => {
  it('turns the page for the room; a viewer turns it locally', async () => {
    loadScribbleExplainer.mockResolvedValue(EXPLAINER);
    const { props, board } = setup();
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('Look at the pairs')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith('doodle-1', { step: 1 }, { untracked: true });
    cleanup();

    const viewer = setup({ canEdit: false });
    render(<DOODLE_NODE.Body {...viewer.props} />);
    await screen.findByText('Look at the pairs');
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(await screen.findByText('Remember each number')).toBeTruthy();
    expect(viewer.board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('offers to try again after a failed load', async () => {
    loadScribbleExplainer.mockRejectedValueOnce(new Error('offline'));
    loadScribbleExplainer.mockResolvedValue(EXPLAINER);
    const { props } = setup();
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('The doodles could not load.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Look at the pairs')).toBeTruthy();
  });

  it('asks again when a card whose load failed is opened later', async () => {
    loadScribbleExplainer.mockRejectedValueOnce(new Error('offline'));
    loadScribbleExplainer.mockResolvedValue(EXPLAINER);
    const { props } = setup();
    const first = render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('The doodles could not load.')).toBeTruthy();
    first.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('Look at the pairs')).toBeTruthy();
  });

  it('shows the lock when the API withholds the doodles from a readable problem', async () => {
    access.current = { read: true, reason: 'plan' };
    const locked = new Error('locked');
    locked.name = 'ScribbleLockedError';
    loadScribbleExplainer.mockRejectedValue(locked);
    const { props } = setup();
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('This problem is part of Pro.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('loads nothing far out or behind a lock', () => {
    const far = setup({ far: true });
    const { unmount } = render(<DOODLE_NODE.Body {...far.props} />);
    expect(screen.getByText('Doodles')).toBeTruthy();
    unmount();
    access.current = { read: false, reason: 'sign-in' };
    const locked = setup();
    render(<DOODLE_NODE.Body {...locked.props} />);
    expect(screen.getByText('Sign in free to open this problem.')).toBeTruthy();
    expect(loadScribbleExplainer).not.toHaveBeenCalled();
  });
});

describe('DOODLE_NODE methods', () => {
  it('switches the room to another way to solve it, from its first step', async () => {
    loadScribbleExplainer.mockImplementation((_id: string, method?: string) =>
      Promise.resolve(method ? PAIRS : WITH_METHODS),
    );
    const { props, board } = setup({ note: { meta: { step: 1 } } });
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('Remember each number')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Brute force pairs/ }));

    expect(await screen.findByText('Try every pair')).toBeTruthy();
    expect(loadScribbleExplainer).toHaveBeenLastCalledWith(
      'two-sum',
      'brute-force-pairs',
      expect.anything(),
    );
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'doodle-1',
      { method: 'brute-force-pairs' },
      { untracked: true },
    );
    expect(board.setNoteMeta).toHaveBeenCalledWith('doodle-1', { step: 0 }, { untracked: true });
    expect(
      screen.getByRole('button', { name: /Brute force pairs/ }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it("shows the room's method locked for a viewer who may not see it", async () => {
    loadScribbleExplainer.mockImplementation((_id: string, method?: string) =>
      method ? Promise.reject(lockedError()) : Promise.resolve(WITH_METHODS),
    );
    const viewer = setup({ canEdit: false, note: { meta: { method: 'brute-force-pairs' } } });
    render(<DOODLE_NODE.Body {...viewer.props} />);
    expect(await screen.findByText('Sign in free to open this way to solve it.')).toBeTruthy();
    expect(screen.queryByText('Try every pair')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Hash map/ }));
    expect(await screen.findByText('Look at the pairs')).toBeTruthy();
    expect(viewer.board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('falls back to the main way for a method the problem no longer offers', async () => {
    loadScribbleExplainer.mockResolvedValue(WITH_METHODS);
    const { props } = setup({ note: { meta: { method: 'retired-way' } } });
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('Look at the pairs')).toBeTruthy();
    expect(loadScribbleExplainer).not.toHaveBeenCalledWith(
      'two-sum',
      'retired-way',
      expect.anything(),
    );
    expect(screen.getByRole('button', { name: /Hash map/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('shows no picker for a problem with one way to solve it', async () => {
    loadScribbleExplainer.mockResolvedValue(EXPLAINER);
    const { props } = setup();
    render(<DOODLE_NODE.Body {...props} />);
    await screen.findByText('Look at the pairs');
    expect(screen.queryByRole('group', { name: 'Ways to solve it' })).toBeNull();
  });
});

describe('DOODLE_NODE actions', () => {
  it('keeps the full doodles link from candidates who may not see solutions', () => {
    const open = setup();
    expect(DOODLE_NODE.actions!(open.props).some((action) => action.id === 'open-doodles')).toBe(
      true,
    );
    const candidate = setup({
      env: {
        role: () => 'guest',
        candidatePolicy: () => ({ codeEditable: false, hideHints: true, hideSolutions: true }),
      },
    });
    expect(
      DOODLE_NODE.actions!(candidate.props).some((action) => action.id === 'open-doodles'),
    ).toBe(false);
    expect(DOODLE_NODE.summary!(open.note)).toBe('Two Sum doodles');
  });

  it('never writes a step past the end while the step count is unknown', () => {
    const { props, board } = setup({ note: { meta: { step: 3 } } });
    const actions = DOODLE_NODE.actions!(props);
    const next = actions.find((action) => action.id === 'next')!;
    expect(next.disabled).toBe(true);
    next.run();
    expect(board.setNoteMeta).toHaveBeenLastCalledWith(
      'doodle-1',
      { step: 3 },
      { untracked: true },
    );
    actions.find((action) => action.id === 'prev')!.run();
    expect(board.setNoteMeta).toHaveBeenLastCalledWith(
      'doodle-1',
      { step: 2 },
      { untracked: true },
    );
  });

  it('shows an explainer with no steps instead of crashing', async () => {
    loadScribbleExplainer.mockResolvedValue({ ...EXPLAINER, steps: [] });
    const { props } = setup({ note: { meta: { step: 2 } } });
    render(<DOODLE_NODE.Body {...props} />);
    expect(await screen.findByText('These doodles have no steps yet.')).toBeTruthy();
    const next = DOODLE_NODE.actions!(props).find((action) => action.id === 'next')!;
    expect(next.disabled).toBe(true);
  });
});
