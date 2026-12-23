/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CompassIcon, Gamepad2Icon, LayoutGridIcon, ShieldCheckIcon } from 'lucide-react';
import { ToolsNavPill } from './ToolsNavPill';
import type { NavItem } from './navItems';

const toolsItem = (overrides: Partial<NavItem> = {}): NavItem => ({
  id: 'tools',
  label: 'More Tools',
  icon: CompassIcon,
  skin: 'tools',
  tier: 'secondary',
  active: false,
  onSelect: vi.fn(),
  menuLabel: 'More tools & workspaces',
  menu: [
    {
      id: 'dojo',
      label: 'Algorithm Arcade',
      menuGroup: 'Practice & Arcade',
      description: 'Pattern games & drills',
      badge: '02 Rebuild',
      icon: Gamepad2Icon,
      active: false,
      onSelect: vi.fn(),
    },
    {
      id: 'interviews',
      label: 'Mock Interviews & Collab',
      menuGroup: 'Rehearse & Reference',
      description: 'Shared board & live rooms',
      badge: '04 Prove',
      icon: LayoutGridIcon,
      active: true,
      onSelect: vi.fn(),
    },
    {
      id: 'admin',
      label: 'Admin Panel',
      menuGroup: 'Operator',
      badge: 'Admin',
      icon: ShieldCheckIcon,
      active: false,
      onSelect: vi.fn(),
    },
  ],
  ...overrides,
});

describe('ToolsNavPill', () => {
  it('renders a secondary More Tools trigger and keeps focus on the trigger on pointer click', () => {
    render(<ToolsNavPill item={toolsItem()} />);
    const trigger = screen.getByRole('button', { name: 'More Tools' });
    expect(trigger.getAttribute('data-tier')).toBe('secondary');
    expect(trigger.getAttribute('data-skin')).toBe('tools');
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.focus();
    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = screen.getByRole('menu', { name: 'More tools & workspaces' });
    expect(document.activeElement).toBe(trigger);
    expect(menu.querySelectorAll('hr').length).toBe(2);
    expect(within(menu).getByText('Practice & Arcade')).toBeTruthy();
    expect(within(menu).getByText('Rehearse & Reference')).toBeTruthy();
    expect(within(menu).getByText('Operator')).toBeTruthy();
    expect(
      within(menu)
        .getByRole('menuitem', { name: /Mock Interviews/ })
        .getAttribute('aria-current'),
    ).toBe('page');
  });

  it.each(['ArrowDown', 'Enter'])(
    'opens with %s, allows roving arrow navigation, and restores focus on Escape',
    async (key) => {
      render(<ToolsNavPill item={toolsItem()} />);
      const trigger = screen.getByRole('button', { name: 'More Tools' });
      trigger.focus();

      fireEvent.keyDown(trigger, { key });
      const menu = screen.getByRole('menu');
      const items = within(menu).getAllByRole('menuitem');
      await vi.waitFor(() => expect(document.activeElement).toBe(items[0]));

      fireEvent.keyDown(menu, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(items[1]);

      fireEvent.keyDown(items[1]!, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    },
  );

  it('calls the chosen tool action and closes the menu', () => {
    const onDojo = vi.fn();
    const base = toolsItem();
    base.menu![0]!.onSelect = onDojo;
    render(<ToolsNavPill item={base} />);

    fireEvent.click(screen.getByRole('button', { name: 'More Tools' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Algorithm Arcade/ }));

    expect(onDojo).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('dismisses a pointer-open menu when focus moves to another header control', () => {
    render(
      <>
        <ToolsNavPill item={toolsItem()} />
        <button tabIndex={0} type="button">
          Next control
        </button>
      </>,
    );
    const trigger = screen.getByRole('button', { name: 'More Tools' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();

    const next = screen.getByRole('button', { name: 'Next control' });
    fireEvent.blur(trigger, { relatedTarget: next });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('renders compact icon-only trigger when iconOnly is set', () => {
    render(<ToolsNavPill item={toolsItem()} iconOnly />);
    const trigger = screen.getByRole('button', { name: 'More Tools' });
    expect(trigger.className).toMatch(/app-header-nav__pill--icon/);
    expect(trigger.getAttribute('title')).toBe('More Tools');
    expect(trigger.textContent).toBe('');
  });
});
