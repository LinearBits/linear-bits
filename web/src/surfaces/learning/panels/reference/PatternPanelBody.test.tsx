/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { PatternPanelBody } from './PatternPanelBody';

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  useCanvasActionsOptional: vi.fn(),
  useCanvasStatic: vi.fn(),
  useReferenceGating: vi.fn(() => ({ hideHints: false, hideSolutions: false })),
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

// The Similar section navigates through the workspace, exactly as the learning
// path panel does; the provider lives above the studio, not inside the panel.
vi.mock('@/store/workspace', async () => {
  const actual = await vi.importActual<typeof import('@/store/workspace')>('@/store/workspace');
  return { ...actual, useWorkspaceNavigation: () => ({ openProblem: vi.fn() }) };
});

vi.mock('@/surfaces/learning/learn/studio/visibility/useInterviewVisibility', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/learn/studio/visibility/useInterviewVisibility')
  >('@/surfaces/learning/learn/studio/visibility/useInterviewVisibility');
  return { ...actual, useReferenceGating: mocks.useReferenceGating };
});

afterEach(() => {
  cleanup();
  mocks.useReferenceGating.mockReturnValue({ hideHints: false, hideSolutions: false });
});

function renderPanel() {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      id: 'pattern-probe',
      kind: 'problem',
      title: 'Pattern Probe',
      tags: ['bfs', 'binary-search'],
      difficulty: 'Medium',
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'graphs',
    },
  });
  mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

  render(<PatternPanelBody />);
}

describe('PatternPanelBody pattern action', () => {
  it('opens the selected pattern lesson', () => {
    mocks.openPatternLesson.mockClear();
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Open lesson: Breadth-first search' }));

    expect(mocks.openPatternLesson).toHaveBeenCalledWith('bfs');
  });
});

describe('PatternPanelBody sub-tabs', () => {
  it('offers the editorial and similar-problem sections', () => {
    renderPanel();

    for (const label of ['Pattern', 'Editorial', 'Similar', 'Cheat sheet', 'Hints']) {
      expect(screen.getByRole('tab', { name: label })).toBeTruthy();
    }
    expect(screen.queryByRole('tab', { name: 'Companies' })).toBeNull();
  });

  it('switches to the similar-problems section', () => {
    renderPanel();

    fireEvent.click(screen.getByRole('tab', { name: 'Similar' }));

    expect(screen.getByText('No related problems yet')).toBeTruthy();
  });

  it('hides the editorial with solutions but keeps similar problems available', () => {
    // The editorial names the optimal approach, so it is a solution spoiler;
    // a list of related problems is navigation and stays open in interview mode.
    mocks.useReferenceGating.mockReturnValue({ hideHints: false, hideSolutions: true });
    renderPanel();

    expect(screen.queryByRole('tab', { name: 'Editorial' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Cheat sheet' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Similar' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Companies' })).toBeNull();
  });
});
