// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { PracticeDetailSheet } from './PracticeDetailSheet';

afterEach(cleanup);

it('opens on the current problem, traps Tab, and returns focus to the opening control on Escape', async () => {
  function Journey() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button tabIndex={0} type="button" onClick={() => setOpen(true)}>
          Show problems
        </button>
        {open && (
          <PracticeDetailSheet
            title="Session problems"
            onClose={() => setOpen(false)}
            initialFocusSelector="[aria-current='step']"
          >
            <button tabIndex={0} type="button" aria-current="step">
              Binary Search
            </button>
          </PracticeDetailSheet>
        )}
      </>
    );
  }
  const root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  render(<Journey />, { container: root });
  const trigger = screen.getByRole('button', { name: 'Show problems' });
  trigger.focus();
  fireEvent.click(trigger);
  const current = screen.getByRole('button', { name: 'Binary Search' });
  expect(screen.getByRole('dialog').parentElement?.parentElement).toBe(root);
  expect(document.activeElement).toBe(current);
  fireEvent.keyDown(current, { key: 'Tab' });
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Close practice details' }),
  );
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(current);
  fireEvent.keyDown(current, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it('sets the return focus target before a nested access action opens', () => {
  let opener: Element | null = null;
  render(
    <PracticeDetailSheet title="Problem set" onClose={() => {}}>
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          opener = document.activeElement;
        }}
      >
        Unlock with Pro
      </button>
    </PracticeDetailSheet>,
  );
  const button = screen.getByRole('button', { name: 'Unlock with Pro' });
  fireEvent.click(button);
  expect(opener).toBe(button);
});
