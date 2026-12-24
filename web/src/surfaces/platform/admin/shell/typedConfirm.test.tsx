/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './overlays';

afterEach(cleanup);

const field = () => screen.getByRole<HTMLInputElement>('textbox');
const action = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Delete' });
const type = (value: string) => fireEvent.change(field(), { target: { value } });

function setup(confirmText: string | undefined, title = 'Delete it?') {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  const dialog = (text: string | undefined, open = true, heading = title, about = 'Gone.') => (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={heading}
      description={about}
      confirmLabel="Delete"
      confirmText={text}
      destructive
      onConfirm={onConfirm}
    />
  );
  const view = render(dialog(confirmText));
  return {
    onConfirm,
    onClose,
    show: (...args: Parameters<typeof dialog>) => view.rerender(dialog(...args)),
  };
}

describe('the admin typed confirmation', () => {
  it.each([
    ['empty', ''],
    ['whitespace', ' \t\u00a0 '],
    ['invisible', '\u200b\u200f'],
    ['missing', undefined],
  ])('still asks for typing when the name is %s', async (_case, name) => {
    const { onConfirm } = setup(name);
    for (const blank of ['', '   ', '\u200b']) {
      type(blank);
      expect(action().disabled).toBe(true);
      fireEvent.click(action());
      const form = field().closest('form');
      if (form) fireEvent.submit(form);
    }
    expect(onConfirm).not.toHaveBeenCalled();
    type('confirm');
    fireEvent.click(action());
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it('starts over when reopened or when the target changes, even with the same phrase', () => {
    const { onConfirm, show } = setup('delete');
    type('delete');
    expect(action().disabled).toBe(false);
    show('delete', false);
    show('delete');
    expect(field().value).toBe('');
    type('delete');
    show('delete', true, 'Delete it?', 'Row 2 goes.');
    expect(action().disabled).toBe(true);
    fireEvent.click(action());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancels by button and Escape without confirming', () => {
    const { onConfirm, onClose } = setup('Acme');
    type('Acme');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms on Enter only once the text matches, and only once', async () => {
    const { onConfirm } = setup('Acme');
    type('acme');
    fireEvent.submit(field().form!);
    expect(onConfirm).not.toHaveBeenCalled();
    type('Acme');
    fireEvent.submit(field().form!);
    fireEvent.submit(field().form!);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it('focuses the box on opening and gives focus back on closing', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button tabIndex={0} type="button" onClick={() => setOpen(true)}>
            Start
          </button>
          <ConfirmDialog
            open={open}
            onClose={() => setOpen(false)}
            title="Delete it?"
            description="Gone."
            confirmText="Acme"
            onConfirm={() => undefined}
          />
        </>
      );
    }
    render(<Host />);
    const start = screen.getByRole('button', { name: 'Start' });
    start.focus();
    fireEvent.click(start);
    await waitFor(() => expect(document.activeElement).toBe(field()));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(start));
  });
});
