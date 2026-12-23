/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatSecs } from '@linearbits/code-puzzle/assemble/gameShared';
import { maybeWriteRushBest } from '@/store/practice/assembleBest';
import { RushMode } from './RushMode';

const content = vi.hoisted(() => ({
  active: 0,
  code: { lang: 'python', file: 'solution.py', text: 'a\nb' },
  reference: 'a\nb',
}));
const personalization = vi.hoisted(() => ({
  canSave: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(),
}));
const auth = vi.hoisted(() => ({ userId: 'learner-1' as string | null }));
const orderBoard = vi.hoisted(() => ({
  onSolved: null as (() => void) | null,
}));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth,
}));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => content,
  useCodeStudioPhase: () => ({
    pieces: [
      { id: 'p1', code: 'a' },
      { id: 'p2', code: 'b' },
    ],
  }),
}));
vi.mock('@/surfaces/collaboration/canvas', () => ({
  Btn: ({ children }: { children: ReactNode }) => (
    <button tabIndex={0} type="button">
      {children}
    </button>
  ),
  Meter: () => null,
  useCanvasStatic: () => ({ item: { id: 'rush-item' } }),
}));
vi.mock('@linearbits/code-puzzle/assemble/gameUi', () => ({
  GameHud: ({ left, center }: { left: ReactNode; center: ReactNode }) => (
    <div>
      {left}
      {center}
    </div>
  ),
  HudChip: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock('@/surfaces/career/interview/useSharedTick', () => ({ useSharedTick: () => undefined }));
vi.mock('./shared', () => ({
  AssembleCode: () => null,
  OrderBoard: ({ onSolved }: { onSolved: () => void }) => {
    orderBoard.onSolved = onSolved;
    return (
      <button tabIndex={0} type="button" onClick={() => onSolved()}>
        Solve
      </button>
    );
  },
  SolvedBanner: () => null,
}));

describe('RushMode best time', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    auth.userId = 'learner-1';
    personalization.needsSignIn = false;
    personalization.pending = false;
    personalization.planUnresolved = false;
    personalization.requireAccount.mockClear();
  });

  it('reads the best kept for this solution, not for its list position', () => {
    // A best another language left under list index 0.
    maybeWriteRushBest('learner-1', 'rush-item', 0, 5);
    maybeWriteRushBest('learner-1', 'rush-item', 'python:solution.py', 12);
    render(<RushMode />);
    expect(screen.getByText(`best ${formatSecs(12_000)}`)).toBeTruthy();
    expect(screen.queryByText(`best ${formatSecs(5_000)}`)).toBeNull();
  });

  it('offers free sign-in to a guest who sets a visit-only best time', () => {
    auth.userId = null;
    personalization.needsSignIn = true;
    render(<RushMode />);
    fireEvent.click(screen.getByRole('button', { name: 'Solve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free to save' }));
    expect(personalization.requireAccount).toHaveBeenCalledTimes(1);
  });
});
