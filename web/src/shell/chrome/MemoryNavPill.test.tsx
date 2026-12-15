/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryHouseIcon } from './HeaderWayfindingIcons';
import { MemoryNavPill } from './MemoryNavPill';
import type { NavItem } from './navItems';

const item = (overrides: Partial<NavItem> = {}): NavItem => ({
  id: 'memory-rooms',
  label: 'Memory',
  icon: MemoryHouseIcon,
  skin: 'memory',
  active: false,
  onSelect: vi.fn(),
  ...overrides,
});

describe('Memory header pass', () => {
  it('hides the word in icon-only mode while keeping the brain mark', () => {
    render(<MemoryNavPill item={item()} iconOnly />);

    const pill = screen.getByRole('button', { name: 'Memory' });
    expect(pill.className).toMatch(/app-header-nav__pill--icon/);
    expect(pill.getAttribute('title')).toBe('Memory');
    expect(pill.querySelector('.app-header-memory-pill__word')).toBeNull();
    expect(pill.querySelector('.app-header-memory-pill__mark svg')).toBeTruthy();
  });

  it('prints Memory beside a brain mark, compact and labeled', () => {
    render(<MemoryNavPill item={item()} />);

    const pill = screen.getByRole('button', { name: 'Memory' });
    expect(pill.getAttribute('data-skin')).toBe('memory');
    expect(pill.className).toMatch(/app-header-memory-pill/);
    expect(pill.className).not.toMatch(/app-header-nav__pill--icon/);
    expect(pill.textContent).toBe('Memory');
    expect(pill.querySelector('.app-header-memory-pill__mark svg')).toBeTruthy();
    expect(pill.querySelector('.app-header-memory-pill__brain')).toBeTruthy();
    expect(pill.querySelector('.app-header-memory-pill__fold--lit')).toBeTruthy();
  });

  it('forwards select and marks the current page', () => {
    const onSelect = vi.fn();
    render(<MemoryNavPill item={item({ onSelect, active: true })} />);

    const pill = screen.getByRole('button', { name: 'Memory' });
    expect(pill.getAttribute('data-active')).toBe('');
    expect(pill.getAttribute('aria-current')).toBe('page');
    fireEvent.click(pill);
    expect(onSelect).toHaveBeenCalledOnce();
  });
});

describe('Memory pass companion menu', () => {
  const alphabet = (overrides: Partial<NavItem> = {}): NavItem => ({
    id: 'memory-alphabet',
    label: 'Memory alphabet',
    description: 'Choose one picture for every digit and letter',
    badge: 'Experimental',
    icon: MemoryHouseIcon,
    active: false,
    onSelect: vi.fn(),
    ...overrides,
  });

  it('stays a plain pass when the item carries no companion pages', () => {
    render(<MemoryNavPill item={item()} />);
    expect(screen.queryByRole('button', { name: /More Memory pages/ })).toBeNull();
  });

  it('adds a caret beside the brain without touching its action', () => {
    const onSelect = vi.fn();
    render(<MemoryNavPill item={item({ onSelect, menu: [alphabet()] })} />);

    const pill = screen.getByRole('button', { name: 'Memory' });
    const caret = screen.getByRole('button', { name: 'More Memory pages' });
    expect(caret.getAttribute('aria-haspopup')).toBe('menu');
    expect(caret.getAttribute('aria-expanded')).toBe('false');

    // The House is still one click away — the menu is an extension, not a
    // replacement for the button it hangs off.
    fireEvent.click(pill);
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens the companion pages, first page first', () => {
    render(<MemoryNavPill item={item({ menu: [alphabet()] })} />);
    fireEvent.click(screen.getByRole('button', { name: 'More Memory pages' }));

    const menu = screen.getByRole('menu', { name: 'Memory pages' });
    const rows = within(menu).getAllByRole('menuitem');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain('Memory alphabet');
    expect(rows[0]!.textContent).toContain('Choose one picture for every digit and letter');
    expect(rows[0]!.textContent).toContain('Experimental');
  });

  it('navigates and closes when a page is chosen', () => {
    const onSelect = vi.fn();
    render(<MemoryNavPill item={item({ menu: [alphabet({ onSelect })] })} />);
    fireEvent.click(screen.getByRole('button', { name: 'More Memory pages' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Memory alphabet/ }));

    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('moves focus into the menu when opened from the keyboard, not the mouse', async () => {
    const second = alphabet({ id: 'second', label: 'Second page' });
    render(<MemoryNavPill item={item({ menu: [alphabet(), second] })} />);
    const caret = screen.getByRole('button', { name: 'More Memory pages' });
    caret.focus();
    fireEvent.keyDown(caret, { key: 'ArrowUp' });
    // The menu mounts a render after `open` flips (once it has a position), so
    // the focus effect used to run against nothing and focus stayed on the caret.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getAllByRole('menuitem').at(-1)),
    );
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    fireEvent.click(caret);
    await screen.findByRole('menu');
    expect(document.activeElement).not.toBe(screen.getAllByRole('menuitem')[0]);
  });

  it('opens on ArrowDown and closes on Escape', () => {
    render(<MemoryNavPill item={item({ menu: [alphabet()] })} />);
    const caret = screen.getByRole('button', { name: 'More Memory pages' });

    fireEvent.keyDown(caret, { key: 'ArrowDown' });
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('lights the whole pass while a companion page is the current one', () => {
    // The House button is not the current page, but the learner IS inside
    // Memory — a dark pass there reads as "you left".
    const { container } = render(
      <MemoryNavPill item={item({ active: false, menu: [alphabet({ active: true })] })} />,
    );
    const shell = container.querySelector('.app-header-memory-nav');
    expect(shell?.hasAttribute('data-family-active')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'More Memory pages' }));
    expect(
      screen.getByRole('menuitem', { name: /Memory alphabet/ }).getAttribute('aria-current'),
    ).toBe('page');
  });
});
