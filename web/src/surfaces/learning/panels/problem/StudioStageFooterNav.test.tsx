/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { setStudioSpineApi } from '@/store/study/studioSpineStore';
import { StudioStageAdjacentFooter, StudioStageAdjacentNav } from './StudioStageFooterNav';

const onSelect = vi.fn();
const { openGame, mocks } = vi.hoisted(() => ({
  openGame: vi.fn(),
  mocks: { canPlay: false, gameKind: 'arcade' as 'arcade' | 'forge' },
}));

vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojoContext', () => ({
  useProblemRecallDojo: () => ({
    game: {
      canPlay: mocks.canPlay,
      openGame,
      kind: mocks.gameKind,
    },
  }),
}));

describe('StudioStageFooterNav', () => {
  afterEach(() => {
    cleanup();
    onSelect.mockClear();
    openGame.mockClear();
    mocks.canPlay = false;
    mocks.gameKind = 'arcade';
    setStudioSpineApi(null);
  });

  it('on Run, omits Previous→Understand and opens Game Dojo via Next', () => {
    mocks.canPlay = true;
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run']),
      activeNodeId: 'run',
      completedNodeIds: new Set(),
      onSelect,
    });

    render(<StudioStageAdjacentNav />);
    expect(screen.queryByRole('button', { name: 'Previous: Understand' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Game Dojo' }));
    expect(openGame).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('adjacent footer omits itself when there are no neighbors and no Game Dojo', () => {
    setStudioSpineApi({
      presentNodeIds: new Set(['overview']),
      activeNodeId: 'overview',
      completedNodeIds: new Set(),
      onSelect,
    });

    const { container } = render(<StudioStageAdjacentFooter />);
    expect(container.querySelector('.studio-stage-footer')).toBeNull();
  });

  it('adjacent footer opens Game Dojo on Run', () => {
    mocks.canPlay = true;
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run']),
      activeNodeId: 'run',
      completedNodeIds: new Set(),
      onSelect,
    });

    const { container } = render(<StudioStageAdjacentFooter />);
    expect(container.querySelector('.studio-stage-footer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Game Dojo' }));
    expect(openGame).toHaveBeenCalled();
  });
});
