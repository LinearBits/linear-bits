/** @vitest-environment happy-dom */
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const state = vi.hoisted(() => ({
  auth: null as { userId: string | null; isAnonymous: boolean } | null,
  platformFetchResult: vi.fn(),
  practice: { state: 'open' } as { state: string; reason?: string },
  variants: vi.fn(() => ({
    variants: [] as { lang: string; text: string; approachId?: string }[],
    resolved: true,
  })),
  animations: [{ id: 'two-sum-anim', title: 'Two Sum', variant: 'Hash map' }] as {
    id: string;
    title: string;
    variant?: string;
    approachId?: string;
  }[],
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => state.auth,
}));
vi.mock('@/platform/api/platformClient', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  platformFetchResult: state.platformFetchResult,
}));

vi.mock('@/surfaces/learning/panels/problem/AnimationCodePanel', () => ({
  AnimationCodePanel: () => createElement('div', { 'data-testid': 'replay-code' }),
  pickReplayVariant: (
    variants: { lang: string; text: string; approachId?: string }[],
    language = 'java',
    approachId?: string,
  ) => {
    const matching = variants.filter((variant) => variant.approachId === approachId);
    return matching.find((variant) => variant.lang === language) ?? matching[0] ?? null;
  },
}));
vi.mock('@/components/shared/surfaceSlots', () => ({
  TypeAlongSnippetSlot: ({
    code,
    lineNumbers,
    onLineNumbersChange,
  }: {
    code: string;
    lineNumbers: boolean;
    onLineNumbersChange: (enabled: boolean) => void;
  }) =>
    createElement(
      'div',
      { 'data-testid': 'typealong-node', 'data-lines': lineNumbers },
      createElement('button', {
        type: 'button',
        'aria-label': 'Toggle line numbers',
        onClick: () => onLineNumbersChange(!lineNumbers),
      }),
      code,
    ),
}));
vi.mock('@/surfaces/learning/panels/shared/codeVariants', () => ({
  useProblemCodeVariants: state.variants,
}));
vi.mock('@/surfaces/learning/panels/shared/ProSolutionLanguageGate', () => ({
  ProSolutionLanguageGate: () => null,
}));
vi.mock('@/content/catalogStore', () => {
  const item = { id: 'two-sum', kind: 'problem', title: 'Two Sum', pluginId: 'two-sum' };
  return {
    useCatalogItem: (id: string) => (id === item.id ? item : undefined),
    getLiveCatalog: () => ({ getItem: (id: string) => (id === item.id ? item : undefined) }),
  };
});
vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: () => state.animations,
}));
vi.mock('./appEntities/appEntityAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./appEntities/appEntityAccess')>()),
  useAppEntityAccess: () => ({ read: true, reason: null }),
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => state.practice,
}));

const { ANIM_CODE_NODE, followedReplay } = await import('./IdeaAnimCodeCardBody');
const { publishReplayFrame } = await import('./ideaReplayFrames');

const note = (id: string, kind: IdeaNote['kind'], referenceId = 'p1') =>
  ({ id, kind, referenceId }) as IdeaNote;

describe('followedReplay', () => {
  it('follows the replay linked to the card, either way round', () => {
    const notes = [note('code', 'anim-code'), note('a1', 'animation'), note('a2', 'animation')];
    expect(followedReplay(notes, [{ source: 'a2', target: 'code' }], notes[0]!)?.id).toBe('a2');
    expect(followedReplay(notes, [{ source: 'code', target: 'a2' }], notes[0]!)?.id).toBe('a2');
  });

  it('falls back to the problem’s replay on the board, else nothing', () => {
    const notes = [
      note('code', 'anim-code'),
      note('other', 'animation', 'p2'),
      note('a1', 'animation'),
    ];
    expect(followedReplay(notes, [], notes[0]!)?.id).toBe('a1');
    expect(followedReplay([note('code', 'anim-code')], [], note('code', 'anim-code'))).toBeNull();
  });
});

describe('animation code card access', () => {
  afterEach(() => {
    cleanup();
    state.practice = { state: 'open' };
    state.variants.mockClear();
    state.variants.mockImplementation(() => ({ variants: [], resolved: true }));
    state.animations = [{ id: 'two-sum-anim', title: 'Two Sum', variant: 'Hash map' }];
  });

  const props = (
    role: 'host' | 'guest' = 'host',
    hideSolutions = false,
    id = 'code',
  ): IdeaNodeBodyProps => {
    const card = {
      id,
      kind: 'anim-code',
      title: 'Two Sum code',
      body: '',
      referenceId: 'two-sum',
      meta: {},
    } as unknown as IdeaNote;
    const board = {
      notes: [card],
      links: [],
      canEdit: role === 'host',
      setNoteMeta: vi.fn(),
    } as unknown as IdeaBoardApi;
    const env = {
      role: () => role,
      candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions }),
    } as unknown as IdeaNodeEnv;
    return {
      note: card,
      board,
      env,
      editing: false,
      setEditing: vi.fn(),
      selected: true,
      far: false,
      onStage: true,
    };
  };

  it('loads the source only once the item’s own verdict is open', () => {
    render(createElement(ANIM_CODE_NODE.Body, props()));
    expect(state.variants).toHaveBeenCalled();
  });

  it('opens the reusable Type-along node and can return to replay-following code', () => {
    state.variants.mockImplementation(() => ({
      variants: [{ lang: 'go', text: 'func main() {}' }],
      resolved: true,
    }));
    const cardProps = props('host', false, 'study:anim-code');
    render(createElement(ANIM_CODE_NODE.Body, cardProps));
    expect(screen.getByTestId('typealong-node').textContent).toBe('func main() {}');
    expect(screen.queryByText('Play the replay')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle line numbers' }));
    expect(cardProps.board.setNoteMeta).toHaveBeenCalledWith(
      'study:anim-code',
      { numbers: false },
      { untracked: true },
    );
    expect(screen.getByTestId('typealong-node').getAttribute('data-lines')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Follow replay' }));
    expect(screen.getByTestId('replay-code')).toBeTruthy();
    expect(screen.getByText('Play the replay')).toBeTruthy();
  });

  it('opens Follow replay when the followed replay runs, and holds a mid-run Type-along', () => {
    state.variants.mockImplementation(() => ({
      variants: [{ lang: 'go', text: 'func main() {}' }],
      resolved: true,
    }));
    const cardProps = props();
    const replay = { ...note('replay', 'animation', 'two-sum'), meta: {} } as IdeaNote;
    (cardProps.board as { notes: IdeaNote[] }).notes = [cardProps.note, replay];
    const frame = (index: number) =>
      act(() =>
        publishReplayFrame('replay', {
          animationId: 'two-sum-anim',
          move: undefined,
          index,
          total: 5,
        }),
      );
    frame(0);
    render(createElement(ANIM_CODE_NODE.Body, cardProps));
    expect(screen.getByTestId('typealong-node')).toBeTruthy();
    frame(1);
    expect(screen.getByTestId('replay-code')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Type-along' }));
    frame(2);
    expect(screen.getByTestId('typealong-node')).toBeTruthy();
    frame(0);
    frame(1);
    expect(screen.getByTestId('replay-code')).toBeTruthy();
    act(() => publishReplayFrame('replay', null));
  });

  it('defaults the replay code to Java and switches to another available source', () => {
    state.variants.mockImplementation(() => ({
      variants: [
        { lang: 'go', text: 'func main() {}' },
        { lang: 'java', text: 'class Solution {}' },
        { lang: 'python', text: 'def solve(): pass' },
      ],
      resolved: true,
    }));
    const cardProps = props();
    render(createElement(ANIM_CODE_NODE.Body, cardProps));
    expect(screen.getByTestId('typealong-node').textContent).toBe('class Solution {}');
    expect(screen.getByRole('button', { name: 'Java' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Python' }));
    expect(screen.getByTestId('typealong-node').textContent).toBe('def solve(): pass');
    expect(cardProps.board.setNoteMeta).toHaveBeenCalledWith(
      'code',
      { lang: 'python' },
      { untracked: true },
    );
  });

  it('uses the selected replay approach for an alternate code node', () => {
    state.animations = [
      { id: 'two-sum-anim', title: 'Two Sum', variant: 'Hash map' },
      {
        id: 'two-sum--brute-force',
        title: 'Two Sum alternative',
        variant: 'Brute force',
        approachId: 'brute-force',
      },
    ];
    state.variants.mockImplementation(() => ({
      variants: [
        { lang: 'java', text: 'class Reference {}' },
        { lang: 'java', text: 'class BruteForce {}', approachId: 'brute-force' },
      ],
      resolved: true,
    }));
    const cardProps = props();
    const replay = {
      ...note('replay', 'animation', 'two-sum'),
      meta: { animation: 'two-sum--brute-force' },
    } as IdeaNote;
    render(
      createElement(ANIM_CODE_NODE.Body, {
        ...cardProps,
        board: { ...cardProps.board, notes: [cardProps.note, replay] },
      }),
    );
    expect(screen.getByTestId('typealong-node').textContent).toBe('class BruteForce {}');
    expect(state.variants).toHaveBeenCalledWith(
      'two-sum',
      expect.anything(),
      'two-sum',
      'two-sum',
      true,
    );
  });

  it('requires consent and records solution views via /solutions for signed-in learners', async () => {
    const { publishAccountSession, resetAccountSessionForTests } = await import(
      '@/lib/session/accountSession'
    );
    publishAccountSession({ id: 'learner-anim-board-1', anonymous: false });
    state.auth = { userId: 'learner-anim-board-1', isAnonymous: false };
    state.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        problemId: 'two-sum',
        recorded: true,
        solutions: [
          {
            language: 'java',
            file: 'Solution.java',
            code: 'class RecordedSolution {}',
            isPrimary: true,
          },
        ],
      },
    });

    try {
      render(createElement(ANIM_CODE_NODE.Body, props()));
      expect(
        screen.getByText(/marks your next passing run on this problem as assisted/),
      ).toBeTruthy();
      expect(state.platformFetchResult).not.toHaveBeenCalled();
      expect(state.variants).toHaveBeenLastCalledWith(
        'two-sum',
        expect.anything(),
        'two-sum',
        'two-sum',
        false,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Show reference' }));
      await screen.findByText('class RecordedSolution {}');
      expect(state.platformFetchResult).toHaveBeenCalledWith(
        '/api/content/problems/two-sum/solutions?itemId=two-sum',
        expect.objectContaining({ cache: 'no-store' }),
      );
    } finally {
      state.auth = null;
      state.platformFetchResult.mockReset();
      resetAccountSessionForTests();
    }
  });

  it('never loads a locked problem’s source on a board, where practice access defaults open', () => {
    state.practice = { state: 'locked', reason: 'plan' };
    render(createElement(ANIM_CODE_NODE.Body, props()));
    expect(screen.getByText('This source is part of Pro.')).toBeTruthy();
    expect(state.variants).not.toHaveBeenCalled();
  });

  it('waits on a resolving verdict without claiming the source is Pro', () => {
    state.practice = { state: 'resolving' };
    render(createElement(ANIM_CODE_NODE.Body, props()));
    expect(screen.getByRole('status').textContent).toBe('Checking access…');
    expect(screen.queryByText(/part of Pro/)).toBeNull();
    expect(state.variants).not.toHaveBeenCalled();
  });

  it('hides the source from a candidate whose host hides solutions', () => {
    render(createElement(ANIM_CODE_NODE.Body, props('guest', true)));
    expect(screen.getByText('The host hid solutions for this session.')).toBeTruthy();
    expect(state.variants).not.toHaveBeenCalled();
  });
});
