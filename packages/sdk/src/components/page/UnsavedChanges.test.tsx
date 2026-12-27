// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveGuard, useUnsavedChanges } from './UnsavedChanges';

/** happy-dom has no `window.event`, which browsers set while a listener runs. */
const target = Object.getPrototypeOf(Node.prototype) as EventTarget;
const dispatch = target.dispatchEvent;
const holder = window as unknown as { event: Event | undefined };
beforeEach(() => {
  target.dispatchEvent = function (event: Event) {
    const outer = holder.event;
    holder.event = event;
    try {
      return dispatch.call(this, event);
    } finally {
      holder.event = outer;
    }
  };
});
afterEach(() => {
  target.dispatchEvent = dispatch;
  cleanup();
});

function Form({ kept = false }: { readonly kept?: boolean }) {
  const [text, setText] = useState('');
  const navigate = useNavigate();
  const { guard, prompt } = useUnsavedChanges(text !== '', kept ? { keptOnLeave: true } : {});
  const save = async () => {
    await Promise.resolve();
    setText('');
    navigate('/other');
  };
  return (
    <>
      <input aria-label="Name" value={text} onChange={(e) => setText(e.target.value)} />
      <button tabIndex={0} type="button" onClick={() => navigate('/other')}>
        Go
      </button>
      <button tabIndex={0} type="button" onClick={() => navigate('/form?tab=2')}>
        Tab
      </button>
      <button tabIndex={0} type="button" onClick={() => guard(() => navigate('/other'))}>
        Cancel
      </button>
      <button tabIndex={0} type="button" onClick={() => void save()}>
        Save
      </button>
      {prompt}
    </>
  );
}

function show(kept = false) {
  render(
    <MemoryRouter initialEntries={['/form']}>
      <LeaveGuard>
        <Link to="/other">Elsewhere</Link>
        <Routes>
          <Route path="/form" element={<Form kept={kept} />} />
          <Route path="/other" element={<p>Other page</p>} />
        </Routes>
      </LeaveGuard>
    </MemoryRouter>,
  );
}
const type = () => fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mug' } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('LeaveGuard', () => {
  it('lets a link through while nothing is unsaved', () => {
    show();
    fireEvent.click(screen.getByRole('link', { name: 'Elsewhere' }));
    expect(screen.getByText('Other page')).toBeTruthy();
  });

  it.each(['link', 'button'])('asks before a %s leaves unsaved edits', (kind) => {
    show();
    type();
    const leave = () =>
      kind === 'link'
        ? fireEvent.click(screen.getByRole('link', { name: 'Elsewhere' }))
        : press('Go');
    leave();
    expect(screen.getByRole('alertdialog', { name: 'Discard changes?' })).toBeTruthy();
    expect(screen.queryByText('Other page')).toBeNull();
    press('Keep editing');
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Mug');
    leave();
    press('Discard changes');
    expect(screen.getByText('Other page')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Elsewhere' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('never asks after a save, nor for a change within the page', async () => {
    show();
    type();
    press('Tab');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    press('Save');
    expect(await screen.findByText('Other page')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('asks once when the form guards its own way out', () => {
    show();
    type();
    press('Cancel');
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    press('Discard changes');
    expect(screen.getByText('Other page')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('does not ask for a form that keeps its edits', () => {
    show(true);
    type();
    press('Go');
    expect(screen.getByText('Other page')).toBeTruthy();
  });

  it('asks on browser Back while unsaved, keeps edits if cancelled, and replays on confirm', () => {
    const onTraverse = (event: PopStateEvent) => {
      const gate = new Event('linearbits:back-forward', { cancelable: true });
      window.dispatchEvent(gate);
      if (gate.defaultPrevented) event.stopImmediatePropagation();
    };
    window.addEventListener('popstate', onTraverse);
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    try {
      window.history.replaceState({ idx: 3 }, '', '/form');
      show();
      type();

      const router = vi.fn();
      window.addEventListener('popstate', router);
      window.history.replaceState({ idx: 2 }, '', '/other');
      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: { idx: 2 } }));
      });
      window.removeEventListener('popstate', router);

      expect(router).not.toHaveBeenCalled();
      expect(go).toHaveBeenCalledWith(1);
      expect(screen.getByRole('alertdialog', { name: 'Discard changes?' })).toBeTruthy();

      press('Keep editing');
      expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Mug');

      go.mockClear();
      window.history.replaceState({ idx: 2 }, '', '/other');
      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: { idx: 2 } }));
      });
      press('Discard changes');
      expect(go).toHaveBeenLastCalledWith(-1);
    } finally {
      window.removeEventListener('popstate', onTraverse);
      vi.restoreAllMocks();
      window.history.replaceState(null, '', '/');
    }
  });
});
