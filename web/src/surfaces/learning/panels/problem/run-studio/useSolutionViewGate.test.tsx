// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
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
  it('shows a signed-in learner the reference immediately with no consent gate', () => {
    renderPeek('arrays-two-sum');

    expect(
      screen.queryByText(/marks your next passing run on this problem as assisted/),
    ).toBeNull();
    expect(screen.getByText('return seen[target - x]')).toBeTruthy();
    expect(mocks.platformFetchResult).not.toHaveBeenCalled();
  });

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
