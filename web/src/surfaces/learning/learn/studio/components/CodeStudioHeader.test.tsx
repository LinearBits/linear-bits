/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const studio = vi.hoisted(() => ({
  variants: [] as unknown[],
  active: 0,
  setActive: vi.fn(),
  phaseSeq: ['recall'],
  goToPhase: vi.fn(),
}));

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
  PanelHeaderAction: ({
    title,
    children,
    onClick,
  }: {
    title: string;
    children: React.ReactNode;
    onClick: () => void;
  }) => (
    <button tabIndex={0} type="button" aria-label={title} onClick={onClick}>
      {children}
    </button>
  ),
  PanelHeaderMenu: () => null,
}));
vi.mock('@/surfaces/learning/learn/problems/codeVariants', () => ({ HeaderLangTabs: () => null }));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => studio,
  useCodeStudioEditor: () => ({
    editorPrefs: { vim: false, wrap: false },
    setEditorPrefs: vi.fn(),
  }),
  useCodeStudioPhase: () => ({
    phase: 'recall',
    phaseSeq: studio.phaseSeq,
    goToPhase: studio.goToPhase,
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

afterEach(() => {
  cleanup();
  studio.variants = [];
  studio.phaseSeq = ['recall'];
  vi.clearAllMocks();
});

describe('CodeStudioToolbar problem Dojos', () => {
  it('cycles variants and lets keyboard users move between phases before committing', () => {
    studio.variants = [{}, {}, {}];
    studio.phaseSeq = ['reassemble', 'recall'];
    render(<CodeStudioToolbar />);
    fireEvent.click(screen.getByRole('button', { name: 'Previous solution variant' }));
    expect(studio.setActive).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Next solution variant' }));
    expect(studio.setActive).toHaveBeenCalledWith(1);
    const recall = screen.getByRole('button', { name: 'Go to Recall' });
    const structure = screen.getByRole('button', { name: 'Go to Structure' });
    fireEvent.keyDown(recall, { key: 'Home' });
    expect(document.activeElement).toBe(structure);
    expect(studio.goToPhase).not.toHaveBeenCalled();
    fireEvent.click(structure);
    expect(studio.goToPhase).toHaveBeenCalledWith('reassemble');
  });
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
