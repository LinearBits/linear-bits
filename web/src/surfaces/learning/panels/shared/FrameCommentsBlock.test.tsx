/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FrameCommentsBlock } from './FrameCommentsBlock';

const mocks = vi.hoisted(() => ({
  index: 2,
  canComment: true,
  addComment: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/canvas/CanvasContext', () => ({
  useCanvasStatic: () => ({ plugin: { meta: { id: 'two-sum' } } }),
  useCanvasFrame: () => ({ player: { index: mocks.index, total: 20 } }),
}));

vi.mock('@/surfaces/collaboration/collab/useFrameComments', () => ({
  useFrameComments: () => ({
    comments: [],
    mode: 'shared',
    canComment: mocks.canComment,
    addComment: mocks.addComment,
  }),
}));

afterEach(() => {
  cleanup();
  mocks.index = 2;
  mocks.canComment = true;
  mocks.addComment.mockReset();
});

function openBox() {
  fireEvent.click(screen.getByRole('button', { name: /Comment on this frame/ }));
  return screen.getByRole('textbox', { name: 'Frame comment' }) as HTMLInputElement;
}

describe('FrameCommentsBlock', () => {
  it('pins a note to the frame on screen when typing began, not when it is sent', () => {
    const { rerender } = render(<FrameCommentsBlock />);
    const input = openBox();
    fireEvent.change(input, { target: { value: 'L moves here' } });
    // Playback carries on while the learner types.
    mocks.index = 9;
    rerender(<FrameCommentsBlock />);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mocks.addComment).toHaveBeenCalledWith({ frameIndex: 2, body: 'L moves here' });
  });

  it('starts the next note on the frame then showing', () => {
    const { rerender } = render(<FrameCommentsBlock />);
    const input = openBox();
    fireEvent.change(input, { target: { value: 'first' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    mocks.index = 5;
    rerender(<FrameCommentsBlock />);
    fireEvent.change(input, { target: { value: 'second' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mocks.addComment).toHaveBeenLastCalledWith({ frameIndex: 5, body: 'second' });
  });

  it('says a read-only seat cannot comment instead of swallowing the note', () => {
    mocks.canComment = false;
    render(<FrameCommentsBlock />);
    const input = openBox();
    expect(input.disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: /Add note to frame/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText('View only — comments are off for your seat')).toBeTruthy();
  });
});
