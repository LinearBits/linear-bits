/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { CommentLayer } from './CommentLayer';
import { setCommentPlacing } from './commentPlacement';

const addComment = vi.fn();

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({ screenToFlowPosition: (point: { x: number; y: number }) => point }),
}));
vi.mock('./CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ isCollaborating: true, role: 'host', addComment }),
}));

afterEach(() => {
  addComment.mockReset();
});

describe('CommentLayer', () => {
  it('keeps its own corner toggle when no toolbar hosts the Comment button', () => {
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <CommentLayer />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add a comment' }));
    expect(screen.getByRole('button', { name: /Place a comment/ })).toBeTruthy();
  });

  it('places a comment when the canvas toolbar turns placement on', () => {
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <CommentLayer toggleInToolbar />
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Add a comment' })).toBeNull();

    act(() => setCommentPlacing(runtime, true));
    fireEvent.keyDown(screen.getByRole('button', { name: /Place a comment/ }), { key: 'Enter' });
    expect(screen.queryByRole('button', { name: /Place a comment/ })).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Comment' }), {
      target: { value: 'Check the edge case' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(addComment).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      'Check the edge case',
    );
  });
});
