/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { CheatPanelBody } from './CheatPanelBody';

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  useCanvasActionsOptional: vi.fn(),
  useCanvasStatic: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return {
    ...actual,
    useCanvasActionsOptional: mocks.useCanvasActionsOptional,
    useCanvasStatic: mocks.useCanvasStatic,
  };
});

function renderPanel() {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      id: 'pattern-probe-cheat',
      kind: 'problem',
      title: 'Pattern Probe',
      tags: ['dfs', 'two-pointers'],
      difficulty: 'Medium',
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'graphs',
    },
  });
  mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

  render(<CheatPanelBody />);
}

describe('CheatPanelBody lesson action', () => {
  it('opens the selected cheat-sheet pattern lesson', () => {
    mocks.openPatternLesson.mockClear();
    renderPanel();

    fireEvent.click(screen.getAllByRole('button', { name: /lesson/i })[0]!);

    expect(mocks.openPatternLesson).toHaveBeenCalledWith('dfs');
  });
});
