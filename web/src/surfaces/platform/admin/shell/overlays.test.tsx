/**
 * @vitest-environment happy-dom
 */
import { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, Dialog, Popover, Sheet } from './overlays';

afterEach(() => cleanup());

function StackedOverlays() {
  const [sheetOpen, setSheetOpen] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(true);
  return (
    <>
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Edit record">
        <button tabIndex={0} type="button">
          Sheet field
        </button>
      </Sheet>
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="Command palette">
        <button tabIndex={0} type="button">
          Dialog field
        </button>
      </Dialog>
    </>
  );
}

function MenuPopover() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        More actions
      </button>
      <button tabIndex={0} type="button">
        Outside target
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        label="User actions"
        role="menu"
      >
        <button tabIndex={0} type="button" role="menuitem">
          Edit user
        </button>
        <button tabIndex={0} type="button" role="menuitem">
          Suspend user
        </button>
      </Popover>
    </>
  );
}

function DialogPopover() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [secondChecked, setSecondChecked] = useState(false);
  return (
    <>
      <button tabIndex={0} ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Choose columns
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        label="Visible columns"
      >
        <label>
          <input type="checkbox" defaultChecked /> Name
        </label>
        <label>
          <input
            type="checkbox"
            checked={secondChecked}
            onChange={(event) => setSecondChecked(event.target.checked)}
          />{' '}
          Status
        </label>
      </Popover>
    </>
  );
}

describe('admin overlays', () => {
  it('labels a menu popover and moves initial focus to its first menu item', async () => {
    render(<MenuPopover />);

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));

    const menu = screen.getByRole('menu', { name: 'User actions' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Edit user', 'Suspend user']);
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
  });

  it('moves keyboard focus into a dialog popover without resetting it on updates', async () => {
    render(<DialogPopover />);

    fireEvent.click(screen.getByRole('button', { name: 'Choose columns' }));
    const dialog = screen.getByRole('dialog', { name: 'Visible columns' });
    const checkboxes = within(dialog).getAllByRole('checkbox');
    await waitFor(() => expect(document.activeElement).toBe(checkboxes[0]));

    checkboxes[1]!.focus();
    fireEvent.click(checkboxes[1]!);
    expect(document.activeElement).toBe(checkboxes[1]);
  });

  it('closes a menu popover on Escape and restores focus to its trigger', async () => {
    render(<MenuPopover />);
    const trigger = screen.getByRole('button', { name: 'More actions' });
    trigger.focus();
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Edit user' })),
    );

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('menu', { name: 'User actions' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('closes a menu popover on an outside pointer press', () => {
    render(<MenuPopover />);
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menu', { name: 'User actions' })).toBeTruthy();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside target' }));

    expect(screen.queryByRole('menu', { name: 'User actions' })).toBeNull();
  });

  // Every `useEscape` listener sits on window in the capture phase, so
  // `stopPropagation` between them stops nothing: one press used to close the
  // palette and the sheet under it, discarding a half-filled form.
  it('unwinds one overlay per Escape', () => {
    render(<StackedOverlays />);
    expect(screen.getByRole('dialog', { name: 'Edit record' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Edit record' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Edit record' })).toBeNull();
  });

  it('routes every dismiss path of a sheet through the caller guard', () => {
    const onClose = vi.fn();
    const confirmDismiss = vi.fn(() => false);
    render(
      <Sheet open onClose={onClose} title="New plan" confirmDismiss={confirmDismiss}>
        <button tabIndex={0} type="button">
          Plan name
        </button>
      </Sheet>,
    );

    fireEvent.pointerDown(document.querySelector('.admin-sheet-scrim')!);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close New plan' }));

    expect(confirmDismiss).toHaveBeenCalledTimes(3);
    expect(onClose).not.toHaveBeenCalled();

    confirmDismiss.mockReturnValue(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps a typed confirm locked until the text matches', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onClose={() => undefined}
        title="Delete 3 users?"
        description="This cannot be undone."
        confirmLabel="Delete 3"
        confirmText="delete 3"
        destructive
        onConfirm={onConfirm}
      />,
    );
    const button = screen.getByRole('button', { name: 'Delete 3' }) as HTMLButtonElement;
    const field = screen.getByLabelText('Type delete 3 to confirm');
    fireEvent.change(field, { target: { value: 'delete' } });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'delete 3 ' } });
    fireEvent.click(button);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it('announces a rejected confirm instead of only stopping the spinner', async () => {
    render(
      <ConfirmDialog
        open
        onClose={() => undefined}
        title="Delete record"
        description="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => Promise.reject(new Error('violates foreign key constraint'))}
      />,
    );

    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Delete record' })).getByRole('button', {
        name: 'Delete',
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('violates foreign key constraint'),
    );
  });

  it('announces a synchronously thrown confirm and restores the action', async () => {
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        onClose={onClose}
        title="Delete record"
        description="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          throw new Error('delete failed before the request started');
        }}
      />,
    );

    const confirm = within(screen.getByRole('dialog', { name: 'Delete record' })).getByRole(
      'button',
      { name: 'Delete' },
    );
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'delete failed before the request started',
      ),
    );
    expect(confirm.hasAttribute('disabled')).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  // A confirm dialog is `max-w-md`, so a one-line header clipped both halves of
  // what the operator is confirming: the title names the record, the
  // description names the consequence.
  it('wraps a dialog header instead of clipping the consequence', () => {
    const description =
      'Refunds $49.00 to the customer’s original payment method. Reason: Duplicate charge. ' +
      'Note: support ticket 4821. Stripe emails them a receipt. This cannot be undone.';
    render(
      <ConfirmDialog
        open
        onClose={() => undefined}
        title="Issue this refund for billing.operations.lead@example.com?"
        description={description}
        confirmLabel="Refund"
        onConfirm={() => undefined}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const heading = within(dialog).getByRole('heading', { level: 2 });
    expect(heading.className).not.toContain('truncate');
    expect(heading.className).toContain('break-words');

    const body = within(dialog).getByText(description);
    expect(body.className).not.toContain('truncate');
    expect(body.className).toContain('break-words');
  });

  // The title names WHICH action is being confirmed; only the description names
  // what it costs, and a screen reader never reached it.
  it('describes a confirm dialog with its consequence, not just its title', () => {
    render(
      <ConfirmDialog
        open
        onClose={() => undefined}
        title="Anonymize this account?"
        description="Erases the learner's name, email and submissions. This cannot be undone."
        confirmLabel="Anonymize"
        destructive
        onConfirm={() => undefined}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe(
      "Erases the learner's name, email and submissions. This cannot be undone.",
    );
  });

  it('leaves aria-describedby off an overlay that has no description', () => {
    render(
      <Dialog open onClose={() => undefined} title="Command palette">
        <button tabIndex={0} type="button">
          Dialog field
        </button>
      </Dialog>,
    );

    expect(screen.getByRole('dialog').getAttribute('aria-describedby')).toBeNull();
  });

  it('keeps a sheet header on one line over a long record label', () => {
    render(
      <Sheet
        open
        onClose={() => undefined}
        title="Edit row"
        description="learner_daily_progress_rollup"
      >
        <button tabIndex={0} type="button">
          Row field
        </button>
      </Sheet>,
    );

    const sheet = screen.getByRole('dialog', { name: 'Edit row' });
    expect(within(sheet).getByRole('heading', { level: 2 }).className).toContain('truncate');
    expect(within(sheet).getByText('learner_daily_progress_rollup').className).toContain(
      'truncate',
    );
  });

  it('ignores repeated dismiss attempts while an async confirmDismiss is pending', async () => {
    let resolveConfirm!: (accepted: boolean) => void;
    const confirmDismiss = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveConfirm = resolve;
        }),
    );
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Unsaved form" confirmDismiss={confirmDismiss}>
        <button type="button" tabIndex={0}>
          Field
        </button>
      </Dialog>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(confirmDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    resolveConfirm(true);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
