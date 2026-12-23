/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import {
  BoardChromePopover,
  boardShortcutGroups,
  formatKeys,
  shortcutFor,
} from './IdeaBoardInfoPopover';

function Harness({ onBoardKey }: { onBoardKey?: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <div onKeyDown={(event) => onBoardKey?.(event.key)} style={{ position: 'relative' }}>
      <button tabIndex={0} ref={anchorRef} type="button" onClick={() => setOpen((value) => !value)}>
        Help
      </button>
      <button tabIndex={0} type="button">
        Elsewhere
      </button>
      <BoardChromePopover
        open={open}
        onClose={() => setOpen(false)}
        label="Shortcuts and tips"
        anchorRef={anchorRef}
      >
        <button tabIndex={0} type="button">
          Inside
        </button>
      </BoardChromePopover>
    </div>
  );
}

const dialog = () => screen.queryByRole('dialog', { name: 'Shortcuts and tips' });

describe('boardShortcutGroups', () => {
  it('groups every shortcut, with platform modifiers', () => {
    const mac = boardShortcutGroups(true);
    expect(mac.map((group) => group.title)).toEqual([
      'Tools',
      'Create',
      'Edit',
      'View',
      'Navigate',
      'Arrange selection',
      'Run & present',
    ]);
    const flat = mac.flatMap((group) => group.items);
    expect(flat.find((item) => item.label === 'Undo')?.keys).toEqual([['⌘', 'Z']]);
    expect(flat.find((item) => item.label === 'Run · pause')?.keys).toEqual([['R']]);
    expect(flat.find((item) => item.label === 'Lasso')?.keys).toEqual([['L']]);
    const pc = boardShortcutGroups(false).flatMap((group) => group.items);
    // Off Apple the sheet spells keys out, modifiers first: Ctrl+Shift+Z.
    expect(pc.find((item) => item.label === 'Redo')?.keys).toEqual([['Ctrl', 'Shift', 'Z']]);
    expect(pc.find((item) => item.label === 'Lock · unlock card')?.keys).toEqual([['Shift', 'L']]);
    expect(pc.find((item) => item.label === 'Linked card')?.keys).toEqual([['Alt', '←↑→↓']]);
    expect(pc.find((item) => item.label === 'Tidy up')?.keys).toEqual([['Alt', 'T']]);
    expect(flat.find((item) => item.label === 'Zoom to selection')?.keys).toEqual([['⇧', '2']]);
    expect(flat.find((item) => item.label === 'Next · previous card')?.keys).toEqual([
      ['.'],
      [','],
    ]);
    expect(flat.find((item) => item.label === 'Jump to pinned card')?.keys).toEqual([['1–9']]);
    // Laser is K on the board and in a presentation; L stays the lasso.
    expect(flat.filter((item) => item.label === 'Laser pointer').map((item) => item.keys)).toEqual([
      [['K']],
      [['K']],
    ]);
    expect(flat.find((item) => item.label === 'Components')?.keys).toEqual([['A']]);
    expect(flat.find((item) => item.label === 'Fit board')?.keys).toContainEqual(['⌘', '0']);
  });
});

describe('formatKeys', () => {
  it('keeps Mac glyphs on Apple and spells keys out elsewhere', () => {
    expect(formatKeys('⇧⌘Z', true)).toBe('⇧⌘Z');
    expect(formatKeys('⇧⌘Z', false)).toBe('Ctrl+Shift+Z');
    expect(formatKeys('⌥A', false)).toBe('Alt+A');
    expect(formatKeys('⌫', false)).toBe('Backspace');
    expect(formatKeys('⌥', false)).toBe('Alt');
    expect(formatKeys('+', false)).toBe('+');
    expect(formatKeys('⌘C ⌘V', false)).toBe('Ctrl+C Ctrl+V');
    expect(formatKeys('⌘⏎', false)).toBe('Ctrl+Enter');
    expect(shortcutFor('Redo', false)).toBe('Ctrl+Shift+Z');
    expect(shortcutFor('Redo', true)).toBe('⇧⌘Z');
  });

  it('reads hint keys from the shortcut sheet', () => {
    expect(shortcutFor('Undo', true)).toBe('⌘Z');
    expect(shortcutFor('Redo', false)).toBe('Ctrl+Shift+Z');
    expect(shortcutFor('Laser pointer', true)).toBe('K');
    expect(shortcutFor('No such row', true)).toBe('');
  });
});

describe('BoardChromePopover', () => {
  it('renders nothing while closed', () => {
    render(
      <BoardChromePopover open={false} onClose={vi.fn()} label="Shortcuts and tips">
        x
      </BoardChromePopover>,
    );
    expect(dialog()).toBeNull();
  });

  it('toggles from its trigger, moves focus in and back out', () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Help' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(dialog()).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inside' }));
    // Pressing the trigger is not an outside click; clicking it toggles closed.
    fireEvent.pointerDown(trigger);
    expect(dialog()).toBeTruthy();
    fireEvent.click(trigger);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on Escape, the close button and outside presses', () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Help' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.keyDown(dialog()!, { key: 'Escape' });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Close shortcuts and tips' }));
    expect(dialog()).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(dialog()).toBeNull();
  });

  it('keeps board shortcuts from firing while focus is inside', () => {
    const onBoardKey = vi.fn();
    render(<Harness onBoardKey={onBoardKey} />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    fireEvent.keyDown(dialog()!, { key: 'n' });
    expect(onBoardKey).not.toHaveBeenCalled();
  });
});
