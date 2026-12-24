/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { installBackForwardGate } from '@/lib/navigation/backForwardGate';
import { useUnsavedChangesWarning } from './forms/adminFormUi';
import { AdminNavigationGuard } from './navigationGuard';

function DirtyOwner() {
  useUnsavedChangesWarning(true);
  return null;
}

function renderGuard(dirty: boolean) {
  return render(
    <MemoryRouter>
      <AdminNavigationGuard>{dirty ? <DirtyOwner /> : null}</AdminNavigationGuard>
    </MemoryRouter>,
  );
}

/** Mimics `BrowserRouter`: it stores the entry index on `history.state.idx`. */
function popTo(idx: number) {
  window.history.replaceState({ idx }, '');
  const event = new PopStateEvent('popstate', { state: { idx } });
  const routerListener = vi.fn();
  window.addEventListener('popstate', routerListener);
  act(() => {
    window.dispatchEvent(event);
  });
  window.removeEventListener('popstate', routerListener);
  return routerListener;
}

describe('AdminNavigationGuard on browser history', () => {
  let removeGate = () => {};
  beforeEach(() => {
    removeGate = installBackForwardGate();
  });
  afterEach(() => {
    cleanup();
    removeGate();
    vi.restoreAllMocks();
    window.history.replaceState(null, '');
  });

  // The console mounts a plain BrowserRouter, so react-router's `useBlocker`
  // is unavailable: Back/Forward used to unmount a dirty editor silently.
  it('undoes Back while a form is dirty and replays it once confirmed', () => {
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    window.history.replaceState({ idx: 3 }, '');
    renderGuard(true);

    const router = popTo(2);
    expect(router).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith(1);
    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });

    go.mockClear();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect(go).toHaveBeenCalledWith(-1);
  });

  it('lets Back through when nothing is dirty', () => {
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    window.history.replaceState({ idx: 3 }, '');
    renderGuard(false);

    const router = popTo(2);
    expect(router).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays inert outside a browser history', () => {
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    window.history.replaceState(null, '');
    renderGuard(true);

    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    expect(go).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
