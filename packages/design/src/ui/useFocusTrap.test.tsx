/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { StrictMode, useRef, useState, type RefObject } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useFocusTrap } from './useFocusTrap';

afterEach(cleanup);

function Trap({
  fallbackRef,
  onClose,
}: {
  readonly fallbackRef: RefObject<HTMLElement | null> | undefined;
  readonly onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef, { fallbackFocusRef: fallbackRef });
  return (
    <div ref={panelRef}>
      <button tabIndex={0} type="button" onClick={onClose}>
        Confirm
      </button>
    </div>
  );
}

/** A list whose row button opens the trap; confirming can disable or remove it. */
function Harness({
  effect,
  withFallback = true,
}: {
  readonly effect: 'disable' | 'remove' | 'none';
  readonly withFallback?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState(false);
  const [removedLater, setRemovedLater] = useState(false);
  return (
    <div>
      <h2 ref={headingRef} tabIndex={-1}>
        History
      </h2>
      {!(effect === 'remove' && changed) && !removedLater && (
        <button
          tabIndex={0}
          type="button"
          disabled={effect === 'disable' && changed}
          onClick={() => setOpen(true)}
        >
          Clear
        </button>
      )}
      <button tabIndex={0} type="button" onClick={() => setRemovedLater(true)}>
        Remove row later
      </button>
      {open && (
        <Trap
          fallbackRef={withFallback ? headingRef : undefined}
          onClose={() => {
            setChanged(effect !== 'none');
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function openAndConfirm(getByRole: (role: string, opts: { name: string }) => HTMLElement) {
  const opener = getByRole('button', { name: 'Clear' });
  opener.focus();
  fireEvent.click(opener);
  fireEvent.click(getByRole('button', { name: 'Confirm' }));
}

it('focuses the first control when the preferred programmatic target is hidden', () => {
  function HiddenInitialTarget() {
    const panelRef = useRef<HTMLDivElement>(null);
    useFocusTrap(true, panelRef, { initialFocusSelector: '#hidden-target' });
    return (
      <div ref={panelRef}>
        <div style={{ display: 'none' }}>
          <h2 id="hidden-target" tabIndex={-1}>
            History
          </h2>
        </div>
        <button tabIndex={0} type="button">
          Confirm
        </button>
      </div>
    );
  }

  const { getByRole } = render(<HiddenInitialTarget />);
  expect(document.activeElement).toBe(getByRole('button', { name: 'Confirm' }));
});

describe('useFocusTrap fallbackFocusRef', () => {
  it('restores focus to the trigger when it is still there', () => {
    const { getByRole } = render(<Harness effect="none" />);
    openAndConfirm(getByRole);
    expect(document.activeElement).toBe(getByRole('button', { name: 'Clear' }));
  });

  it('moves focus to the fallback when confirming disabled the trigger', () => {
    const { getByRole } = render(<Harness effect="disable" />);
    openAndConfirm(getByRole);
    expect(document.activeElement).toBe(getByRole('heading', { name: 'History' }));
  });

  it('moves focus to the fallback when confirming removed the trigger', () => {
    const { getByRole } = render(<Harness effect="remove" />);
    openAndConfirm(getByRole);
    expect(document.activeElement).toBe(getByRole('heading', { name: 'History' }));
  });

  it('catches a trigger removed after the dialog closed', async () => {
    const { getByRole, queryByRole } = render(<Harness effect="none" />);
    openAndConfirm(getByRole);
    const opener = getByRole('button', { name: 'Clear' });
    expect(document.activeElement).toBe(opener);
    // A list reload drops the row while focus still sits on it.
    act(() => {
      getByRole('button', { name: 'Remove row later' }).dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    expect(queryByRole('button', { name: 'Clear' })).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(getByRole('heading', { name: 'History' })),
    );
  });

  it('leaves focus alone without a fallback', () => {
    const { getByRole } = render(<Harness effect="remove" withFallback={false} />);
    openAndConfirm(getByRole);
    expect(document.activeElement).not.toBe(getByRole('heading', { name: 'History' }));
  });
});

function FieldTrap({ selector }: { readonly selector?: string }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef, selector ? { initialFocusSelector: selector } : undefined);
  return (
    <div ref={panelRef}>
      <button tabIndex={0} type="button">
        Close panel
      </button>
      <input aria-label="Cash received" autoFocus />
      <button tabIndex={0} type="button" data-start>
        Pay
      </button>
    </div>
  );
}

describe('useFocusTrap initial focus', () => {
  it('keeps the field the panel focused as it opened', () => {
    const { getByRole } = render(<FieldTrap />);
    expect(document.activeElement).toBe(getByRole('textbox', { name: 'Cash received' }));
  });

  it('keeps that field when StrictMode runs the effect twice', () => {
    const { getByRole } = render(
      <StrictMode>
        <FieldTrap />
      </StrictMode>,
    );
    expect(document.activeElement).toBe(getByRole('textbox', { name: 'Cash received' }));
  });

  it('still honours an initial target the caller names', () => {
    const { getByRole } = render(<FieldTrap selector="[data-start]" />);
    expect(document.activeElement).toBe(getByRole('button', { name: 'Pay' }));
  });
});

function SelfFocusingTrap({ onClose }: { readonly onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef);
  return (
    <div ref={panelRef}>
      <input autoFocus aria-label="Name" />
      <button tabIndex={0} type="button" onClick={onClose}>
        Close
      </button>
    </div>
  );
}

it('returns focus to the opener when the panel focused its own field', () => {
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button tabIndex={0} type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        {open && <SelfFocusingTrap onClose={() => setOpen(false)} />}
      </>
    );
  }
  const { getByRole, getByLabelText } = render(<Page />);
  const opener = getByRole('button', { name: 'Open' });
  opener.focus();
  fireEvent.click(opener);
  expect(document.activeElement).toBe(getByLabelText('Name'));
  fireEvent.click(getByRole('button', { name: 'Close' }));
  expect(document.activeElement).toBe(opener);
});
