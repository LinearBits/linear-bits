/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@/surfaces/collaboration/canvas', () => ({
  nodeIconGlyph: 'icon',
  useCanvasStatic: () => ({
    item: {
      id: 'two-sum',
      pluginId: 'two-sum',
      title: 'Two Sum',
      difficulty: 'Easy',
      tags: ['two-pointers'],
    },
  }),
  PanelHeaderAction: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <button tabIndex={0} type="button" aria-label={title}>
      {children}
    </button>
  ),
  PanelHeaderMenu: () => null,
}));
vi.mock('@/surfaces/learning/learn/problems/codeVariants', () => ({ HeaderLangTabs: () => null }));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({ variants: [], active: 0, setActive: vi.fn() }),
  useCodeStudioEditor: () => ({
    editorPrefs: { vim: false, wrap: false },
    setEditorPrefs: vi.fn(),
  }),
  useCodeStudioPhase: () => ({
    phase: 'recall',
    phaseSeq: ['recall'],
    goToPhase: vi.fn(),
    advance: vi.fn(),
    nextLabel: 'Recall',
    hasReassemble: false,
    resetReassemble: vi.fn(),
    phaseLocked: false,
  }),
}));
const recallDojo = vi.hoisted(() => ({
  game: { hasGame: true } as { hasGame: boolean },
}));
vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojoContext', () => ({
  useProblemRecallDojo: () => recallDojo,
}));
vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojo', () => ({
  // The real chip renders null when the problem has no game; the mock mirrors
  // that gate so the toolbar's availability logic is what gets exercised.
  ProblemGameDojoChip: () =>
    recallDojo.game.hasGame ? (
      <button tabIndex={0} type="button">
        Game Dojo
      </button>
    ) : null,
}));
import { CodeStudioToolbar } from './CodeStudioHeader';

afterEach(cleanup);

describe('CodeStudioToolbar problem Dojos', () => {
  it('offers the hands-on Game Dojo without the retired quiz', () => {
    render(<CodeStudioToolbar />);
    expect(screen.getByRole('button', { name: 'Game Dojo' })).toBeTruthy();
    expect(screen.queryByText(/quiz/i)).toBeNull();
  });

  it('hides dojo tools when the problem has no hands-on game', () => {
    recallDojo.game = { hasGame: false };
    try {
      render(<CodeStudioToolbar />);
      expect(screen.queryByRole('button', { name: 'Game Dojo' })).toBeNull();
    } finally {
      recallDojo.game = { hasGame: true };
    }
  });
});
