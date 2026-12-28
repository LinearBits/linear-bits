/** @vitest-environment happy-dom */
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from './useFocusTrap';

const spies = vi.hoisted(() => ({
  onParentEscape: vi.fn(),
  onChildEscape: vi.fn(),
}));

function NestedModals() {
  const parentRef = useRef<HTMLDivElement>(null);
  const childRef = useRef<HTMLDivElement>(null);
  const [childOpen, setChildOpen] = useState(false);

  useFocusTrap(true, parentRef, { onEscape: spies.onParentEscape });
  useFocusTrap(childOpen, childRef, {
    onEscape: () => {
      spies.onChildEscape();
      setChildOpen(false);
    },
    initialFocusSelector: '.child-close',
  });

  return (
    <div ref={parentRef} role="dialog" aria-modal="true" aria-label="Parent">
      <button tabIndex={0} type="button" onClick={() => setChildOpen(true)}>
        Open child
      </button>
      <button tabIndex={0} type="button">
        Parent other
      </button>
      {childOpen ? (
        <div ref={childRef} role="dialog" aria-modal="true" aria-label="Child">
          <button tabIndex={0} type="button" className="child-close">
            Close child
          </button>
        </div>
      ) : null}
    </div>
  );
}

function WrappedModal() {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef, { onEscape: spies.onParentEscape });

  return (
    <div role="dialog" aria-modal="true" aria-label="Wrapped parent">
      <div ref={panelRef}>
        <button tabIndex={0} type="button">
          Close wrapped parent
        </button>
      </div>
    </div>
  );
}

function HiddenControlsModal() {
  const panelRef = useRef<HTMLDivElement>(null);
  const inertRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef, { initialFocusSelector: '.hidden-action' });
  useLayoutEffect(() => inertRef.current?.setAttribute('inert', ''), []);

  return (
    <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Visible controls">
      <button tabIndex={0} type="button" className="hidden-action" style={{ display: 'none' }}>
        Hidden action
      </button>
      <div ref={inertRef}>
        <button tabIndex={0} type="button">
          Inert action
        </button>
      </div>
      <button tabIndex={0} type="button">
        Visible first
      </button>
      <button tabIndex={0} type="button">
        Visible last
      </button>
    </div>
  );
}

function InitialChildModal() {
  const childRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, childRef, {
    onEscape: spies.onChildEscape,
    initialFocusSelector: '.initial-child-close',
  });

  return (
    <div ref={childRef} role="dialog" aria-modal="true" aria-label="Initial child">
      <button tabIndex={0} type="button" className="initial-child-close">
        Close initial child
      </button>
    </div>
  );
}

function InitiallyNestedModals() {
  const parentRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, parentRef, {
    onEscape: spies.onParentEscape,
    initialFocusSelector: '.initial-parent-close',
  });

  return (
    <div ref={parentRef} role="dialog" aria-modal="true" aria-label="Initial parent">
      <button tabIndex={0} type="button" className="initial-parent-close">
        Close initial parent
      </button>
      <InitialChildModal />
    </div>
  );
}

/** A popover portaled out of a dialog, as the discussion card is out of a room. */
function DialogWithPortaledPopover() {
  const dialogRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);

  useFocusTrap(true, dialogRef, { onEscape: spies.onParentEscape });
  useFocusTrap(popoverOpen, popoverRef, {
    onEscape: () => {
      spies.onChildEscape();
      setPopoverOpen(false);
    },
  });

  return (
    <>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Room">
        <button tabIndex={0} type="button" onClick={() => setPopoverOpen(true)}>
          Open card
        </button>
        <button tabIndex={0} type="button">
          Room other
        </button>
      </div>
      {popoverOpen ? (
        <div ref={popoverRef} role="dialog" aria-modal="true" aria-label="Card">
          <p>Plain text</p>
          <button tabIndex={0} type="button">
            Card first
          </button>
          <button tabIndex={0} type="button">
            Card last
          </button>
        </div>
      ) : null}
    </>
  );
}

/** A menu anchored on a dialog control, dismissed by the popover hook's own Escape. */
function DialogWithAnchoredMenu() {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { anchorRef, panelRef } = useAnchoredPopover(menuOpen, () => setMenuOpen(false));

  useFocusTrap(true, dialogRef, { onEscape: spies.onParentEscape });

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Settings">
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? 'options-menu' : undefined}
        onClick={() => setMenuOpen((open) => !open)}
      >
        Options
      </button>
      {menuOpen
        ? createPortal(
            <div ref={panelRef} id="options-menu" role="menu" aria-label="Options menu">
              <button tabIndex={0} type="button" role="menuitem">
                Rename
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/**
 * A trigger left at aria-expanded="true" with no popup of its own on screen:
 * `popup` picks what (if anything) it renders outside the dialog.
 */
function DialogWithStaleTrigger({
  controls,
  popup,
}: {
  controls?: string;
  popup: 'none' | 'hidden' | 'unnamed-menu';
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef, { onEscape: spies.onParentEscape });
  return (
    <>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Stale">
        <button
          tabIndex={0}
          type="button"
          aria-haspopup="menu"
          aria-expanded="true"
          aria-controls={controls}
        >
          More
        </button>
      </div>
      {popup === 'hidden'
        ? createPortal(
            <div id="stale-menu" role="menu" aria-label="Stale menu" hidden>
              <button tabIndex={0} type="button" role="menuitem">
                Hidden item
              </button>
            </div>,
            document.body,
          )
        : null}
      {popup === 'unnamed-menu'
        ? createPortal(
            <div role="menu" aria-label="Unnamed menu">
              <button tabIndex={0} type="button" role="menuitem">
                Unnamed item
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/** The same menu with a trigger that names no popup: the popover hook links it. */
function DialogWithUnnamedAnchoredMenu() {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { anchorRef, panelRef, pos } = useAnchoredPopover(menuOpen, () => setMenuOpen(false));

  useFocusTrap(true, dialogRef, { onEscape: spies.onParentEscape });

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Settings">
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        Options
      </button>
      {menuOpen && pos
        ? createPortal(
            <div ref={panelRef} role="menu" aria-label="Options menu">
              <button tabIndex={0} type="button" role="menuitem">
                Rename
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** A command palette: its combobox always lists results inside the dialog. */
function PaletteDialog() {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef, { onEscape: spies.onParentEscape });
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Jump">
      <input role="combobox" aria-label="Search" aria-expanded="true" aria-controls="jump-list" />
      <div id="jump-list" role="listbox" aria-label="Results" />
    </div>
  );
}

/** A roving tablist first and a menu last: focus can rest on a tabindex="-1" item. */
function RovingModal() {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef, { initialFocusSelector: '.roving-root' });

  return (
    <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Roving">
      <div className="roving-root" tabIndex={-1}>
        <div role="tablist" aria-label="Views">
          <button type="button" role="tab" tabIndex={-1}>
            Tab one
          </button>
          <button type="button" role="tab" tabIndex={0} aria-selected="true">
            Tab two
          </button>
        </div>
        <input aria-label="Field" />
        <div role="menu" aria-label="Actions">
          <button type="button" role="menuitem" tabIndex={-1}>
            Item one
          </button>
          <button type="button" role="menuitem" tabIndex={-1}>
            Item two
          </button>
        </div>
      </div>
    </div>
  );
}

describe('useFocusTrap', () => {
  afterEach(() => {
    cleanup();
    spies.onParentEscape.mockClear();
    spies.onChildEscape.mockClear();
  });

  it('lets a nested aria-modal own Escape instead of the parent trap', () => {
    render(<NestedModals />);

    fireEvent.click(screen.getByRole('button', { name: 'Open child' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close child' }));

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(spies.onChildEscape).toHaveBeenCalledTimes(1);
    expect(spies.onParentEscape).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Child' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Parent' })).toBeTruthy();
  });

  it('gives Escape and Tab to the portaled popover when focus falls to the body', () => {
    render(<DialogWithPortaledPopover />);
    fireEvent.click(screen.getByRole('button', { name: 'Open card' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Card first' }));

    // A click on plain text, or a focused control unmounting, drops focus here.
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Card first' }));

    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(spies.onChildEscape).toHaveBeenCalledTimes(1);
    expect(spies.onParentEscape).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Card' })).toBeNull();

    // With the card gone the dialog owns Escape again.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('keeps Escape in a child mounted with its parent even with focus on the body', () => {
    render(<InitiallyNestedModals />);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(spies.onChildEscape).toHaveBeenCalledTimes(1);
    expect(spies.onParentEscape).not.toHaveBeenCalled();
  });

  it('keeps initial focus and Escape in a child mounted with its parent', () => {
    render(<InitiallyNestedModals />);

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close initial child' }),
    );
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(spies.onChildEscape).toHaveBeenCalledTimes(1);
    expect(spies.onParentEscape).not.toHaveBeenCalled();
  });

  it('handles Escape when aria-modal wraps the trapped panel', () => {
    render(<WrappedModal />);

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close wrapped parent' }),
    );
    fireEvent.keyDown(document.activeElement ?? document, { key: 'Escape' });

    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('does not scroll a control that is already on screen', () => {
    const scrollIntoView = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(() => {});
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 10,
      y: 10,
      top: 10,
      left: 10,
      right: 80,
      bottom: 40,
      width: 70,
      height: 30,
      toJSON: () => ({}),
    });
    try {
      render(<WrappedModal />);
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      scrollIntoView.mockRestore();
      rect.mockRestore();
    }
  });

  it('scrolls a control that sits below the viewport', () => {
    const scrollIntoView = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(() => {});
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 10,
      y: 2000,
      top: 2000,
      left: 10,
      right: 80,
      bottom: 2040,
      width: 70,
      height: 40,
      toJSON: () => ({}),
    });
    try {
      render(<WrappedModal />);
      expect(scrollIntoView).toHaveBeenCalled();
    } finally {
      scrollIntoView.mockRestore();
      rect.mockRestore();
    }
  });

  it('skips hidden and inert controls when choosing and wrapping focus', () => {
    render(<HiddenControlsModal />);

    const first = screen.getByRole('button', { name: 'Visible first' });
    const last = screen.getByRole('button', { name: 'Visible last' });
    expect(document.activeElement).toBe(first);

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
  it('lets an anchored popover in the dialog take Escape before the dialog does', () => {
    render(<DialogWithAnchoredMenu />);
    const trigger = screen.getByRole('button', { name: 'Options' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu', { name: 'Options menu' })).toBeTruthy();
    trigger.focus();

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Options menu' })).toBeNull();
    expect(spies.onParentEscape).not.toHaveBeenCalled();

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('closes the dialog when an expanded trigger has no popup on screen', () => {
    for (const props of [
      { controls: 'missing-menu', popup: 'none' },
      { controls: 'stale-menu', popup: 'hidden' },
      { popup: 'none' },
    ] as const) {
      const { unmount } = render(<DialogWithStaleTrigger {...props} />);
      const trigger = screen.getByRole('button', { name: 'More' });
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'Escape' });
      unmount();
    }
    expect(spies.onParentEscape).toHaveBeenCalledTimes(3);
  });

  it('leaves Escape to an unnamed popup only while focus is inside it', () => {
    render(<DialogWithStaleTrigger popup="unnamed-menu" />);
    const item = screen.getByRole('menuitem', { name: 'Unnamed item' });
    item.focus();
    fireEvent.keyDown(item, { key: 'Escape' });
    expect(spies.onParentEscape).not.toHaveBeenCalled();

    const trigger = screen.getByRole('button', { name: 'More' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('lets an anchored menu whose trigger names no popup take Escape first', () => {
    render(<DialogWithUnnamedAnchoredMenu />);
    const trigger = screen.getByRole('button', { name: 'Options' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu', { name: 'Options menu' })).toBeTruthy();
    trigger.focus();

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Options menu' })).toBeNull();
    expect(spies.onParentEscape).not.toHaveBeenCalled();

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('still closes a palette whose combobox lists inside the dialog', () => {
    render(<PaletteDialog />);
    const input = screen.getByRole('combobox', { name: 'Search' });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('leaves the Escape that ends an IME composition to the IME', () => {
    render(<PaletteDialog />);
    const input = screen.getByRole('combobox', { name: 'Search' });
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
    expect(spies.onParentEscape).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(spies.onParentEscape).toHaveBeenCalledTimes(1);
  });

  it('leaves Escape that a control inside the dialog already handled', () => {
    render(<WrappedModal />);
    const button = screen.getByRole('button', { name: 'Close wrapped parent' });
    button.addEventListener('keydown', (event) => event.preventDefault());
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(spies.onParentEscape).not.toHaveBeenCalled();
  });

  it('focuses a tabindex="-1" initial target that Tab itself never lands on', () => {
    render(<RovingModal />);
    expect(document.activeElement).toBe(document.querySelector('.roving-root'));
  });

  it('wraps Tab from focus resting on a non-tab-stop at either edge of the dialog', () => {
    render(<RovingModal />);
    const selectedTab = screen.getByRole('tab', { name: 'Tab two' });
    const field = screen.getByRole('textbox', { name: 'Field' });

    // Shift+Tab from the dialog root (before every stop) goes to the last stop.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(field);

    // A menu item after the last stop: Tab wraps to the first stop.
    screen.getByRole('menuitem', { name: 'Item two' }).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(selectedTab);

    // An unselected tab before the first stop: Shift+Tab wraps to the last.
    screen.getByRole('tab', { name: 'Tab one' }).focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(field);

    // With stops still ahead the browser moves focus itself.
    selectedTab.focus();
    const forward = fireEvent.keyDown(document, { key: 'Tab' });
    expect(forward).toBe(true);
    expect(document.activeElement).toBe(selectedTab);
  });
});
