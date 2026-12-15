/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  act(() => setCommentPlacing(false));
  addComment.mockReset();
});

describe('CommentLayer', () => {
  it('keeps its own corner toggle when no toolbar hosts the Comment button', () => {
    render(<CommentLayer />);
    fireEvent.click(screen.getByRole('button', { name: 'Add a comment' }));
    expect(screen.getByRole('button', { name: /Place a comment/ })).toBeTruthy();
  });

  it('places a comment when the canvas toolbar turns placement on', () => {
    render(<CommentLayer toggleInToolbar />);
    expect(screen.queryByRole('button', { name: 'Add a comment' })).toBeNull();

    act(() => setCommentPlacing(true));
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
