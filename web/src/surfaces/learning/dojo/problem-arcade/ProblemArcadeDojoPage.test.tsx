/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { DojoDialogState } from '@/store/dojo/dojoDialogStore';

const buildSeed = vi.hoisted(() => vi.fn());
const markStarted = vi.hoisted(() => vi.fn());
const catalogGate = vi.hoisted(() => ({ walled: false }));

vi.mock('@/surfaces/learning/dojo/games/dojoGameModules', () => ({
  DOJO_GAME_MODULES: {
    'two-pointers': {
      page: async () => ({ default: () => null }),
      instance: async () => ({
        default: () => <div data-testid="arcade-instance">Pincer board</div>,
      }),
    },
  },
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: {}, loading: false }),
}));
vi.mock('./problemArcadeCatalogAccess', () => ({
  catalogItemForProblemArcade: () => ({ id: 'two-sum', title: 'Two Sum', kind: 'problem' }),
}));
vi.mock('@/content/dojo/problem-arcade/problemArcadeCatalog', () => ({
  problemArcadeEngineForPlugin: () => 'pincer',
}));
vi.mock('@/content/dojo/problem/buildRuntimeProblemDojoSeed', () => ({
  buildRuntimeProblemDojoSeed: buildSeed,
}));
vi.mock('@/store/dojo/dojoDialogStore', () => ({
  useDojoDialogSelector: (
    selector: (state: Pick<DojoDialogState, 'gameId' | 'identity'>) => unknown,
  ) => selector({ gameId: 'problem-arcade:two-sum' }),
  closeDojo: vi.fn(),
  setDojoDialogIdentity: vi.fn(),
  markDojoGameStarted: markStarted,
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  CatalogItemGate: ({
    children,
    requirePractice,
  }: {
    children: ReactNode;
    requirePractice?: boolean;
  }) =>
    catalogGate.walled ? (
      <div data-testid="catalog-wall">Locked</div>
    ) : (
      <div data-require-practice={String(requirePractice)}>{children}</div>
    ),
}));
vi.mock('@/surfaces/learning/learn/tokens/useDojoTokenGate', () => ({
  useDojoTokenGate: () => ({ gated: true, pending: false }),
}));

import { ProblemArcadeDojoPage } from './ProblemArcadeDojoPage';

const SEED = {
  id: 'two-sum',
  title: 'Two Sum',
  difficulty: 'Easy',
  training: {
    pattern: 'Two pointers',
    statement: '',
    invariant: '',
    nextMove: '',
    guardrail: '',
    proof: '',
    complexity: { time: 'O(n)', space: 'O(1)' },
  },
};

describe('ProblemArcadeDojoPage access boundary', () => {
  beforeEach(() => {
    catalogGate.walled = false;
    markStarted.mockClear();
  });

  it('counts the play once the board mounts past the catalog gate', async () => {
    buildSeed.mockResolvedValue(SEED);
    render(<ProblemArcadeDojoPage />);
    expect(await screen.findByTestId('arcade-instance')).toBeTruthy();
    expect(markStarted).toHaveBeenCalledWith('problem-arcade:two-sum', expect.anything());
  });

  it('counts nothing while the catalog gate walls the problem', () => {
    catalogGate.walled = true;
    buildSeed.mockResolvedValue(SEED);
    render(<ProblemArcadeDojoPage />);
    expect(screen.getByTestId('catalog-wall')).toBeTruthy();
    expect(markStarted).not.toHaveBeenCalled();
  });

  // The dialog host owns the one dojo session gate; this page must not add a second.
  it('leaves the dojo session gate to the dialog host', () => {
    buildSeed.mockReturnValue(new Promise(() => undefined));
    render(<ProblemArcadeDojoPage />);
    expect(screen.queryByTestId('dojo-token-gate')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Building this problem');
    expect(screen.getByRole('status').parentElement?.dataset.requirePractice).toBe('true');
    expect(buildSeed).toHaveBeenCalledWith('two-sum', expect.any(Object));
  });
});

describe('ProblemArcadeDojoPage seed load', () => {
  beforeEach(() => {
    catalogGate.walled = false;
    buildSeed.mockReset();
  });

  it('offers a retry when the seed fails to load, instead of saying there is no game', async () => {
    buildSeed.mockRejectedValueOnce(new Error('chunk load failed'));
    buildSeed.mockResolvedValueOnce(SEED);
    render(<ProblemArcadeDojoPage />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/has no game Dojo yet/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('arcade-instance')).toBeTruthy();
    expect(buildSeed).toHaveBeenCalledTimes(2);
  });

  it('still says so when the problem really has no seed', async () => {
    buildSeed.mockResolvedValueOnce(undefined);
    render(<ProblemArcadeDojoPage />);

    expect(await screen.findByText(/has no game Dojo yet/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
