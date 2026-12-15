/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommentPopover from './CommentPopover';
import type { Block } from './types';

afterEach(cleanup);

const block: Block = {
  id: 'p1',
  type: 'paragraph',
  content: 'text',
  props: {
    comments: [
      { id: 'a', text: 'first', user: 'Anonymous', timestamp: 0 },
      { id: 'b', text: 'second', user: 'Anonymous', timestamp: 0 },
    ],
  },
};

function open(readOnly = false) {
  const onClose = vi.fn();
  const onUpdate = vi.fn();
  render(
    <CommentPopover
      block={block}
      position={{ top: 0, left: 0 }}
      onClose={onClose}
      onUpdate={onUpdate}
      readOnly={readOnly}
    />,
  );
  return { onClose, onUpdate };
}

describe('CommentPopover', () => {
  it('is a labelled non-modal dialog that hands focus back only when closed from inside', () => {
    const { onClose } = open();
    const dialog = screen.getByRole('dialog', { name: 'Comments' });
    expect(dialog.getAttribute('aria-modal')).toBe('false');

    fireEvent.pointerDown(screen.getByLabelText('Add a comment'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText('Add a comment'), { key: 'Escape' });
    expect(onClose).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Close comments' }));
    expect(onClose).toHaveBeenLastCalledWith(true);

    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenLastCalledWith(false);
  });

  it('deletes a comment', () => {
    const { onUpdate } = open();
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete comment' })[0]!);
    expect(onUpdate).toHaveBeenCalledWith({
      props: { comments: [expect.objectContaining({ id: 'b' })] },
    });
  });

  it('read-only shows the comments without a composer or delete buttons', () => {
    open(true);
    expect(screen.getByText('first')).toBeTruthy();
    expect(screen.queryByLabelText('Add a comment')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete comment' })).toBeNull();
  });
});
