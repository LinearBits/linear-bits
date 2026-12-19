// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmationModal } from './ConfirmationModal';

afterEach(() => {
  cleanup();
});

describe('ConfirmationModal', () => {
  it('renders title, description, alert and body, and wires ARIA', () => {
    render(
      <ConfirmationModal
        open
        title="Pause project"
        description="Pausing stops all services."
        variant="warning"
        alert={{ title: 'Downtime ahead', description: 'Clients disconnect.' }}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      >
        <p>Extra context</p>
      </ConfirmationModal>,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Pause project' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const descId = dialog.getAttribute('aria-describedby');
    expect(descId && document.getElementById(descId)?.textContent).toBe(
      'Pausing stops all services.',
    );
    const alert = dialog.querySelector('[data-slot="admonition"]');
    expect(alert?.getAttribute('data-admonition-type')).toBe('warning');
    expect(screen.getByText('Extra context')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirm' }).getAttribute('data-variant')).toBe(
      'warning',
    );
  });

  it('uses role=dialog for the default variant and maps destructive to danger', () => {
    const { rerender } = render(
      <ConfirmationModal
        open
        title="Rename"
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Rename' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirm' }).getAttribute('data-variant')).toBe(
      'primary',
    );
    rerender(
      <ConfirmationModal
        open
        title="Delete"
        variant="destructive"
        confirmLabel="Delete table"
        alert={{ description: 'Cannot be undone' }}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Delete table' }).getAttribute('data-variant')).toBe(
      'danger',
    );
    expect(
      document.querySelector('[data-slot="admonition"]')?.getAttribute('data-admonition-type'),
    ).toBe('destructive');
  });

  it('confirms and cancels through the footer, close icon and Escape', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmationModal
        open
        title="Apply"
        cancelLabel="Not now"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    fireEvent.click(document.querySelector<HTMLButtonElement>('header button')!);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(3);
  });

  it('respects disabled on the confirm action', () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmationModal
        open
        title="Go"
        disabled
        onCancel={() => undefined}
        onConfirm={onConfirm}
      />,
    );
    const confirm = screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.submit(confirm.closest('form')!);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('blocks dismissal while controlled loading', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationModal
        open
        loading
        title="Saving"
        confirmLabelLoading="Saving…"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('header button')).toBeNull();
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    const confirm = screen.getByRole('button', { name: 'Saving…' });
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(confirm);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog', hidden: true }));
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('Saving…');
  });

  it('tracks a returned Promise as loading and recovers after rejection', async () => {
    let reject!: (e: Error) => void;
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((_, rej) => {
          reject = rej;
        }),
    );
    const onCancel = vi.fn();
    render(<ConfirmationModal open title="Run" onCancel={onCancel} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByRole('button', { name: 'Confirm' }).getAttribute('aria-busy')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => {
      reject(new Error('boom'));
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Confirm' }).getAttribute('aria-busy')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('renders nothing when closed', () => {
    render(
      <ConfirmationModal
        open={false}
        title="Hidden"
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
