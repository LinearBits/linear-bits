/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { mindMapAtlasTab } from '../mindMapAtlasData';
import { MindMapPuzzleBoard } from './MindMapPuzzleBoard';

function StubVisual() {
  return <span data-testid="branch-visual" />;
}

describe('MindMapPuzzleBoard memory scenes', () => {
  afterEach(() => {
    cleanup();
  });

  it('mounts memory buttons inside the jigsaw content, outside recall toggles', () => {
    const mindMap = mindMapAtlasTab('arrays');
    const { container } = render(
      <MindMapPuzzleBoard
        mindMap={mindMap}
        recallMode
        revealedBranches={new Set(['sweep'])}
        onToggleBranch={() => {}}
        BranchVisual={StubVisual}
      />,
    );

    const memoryButtons = screen.getAllByRole('button', { name: /Open memory scene/i });
    expect(memoryButtons).toHaveLength(1);

    const recallToggle = screen.getByRole('button', {
      name: /Hide Sweep: Running state/,
    });
    expect(recallToggle.contains(memoryButtons[0]!)).toBe(false);

    const content = container.querySelector(
      '.mind-map-puzzle__piece--branch[data-slot="0"] .puzzle-piece__content',
    );
    expect(content?.contains(memoryButtons[0]!)).toBe(true);
    expect(content?.contains(recallToggle)).toBe(true);
  });

  it('hides memory buttons for ghost recall branches', () => {
    const mindMap = mindMapAtlasTab('arrays');
    render(
      <MindMapPuzzleBoard
        mindMap={mindMap}
        recallMode
        revealedBranches={new Set()}
        onToggleBranch={() => {}}
        BranchVisual={StubVisual}
      />,
    );

    expect(screen.queryByRole('button', { name: /Open memory scene/i })).toBeNull();
  });

  it('honors a scene deep link while keeping the unrevealed recall branch hidden', async () => {
    window.history.replaceState({}, '', '/learn/mind-maps/arrays?scene=mind:arrays:sweep');
    try {
      render(
        <MindMapPuzzleBoard
          mindMap={mindMapAtlasTab('arrays')}
          recallMode
          revealedBranches={new Set()}
          BranchVisual={StubVisual}
        />,
      );

      expect(await screen.findByRole('dialog', {}, { timeout: 1000 })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Open memory scene/i })).toBeNull();
    } finally {
      window.history.replaceState({}, '', '/learn/mind-maps/arrays');
    }
  });

  it('does not toggle recall when opening a memory scene', async () => {
    const onToggleBranch = vi.fn();
    const mindMap = mindMapAtlasTab('arrays');
    render(
      <MindMapPuzzleBoard
        mindMap={mindMap}
        recallMode
        revealedBranches={new Set(['sweep'])}
        onToggleBranch={onToggleBranch}
        BranchVisual={StubVisual}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Open memory scene/i }));
    expect(onToggleBranch).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('shows a memory button for every study-mode branch', () => {
    const mindMap = mindMapAtlasTab('arrays');
    render(<MindMapPuzzleBoard mindMap={mindMap} BranchVisual={StubVisual} />);

    expect(screen.getAllByRole('button', { name: /Open memory scene/i })).toHaveLength(4);
  });
});
