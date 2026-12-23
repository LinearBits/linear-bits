// @vitest-environment happy-dom
import { cleanup, fireEvent, render, renderHook, act, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiscardChangesDialog, useConfirmOnClose } from './useConfirmOnClose';

afterEach(() => {
  cleanup();
});

function GuardedForm({ onClosed }: { readonly onClosed: () => void }) {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState('');
  const { confirmOnClose, modalProps } = useConfirmOnClose({
    checkIsDirty: () => text !== '',
    onClose: () => {
      setOpen(false);
      onClosed();
    },
  });
  if (!open) return <p>Form closed</p>;
  return (
    <div>
      <input aria-label="Name" value={text} onChange={(e) => setText(e.target.value)} />
      <button tabIndex={0} type="button" onClick={confirmOnClose}>
        Cancel
      </button>
      <DiscardChangesDialog {...modalProps} />
    </div>
  );
}

describe('useConfirmOnClose', () => {
  it('closes immediately when the form is clean', () => {
    const onClose = vi.fn();
    const { result } = renderHook(() => useConfirmOnClose({ checkIsDirty: () => false, onClose }));
    act(() => result.current.confirmOnClose());
    expect(onClose).toHaveBeenCalledOnce();
    expect(result.current.modalProps.visible).toBe(false);
  });

  it('asks first when dirty; keep editing hides the prompt without closing', () => {
    const onClose = vi.fn();
    const { result } = renderHook(() => useConfirmOnClose({ checkIsDirty: () => true, onClose }));
    act(() => result.current.handleOpenChange(false));
    expect(result.current.modalProps.visible).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    act(() => result.current.modalProps.onCancel());
    expect(result.current.modalProps.visible).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    act(() => result.current.modalProps.onClose());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('ignores handleOpenChange(true) and reads the latest dirty state', () => {
    const onClose = vi.fn();
    let dirty = false;
    const { result } = renderHook(() => useConfirmOnClose({ checkIsDirty: () => dirty, onClose }));
    const first = result.current.confirmOnClose;
    act(() => result.current.handleOpenChange(true));
    expect(onClose).not.toHaveBeenCalled();
    dirty = true;
    act(() => first());
    expect(result.current.modalProps.visible).toBe(true);
    expect(result.current.confirmOnClose).toBe(first);
  });

  it('runs the full decision flow with DiscardChangesDialog', () => {
    const onClosed = vi.fn();
    render(<GuardedForm onClosed={onClosed} />);

    // Dirty → dialog appears.
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Discard changes?' });
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();

    // Keep editing → stays open with the edit intact.
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Ada');
    expect(onClosed).not.toHaveBeenCalled();

    // Escape on the prompt also keeps editing.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClosed).not.toHaveBeenCalled();

    // Discard → closes.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(onClosed).toHaveBeenCalledOnce();
    expect(screen.getByText('Form closed')).toBeTruthy();
  });

  it('DiscardChangesDialog accepts custom copy and extra content', () => {
    render(
      <DiscardChangesDialog
        visible
        onClose={() => undefined}
        onCancel={() => undefined}
        title="Leave editor?"
        description="Draft will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
      >
        <label>
          <input type="checkbox" /> Don't ask again
        </label>
      </DiscardChangesDialog>,
    );
    expect(screen.getByRole('alertdialog', { name: 'Leave editor?' })).toBeTruthy();
    expect(screen.getByText('Draft will be lost.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Leave' }).getAttribute('data-variant')).toBe(
      'danger',
    );
    expect(screen.getByRole('button', { name: 'Stay' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: "Don't ask again" })).toBeTruthy();
  });
});
