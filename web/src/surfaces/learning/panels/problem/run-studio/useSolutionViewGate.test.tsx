// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { ReferencePeek } from './ReferencePeek';
import { gatedReveals } from './useSolutionViewGate';

const mocks = vi.hoisted(() => ({
  auth: { userId: 'learner-1', isAnonymous: false } as {
    userId: string | null;
    isAnonymous: boolean;
  },
  platformFetchResult: vi.fn(),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/platform/api/platformClient', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  platformFetchResult: mocks.platformFetchResult,
}));
vi.mock('@/components/code/HighlightedCode', () => ({
  HighlightedCode: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

function renderPeek(itemId: string) {
  return render(
    <ReferencePeek
      item={{ id: itemId, pluginId: 'two-sum' }}
      reference="return seen[target - x]"
      methodLabel="Hash map"
      alternativeMethodSelected={false}
      primaryMethodSource={null}
      lang="go"
      tab="reference"
      setTab={vi.fn()}
      diff={null}
      ignoreSpaces
      setIgnoreSpaces={vi.fn()}
      ignoreNewlines
      setIgnoreNewlines={vi.fn()}
      onClose={vi.fn()}
    />,
  );
}

beforeEach(() => {
  mocks.auth = { userId: 'learner-1', isAnonymous: false };
  mocks.platformFetchResult.mockReset();
  publishAccountSession({ id: 'learner-1', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
});

describe('reference reveal for a signed-in learner', () => {
  it('says a later pass will be assisted, then records the view before showing the code', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { problemId: 'two-sum', solutions: [], recorded: true },
    });
    renderPeek('arrays-two-sum');

    expect(
      screen.getByText(/marks your next passing run on this problem as assisted/),
    ).toBeTruthy();
    expect(screen.queryByText('return seen[target - x]')).toBeNull();
    expect(mocks.platformFetchResult).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Show reference' }));
    await screen.findByText('return seen[target - x]');
    expect(mocks.platformFetchResult).toHaveBeenCalledWith(
      '/api/content/problems/two-sum/solutions?itemId=arrays-two-sum',
      expect.objectContaining({ cache: 'no-store' }),
    );
  });

  it('keeps the code hidden when the view cannot be recorded', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'solution views unavailable',
    });
    renderPeek('arrays-two-sum-503');

    fireEvent.click(screen.getByRole('button', { name: 'Show reference' }));
    await waitFor(
      () => expect(screen.getByRole('alert').textContent).toContain('could not be opened'),
      { timeout: 10_000 },
    );
    expect(screen.queryByText('return seen[target - x]')).toBeNull();
  }, 15_000);

  it('shows a guest the reference with nothing to record', () => {
    mocks.auth = { userId: null, isAnonymous: true };
    renderPeek('arrays-two-sum-guest');

    expect(screen.getByText('return seen[target - x]')).toBeTruthy();
    expect(mocks.platformFetchResult).not.toHaveBeenCalled();
  });
});

describe('gatedReveals', () => {
  const diff = { rows: [] };
  const decorations = new Map([[3, 'cm-diff-changed']]);

  it('holds the ghost, type-along and diff highlights until the view is recorded', () => {
    expect(gatedReveals(true, { ghost: true, typeAlong: false, diff, decorations })).toEqual({
      ghost: false,
      typeAlong: false,
      diff: null,
      asking: true,
    });
  });

  it('keeps a debug-line highlight that owes nothing to the reference', () => {
    expect(gatedReveals(true, { ghost: false, typeAlong: false, diff: null, decorations })).toEqual(
      { ghost: false, typeAlong: false, diff: null, decorations, asking: false },
    );
  });

  it('passes every reveal through once nothing is pending', () => {
    expect(gatedReveals(false, { ghost: true, typeAlong: true, diff, decorations })).toEqual({
      ghost: true,
      typeAlong: true,
      diff,
      decorations,
      asking: false,
    });
  });
});
