// @vitest-environment happy-dom

import { StrictMode, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextConfirmDialog } from './SectionedDialog';

afterEach(cleanup);

function setup(confirmString: string, title = 'Archive?') {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  const dialog = (name: string, open = true, heading = title) => (
    <TextConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      title={heading}
      confirmString={name}
      confirmLabel="Archive"
    />
  );
  const view = render(dialog(confirmString));
  return {
    onConfirm,
    onClose,
    show: (...args: Parameters<typeof dialog>) => view.rerender(dialog(...args)),
  };
}
const field = () => screen.getByRole<HTMLInputElement>('textbox');
const confirmButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Archive' });
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const enter = () => fireEvent.submit(field().form!);

describe('TextConfirmDialog', () => {
  it.each([
    ['empty', ''],
    ['whitespace', ' \t\u00a0 '],
    ['invisible', '\u200b\u200f'],
    ['missing', undefined as unknown as string],
  ])('still asks for typing when the name is %s', (_case, name) => {
    const { onConfirm } = setup(name);
    for (const blank of ['', '   ', '\u200b']) {
      type(blank);
      expect(confirmButton().disabled).toBe(true);
      enter();
      fireEvent.click(confirmButton());
    }
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Type confirm to confirm.')).toBe(field());
    type('confirm');
    enter();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('takes a name as it reads: extra spaces and invisible marks need no typing', () => {
    const { onConfirm } = setup(' Mona\u200f  Adel\n');
    type('mona adel');
    enter();
    expect(onConfirm).not.toHaveBeenCalled();
    type('Mona Adel');
    enter();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('starts over when reopened', () => {
    const { onConfirm, show } = setup('Acme');
    type('Acme');
    expect(confirmButton().disabled).toBe(false);
    show('Acme', false);
    show('Acme');
    expect(field().value).toBe('');
    enter();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('starts over when the target changes while open, even to one with the same phrase', () => {
    const { onConfirm, show } = setup('Acme');
    type('Acme');
    show('Beta');
    expect(field().value).toBe('');
    type('Acme');
    expect(confirmButton().disabled).toBe(true);
    show('delete', true, 'Delete row 1?');
    type('delete');
    show('delete', true, 'Delete row 2?');
    expect(confirmButton().disabled).toBe(true);
    enter();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancels by button and Escape without confirming', () => {
    const { onConfirm, onClose } = setup('Acme');
    type('Acme');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('focuses the box on opening and gives focus back on closing', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button tabIndex={0} type="button" onClick={() => setOpen(true)}>
            Start
          </button>
          <TextConfirmDialog
            open={open}
            onClose={() => setOpen(false)}
            onConfirm={() => undefined}
            title="Archive?"
            confirmString="Acme"
          />
        </>
      );
    }
    render(
      <StrictMode>
        <Host />
      </StrictMode>,
    );
    const start = screen.getByRole('button', { name: 'Start' });
    start.focus();
    fireEvent.click(start);
    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await vi.waitFor(() => expect(document.activeElement).toBe(start));
  });
});
