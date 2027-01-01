/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { useRef, useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, Sheet, SheetCancel } from './Sheet';

afterEach(cleanup);

const base = {
  open: true,
  title: 'Cancel draft?',
  body: 'The draft journal is discarded.',
  confirmLabel: 'Cancel draft',
  onConfirm: () => undefined,
  onClose: () => undefined,
};

describe('ConfirmDialog', () => {
  it('announces the consequences together with the confirmation title', () => {
    const { getByRole } = render(<ConfirmDialog {...base} />);
    const prompt = getByRole('alertdialog', { name: base.title });
    const body = prompt.getAttribute('aria-describedby');
    expect(body && document.getElementById(body)?.textContent).toBe(base.body);
  });

  it('keeps its defaults: a danger confirm and an English Cancel', () => {
    const { getByRole } = render(<ConfirmDialog {...base} />);
    expect(getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(getByRole('button', { name: 'Cancel draft' }).className).toContain('shared-btn--danger');
    expect(getByRole('alertdialog').hasAttribute('dir')).toBe(false);
  });

  it('takes a cancel label, a primary tone, and a direction', () => {
    const { getByRole, queryByRole } = render(
      <ConfirmDialog {...base} cancelLabel="Keep draft" tone="primary" dir="rtl" />,
    );
    expect(queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(getByRole('button', { name: 'Keep draft' })).toBeTruthy();
    expect(getByRole('button', { name: 'Cancel draft' }).className).toContain(
      'shared-btn--primary',
    );
    expect(getByRole('alertdialog').getAttribute('dir')).toBe('rtl');
  });

  it('keeps the busy confirm button focused and ignores a second confirm', () => {
    const onConfirm = vi.fn();
    const { getByRole, rerender } = render(<ConfirmDialog {...base} onConfirm={onConfirm} />);
    const confirm = getByRole('button', { name: 'Cancel draft' }) as HTMLButtonElement;
    confirm.focus();
    rerender(<ConfirmDialog {...base} onConfirm={onConfirm} busy busyLabel="Annulation…" />);
    expect(confirm.textContent).toContain('Annulation…');
    expect(confirm.disabled).toBe(false);
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(confirm);
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
    expect((getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

function DeleteRow({ kind }: { readonly kind: 'confirm' | 'sheet' }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const close = () => {
    setDeleted(true);
    setOpen(false);
  };
  return (
    <div>
      <h2 ref={headingRef} tabIndex={-1}>
        Invoices
      </h2>
      {!deleted && (
        <button tabIndex={0} type="button" onClick={() => setOpen(true)}>
          Delete INV-1
        </button>
      )}
      {kind === 'confirm' ? (
        <ConfirmDialog
          {...base}
          open={open}
          title="Delete INV-1?"
          confirmLabel="Delete invoice"
          restoreFocusTo={headingRef}
          onConfirm={close}
          onClose={() => setOpen(false)}
        />
      ) : (
        <Sheet
          open={open}
          title="INV-1"
          restoreFocusTo={headingRef}
          onClose={() => setOpen(false)}
          footer={
            <button tabIndex={0} type="button" onClick={close}>
              Delete invoice
            </button>
          }
        >
          Body
        </Sheet>
      )}
    </div>
  );
}

describe('restoreFocusTo', () => {
  it.each(['confirm', 'sheet'] as const)(
    'sends focus to the fallback when the %s trigger is removed',
    (kind) => {
      const { getByRole } = render(<DeleteRow kind={kind} />);
      const opener = getByRole('button', { name: 'Delete INV-1' });
      opener.focus();
      fireEvent.click(opener);
      fireEvent.click(getByRole('button', { name: 'Delete invoice' }));
      expect(document.activeElement).toBe(getByRole('heading', { name: 'Invoices' }));
    },
  );
});

describe('Sheet density', () => {
  it('only supplies a description when the sheet includes a subtitle', () => {
    const { getByRole, rerender } = render(
      <Sheet open title="Invoice" subtitle="Outstanding balance" onClose={() => {}}>
        Details
      </Sheet>,
    );
    const dialog = getByRole('dialog', { name: 'Invoice' });
    const id = dialog.getAttribute('aria-describedby');
    expect(id && document.getElementById(id)?.textContent).toBe('Outstanding balance');
    rerender(
      <Sheet open title="Invoice" onClose={() => {}}>
        Details
      </Sheet>,
    );
    expect(dialog.hasAttribute('aria-describedby')).toBe(false);
  });

  afterEach(() => {
    delete document.documentElement.dataset['erpDensity'];
  });

  const overlayOf = (dialog: HTMLElement) => dialog.closest('.erp-overlay');

  it('takes the ERP page’s compact or spacious type scale', () => {
    document.documentElement.dataset['erpDensity'] = 'spacious';
    const { getByRole } = render(
      <Sheet open title="Invoice" onClose={() => undefined}>
        Body
      </Sheet>,
    );
    expect(overlayOf(getByRole('dialog'))?.getAttribute('data-density')).toBe('spacious');
  });

  it('follows the app density when the ERP page is comfortable or absent', () => {
    document.documentElement.dataset['erpDensity'] = 'comfortable';
    const { getByRole, unmount } = render(
      <Sheet open title="Invoice" onClose={() => undefined}>
        Body
      </Sheet>,
    );
    expect(overlayOf(getByRole('dialog'))?.hasAttribute('data-density')).toBe(false);
    unmount();
    delete document.documentElement.dataset['erpDensity'];
    const confirm = render(<ConfirmDialog {...base} />);
    expect(overlayOf(confirm.getByRole('alertdialog'))?.hasAttribute('data-density')).toBe(false);
  });

  it('toggles and persists wide panel mode', () => {
    localStorage.removeItem('lb:sheet-wide');
    const { getByRole } = render(
      <Sheet open title="Invoice" onClose={() => undefined}>
        Body
      </Sheet>,
    );
    const expandBtn = getByRole('button', { name: 'Expand panel width' });
    fireEvent.click(expandBtn);
    expect(localStorage.getItem('lb:sheet-wide')).toBe('1');
    expect(getByRole('button', { name: 'Compact panel width' })).toBeTruthy();
    localStorage.removeItem('lb:sheet-wide');
  });
});

describe('Sheet with a form inside', () => {
  const show = (props: { dirty?: boolean; busy?: boolean; footer?: ReactNode }) => {
    const onClose = vi.fn();
    const view = render(
      <Sheet open title="Edit contact" onClose={onClose} footer={<SheetCancel />} {...props}>
        <input aria-label="Name" />
      </Sheet>,
    );
    const exits: Record<string, () => void> = {
      backdrop: () => fireEvent.click(view.getByRole('button', { name: 'Close' })),
      icon: () => fireEvent.click(view.getByRole('button', { name: 'Close panel' })),
      cancel: () => fireEvent.click(view.getByRole('button', { name: 'Cancel' })),
      escape: () => fireEvent.keyDown(view.getByLabelText('Name'), { key: 'Escape' }),
    };
    return { ...view, onClose, exits };
  };

  it('asks before Back drops the form, and keeps the sheet', () => {
    const onLeave = vi.fn();
    const { onClose, getByRole } = show({
      dirty: true,
      footer: <SheetCancel onLeave={onLeave}>Back</SheetCancel>,
    });
    fireEvent.click(getByRole('button', { name: 'Back' }));
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.click(within(getByRole('alertdialog')).getByRole('button', { name: /Discard/ }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes at once from every exit while nothing changed', () => {
    const { exits, onClose, queryByRole } = show({});
    for (const leave of Object.values(exits)) leave();
    expect(onClose).toHaveBeenCalledTimes(4);
    expect(queryByRole('alertdialog')).toBeNull();
  });

  it.each(['backdrop', 'icon', 'cancel', 'escape'])('asks first on %s when dirty', (exit) => {
    const { exits, onClose, getByRole, queryByRole } = show({ dirty: true });
    exits[exit]?.();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Keep editing' }));
    expect(queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    exits[exit]?.();
    fireEvent.click(getByRole('button', { name: 'Discard changes' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open while a save runs', () => {
    const { exits, onClose, queryByRole } = show({ dirty: true, busy: true });
    for (const leave of Object.values(exits)) leave();
    expect(onClose).not.toHaveBeenCalled();
    expect(queryByRole('alertdialog')).toBeNull();
  });

  it('toggles a collapsible sideRail and fires onSubmitShortcut', () => {
    const onSubmitShortcut = vi.fn();
    const { getByRole, queryByText, getByText, getByLabelText } = render(
      <Sheet
        open
        title="New policy"
        onClose={() => undefined}
        sideRail={<div>Template catalog</div>}
        sideRailCount={3}
        onSubmitShortcut={onSubmitShortcut}
        footer={
          <button tabIndex={0} type="submit">
            Save
          </button>
        }
      >
        <input aria-label="Policy name" />
      </Sheet>,
    );
    expect(getByText('Template catalog')).toBeTruthy();
    fireEvent.click(getByRole('button', { name: 'Hide templates' }));
    expect(queryByText('Template catalog')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Show templates' }));
    expect(getByText('Template catalog')).toBeTruthy();
    fireEvent.keyDown(getByLabelText('Policy name'), { key: 'Enter', metaKey: true });
    expect(onSubmitShortcut).toHaveBeenCalledTimes(1);
  });
});
