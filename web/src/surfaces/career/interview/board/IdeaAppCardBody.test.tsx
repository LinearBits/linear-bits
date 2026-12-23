/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { APP_NODE } from './IdeaAppCardBody';
import { IdeaAppEntityPeekHost } from './IdeaAppEntityPeek';
import { resetAppEntityCacheForTests } from './appEntities/appEntityStore';
import { lessonAdapter } from './appEntities/lessonAdapter';
import { sceneAdapter } from './appEntities/sceneAdapter';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { ITEMS, access } = vi.hoisted(() => ({
  ITEMS: {
    'arrays-intro': {
      id: 'arrays-intro',
      kind: 'reading',
      title: 'Arrays: an introduction',
      summary: 'PRO-ONLY lesson summary',
      tags: [],
      status: 'todo',
      prereqs: [],
      learningObjectives: [],
      courseId: 'arrays',
      topicId: 'searching',
      estimatedMinutes: 12,
    },
  } as Record<string, Record<string, unknown>>,
  access: {
    verdict: { locked: false, read: true, practice: true } as {
      locked: boolean;
      read: boolean;
      practice: boolean;
      reason?: 'sign-in' | 'plan';
    },
  },
}));

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = {
    items: Object.values(ITEMS),
    courses: [],
    getItem: (id: string) => ITEMS[id],
    getTopic: () => undefined,
    getCourse: () => ({ id: 'arrays', title: 'Arrays', topics: [] }),
  };
  return { ...actual, getLiveCatalog: () => catalog, useCatalogItem: (id: string) => ITEMS[id] };
});
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => () => access.verdict,
}));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PREMIUM_CONTENT: 'premium_content',
  usePremiumFeature: () => ({ allowed: false, resolved: true }),
}));

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'note-app-1',
    title: 'Arrays Intro',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'lavender',
    kind: 'app',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: 'arrays-intro',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: { entity: 'lesson' },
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
    updateNote: vi.fn(),
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi;
}

function makeEnv(board: IdeaBoardApi): IdeaNodeEnv {
  return {
    runtime,
    board: () => board,
    selfName: () => 'Ada',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    inspect: vi.fn(),
    addLinked: vi.fn(),
    addLinkedMany: vi.fn(() => []),
    sendToToolkit: vi.fn(),
    openTool: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
  };
}

function props(note: IdeaNote, board = makeBoard()): IdeaNodeBodyProps {
  return {
    note,
    board,
    env: makeEnv(board),
    editing: false,
    setEditing: vi.fn(),
    selected: false,
    far: false,
  };
}

const Body = APP_NODE.Body;
const Badge = APP_NODE.Badge!;

let runtime: AppRuntime;
const wrap = (ui: React.ReactElement) => <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>;

beforeEach(() => {
  runtime = createTestRuntime();
  resetAppEntityCacheForTests(runtime);
  access.verdict = { locked: false, read: true, practice: true };
});
afterEach(() => resetAppEntityCacheForTests(runtime));

describe('app entity card', () => {
  it('loads the entity face lazily and shows its facts and summary', async () => {
    render(<Body {...props(makeNote())} />);
    expect(screen.getByRole('status').textContent).toMatch(/Loading lesson/);
    expect(await screen.findByText('PRO-ONLY lesson summary')).toBeTruthy();
    expect(screen.getByText('Lesson · Arrays')).toBeTruthy();
    expect(screen.getByText('12 min')).toBeTruthy();
    expect(screen.getByTestId('idea-app-card-lesson-arrays-intro').dataset.state).toBe('ready');
  });

  it('never renders a locked entity’s body — only its label and the lock', async () => {
    access.verdict = { locked: true, read: false, practice: false, reason: 'plan' };
    render(
      <>
        <Body {...props(makeNote())} />
        <Badge {...props(makeNote())} />
      </>,
    );
    expect(await screen.findByText('This lesson is part of Pro.')).toBeTruthy();
    expect(screen.queryByText('PRO-ONLY lesson summary')).toBeNull();
    expect(screen.queryByText('Lesson · Arrays')).toBeNull();
    expect(screen.queryByText('12 min')).toBeNull();
    expect(screen.getByTestId('idea-app-card-lesson-arrays-intro').dataset.state).toBe('locked');
    expect(screen.getByTitle('Part of Pro')).toBeTruthy();
    // Search and export summaries stay clean too.
    expect(APP_NODE.summary!(makeNote())).not.toContain('PRO-ONLY');
  });

  it('asks a guest to sign in for a sign-in lock', async () => {
    access.verdict = { locked: true, read: false, practice: false, reason: 'sign-in' };
    render(<Body {...props(makeNote())} />);
    expect(await screen.findByText('Sign in free to open this lesson.')).toBeTruthy();
  });

  it('degrades to a clear message when the entity is gone or the card is broken', async () => {
    render(<Body {...props(makeNote({ referenceId: 'deleted-lesson' }))} />);
    expect(await screen.findByText('This lesson is no longer in the app.')).toBeTruthy();
    render(<Body {...props(makeNote({ id: 'n2', meta: { entity: 'hologram' } }))} />);
    expect(screen.getByText(/no longer points at anything/)).toBeTruthy();
  });

  it('names a card added from a link once, from the loaded entity', async () => {
    const board = makeBoard();
    render(<Body {...props(makeNote({ meta: { entity: 'lesson', autoTitle: true } }), board)} />);
    await waitFor(() =>
      expect(board.updateNote).toHaveBeenCalledWith('note-app-1', {
        title: 'Arrays: an introduction',
      }),
    );
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-app-1',
      { autoTitle: null },
      { untracked: true },
    );
  });

  it('keeps a title someone typed while the card waited to be named', async () => {
    const board = makeBoard();
    const note = makeNote({ title: 'Our warm-up', meta: { entity: 'lesson', autoTitle: true } });
    render(<Body {...props(note, board)} />);
    expect(await screen.findByText('PRO-ONLY lesson summary')).toBeTruthy();
    expect(board.updateNote).not.toHaveBeenCalled();
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-app-1',
      { autoTitle: null },
      { untracked: true },
    );
  });

  it('offers open, peek, refresh and notes; peek opens a side sheet', async () => {
    const p = props(makeNote());
    const actions = APP_NODE.actions!(p);
    const ids = actions.map((action) => action.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'open-in-app',
        'peek',
        'refresh',
        'notes',
        'agenda',
        'copy-app-link',
      ]),
    );
    expect(actions.filter((action) => action.primary).length).toBeLessThanOrEqual(3);
    expect(APP_NODE.href!(makeNote())).toContain('item=arrays-intro');

    render(
      wrap(
        <>
          <IdeaAppEntityPeekHost />
        </>,
      ),
    );
    act(() => actions.find((action) => action.id === 'peek')!.run());
    const sheet = await screen.findByTestId('idea-app-peek');
    expect(sheet.textContent).toContain('Arrays: an introduction');
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(screen.queryByTestId('idea-app-peek')).toBeNull();
  });

  it('refresh reloads the face and reports what it found', async () => {
    const p = props(makeNote());
    render(wrap(<Body {...p} />));
    await screen.findByText('PRO-ONLY lesson summary');
    act(() =>
      APP_NODE.actions!(p)
        .find((action) => action.id === 'refresh')!
        .run(),
    );
    await waitFor(() =>
      expect(p.env.notify).toHaveBeenCalledWith('Refreshed “Arrays: an introduction”'),
    );
  });

  it('shows a clear error with a retry when the entity fails to load', async () => {
    const load = vi.spyOn(lessonAdapter, 'load').mockRejectedValueOnce(new Error('offline'));
    render(wrap(<Body {...props(makeNote())} />));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not load this lesson just now.');
    expect(screen.getByTestId('idea-app-card-lesson-arrays-intro').dataset.state).toBe('error');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('PRO-ONLY lesson summary')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('waits to load a card off the visible board until it comes into view', async () => {
    const load = vi.spyOn(lessonAdapter, 'load');
    load.mockClear();
    const p = props(makeNote());
    const view = render(<Body {...p} onStage={false} />);
    await act(async () => {});
    expect(load).not.toHaveBeenCalled();
    view.rerender(<Body {...p} onStage />);
    expect(await screen.findByText('PRO-ONLY lesson summary')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
    load.mockRestore();
  });

  it('never names a card after a placeholder face the viewer may not read', async () => {
    const load = vi.spyOn(lessonAdapter, 'load').mockResolvedValueOnce({
      view: { title: 'Study plan' },
      gate: { type: 'fixed', reason: 'sign-in' },
    });
    const board = makeBoard();
    render(<Body {...props(makeNote({ meta: { entity: 'lesson', autoTitle: true } }), board)} />);
    expect(await screen.findByText('Sign in free to open this lesson.')).toBeTruthy();
    expect(board.updateNote).not.toHaveBeenCalled();
    expect(board.setNoteMeta).not.toHaveBeenCalled();
    load.mockRestore();
  });

  it('keeps the way into a scene out of a candidate’s peek when solutions are hidden', async () => {
    const load = vi
      .spyOn(sceneAdapter, 'load')
      .mockResolvedValue({ view: { title: 'Two Sum spread' }, gate: { type: 'open' } });
    const board = makeBoard();
    const note = makeNote({ referenceId: 'two-sum', meta: { entity: 'scene' } });
    const env: IdeaNodeEnv = {
      ...makeEnv(board),
      role: () => 'guest',
      candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions: true }),
    };
    const actions = APP_NODE.actions!({ ...props(note, board), env });
    const ids = actions.map((action) => action.id);
    expect(ids).not.toContain('open-in-app');
    expect(ids).not.toContain('copy-app-link');
    render(wrap(<IdeaAppEntityPeekHost />));
    act(() => actions.find((action) => action.id === 'peek')!.run());
    expect(await screen.findByText('Two Sum spread')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    load.mockRestore();
  });

  it('flags a missing entity as a status line, not a blank face', async () => {
    render(<Body {...props(makeNote({ referenceId: 'deleted-lesson' }))} />);
    const line = await screen.findByRole('status');
    await waitFor(() => expect(line.textContent).toContain('no longer in the app'));
    expect(screen.getByTestId('idea-app-card-lesson-deleted-lesson').dataset.state).toBe('missing');
  });
});

describe('app entity settings', () => {
  const Settings = APP_NODE.Settings!;

  it('names the card after the app on request, as one undo step', async () => {
    const board = makeBoard();
    render(<Settings {...props(makeNote(), board)} />);
    const toggle = screen.getByRole('switch', { name: 'Name after the app' });
    await waitFor(() => expect((toggle as HTMLButtonElement).disabled).toBe(false));
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.updateNote).toHaveBeenCalledWith('note-app-1', {
      title: 'Arrays: an introduction',
    });
  });

  it('cancels a pending auto-title, and locks the switch for read-only viewers', async () => {
    const board = makeBoard();
    const view = render(
      <Settings {...props(makeNote({ meta: { entity: 'lesson', autoTitle: true } }), board)} />,
    );
    const toggle = screen.getByRole('switch', { name: 'Name after the app' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-app-1', { autoTitle: null });
    view.unmount();

    render(<Settings {...props(makeNote(), makeBoard({ canEdit: false }))} />);
    await screen.findByText(/Use “Arrays: an introduction”/);
    expect(
      (screen.getByRole('switch', { name: 'Name after the app' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
