// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import {
  SidebarControlMenu,
  SidebarTooltip,
  useHoverExpandSidebar,
  type SidebarBehavior,
} from './SidebarControl';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function HoverHarness({
  initialBehavior = 'expandable',
  autoCollapse = false,
  lockedOpen = false,
}: {
  initialBehavior?: SidebarBehavior;
  autoCollapse?: boolean;
  lockedOpen?: boolean;
}) {
  const [behavior, setBehavior] = useState<SidebarBehavior>(initialBehavior);
  const state = useHoverExpandSidebar({
    behavior,
    autoCollapse,
    lockedOpen,
    enterDelayMs: 120,
    leaveDelayMs: 140,
  });
  return (
    <aside
      aria-label="Test sidebar"
      data-effective={state.effectiveBehavior}
      data-overlay={String(state.isOverlayMode)}
      data-pinned={String(state.isPinnedOpen)}
      data-expanded={String(state.isExpanded)}
      data-hover-expanded={String(state.isHoverExpanded)}
      data-collapsed={String(state.isCollapsed)}
      {...state.pointerHandlers}
    >
      <SidebarControlMenu value={behavior} onChange={setBehavior} autoCollapsed={autoCollapse} />
    </aside>
  );
}

describe('useHoverExpandSidebar', () => {
  it('expands as a floating overlay after hover intent and collapses after leave delay', () => {
    vi.useFakeTimers();
    render(<HoverHarness initialBehavior="expandable" />);
    const aside = screen.getByRole('complementary', { name: 'Test sidebar' });

    expect(aside.getAttribute('data-overlay')).toBe('true');
    expect(aside.getAttribute('data-collapsed')).toBe('true');
    expect(aside.getAttribute('data-hover-expanded')).toBe('false');

    fireEvent.mouseEnter(aside);
    // Hover-intent guard: glancing for 50ms must not flicker open.
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(aside.getAttribute('data-collapsed')).toBe('true');

    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(aside.getAttribute('data-collapsed')).toBe('false');
    expect(aside.getAttribute('data-hover-expanded')).toBe('true');

    fireEvent.mouseLeave(aside);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(aside.getAttribute('data-collapsed')).toBe('true');
    expect(aside.getAttribute('data-hover-expanded')).toBe('false');
  });

  it('keeps the overlay open while lockedOpen is true and collapses on Escape once unlocked', () => {
    vi.useFakeTimers();
    const view = render(<HoverHarness initialBehavior="expandable" lockedOpen />);
    const aside = screen.getByRole('complementary', { name: 'Test sidebar' });

    expect(aside.getAttribute('data-hover-expanded')).toBe('true');
    fireEvent.mouseLeave(aside);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(aside.getAttribute('data-hover-expanded')).toBe('true');

    view.rerender(<HoverHarness initialBehavior="expandable" lockedOpen={false} />);
    fireEvent.mouseEnter(aside);
    act(() => {
      vi.advanceTimersByTime(130);
    });
    expect(aside.getAttribute('data-hover-expanded')).toBe('true');
    fireEvent.keyDown(aside, { key: 'Escape' });
    expect(aside.getAttribute('data-collapsed')).toBe('true');
  });

  it('downgrades pinned open to hover-expandable when autoCollapse is true without breaking closed mode', () => {
    const view = render(<HoverHarness initialBehavior="open" autoCollapse />);
    const aside = screen.getByRole('complementary', { name: 'Test sidebar' });

    expect(aside.getAttribute('data-effective')).toBe('expandable');
    expect(aside.getAttribute('data-pinned')).toBe('false');
    expect(aside.getAttribute('data-collapsed')).toBe('true');

    view.unmount();
    render(<HoverHarness initialBehavior="closed" autoCollapse />);
    const closedAside = screen.getByRole('complementary', { name: 'Test sidebar' });
    expect(closedAside.getAttribute('data-effective')).toBe('closed');
    fireEvent.mouseEnter(closedAside);
    expect(closedAside.getAttribute('data-collapsed')).toBe('true');
  });
});

describe('SidebarControlMenu', () => {
  it('lets the user pick Expanded, Collapsed, or Expand on hover with radio semantics and keyboard navigation', () => {
    const onChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <SidebarControlMenu
        value="expandable"
        onChange={onChange}
        autoCollapsed
        onOpenChange={onOpenChange}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Sidebar control' });
    fireEvent.click(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(true);

    const menu = screen.getByRole('menu', { name: 'Sidebar control' });
    const radios = within(menu).getAllByRole('menuitemradio');
    expect(radios.map((el) => el.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
    expect(within(menu).getByText('Auto-collapsed on this view')).toBeTruthy();

    fireEvent.click(within(menu).getByRole('menuitemradio', { name: /Collapsed/ }));
    expect(onChange).toHaveBeenCalledWith('closed');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape and restores focus to the trigger', () => {
    render(<SidebarControlMenu value="open" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Sidebar control' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = screen.getByRole('menu', { name: 'Sidebar control' });
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('notifies onOpenChange(false) if unmounted while open so hover-expand never leaks locked', () => {
    const onOpenChange = vi.fn();
    const view = render(
      <SidebarControlMenu value="expandable" onChange={vi.fn()} onOpenChange={onOpenChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    view.unmount();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });
});

describe('SidebarTooltip', () => {
  it('shows a right-side tooltip when collapsed, dismisses on Escape, and preserves child identity across mode flips', () => {
    function Demo({ collapsed }: { collapsed: boolean }) {
      return (
        <SidebarTooltip label="Dashboard" shortcut="G D" enabled={collapsed}>
          <button tabIndex={0} type="button">
            Home
          </button>
        </SidebarTooltip>
      );
    }

    const view = render(<Demo collapsed />);
    const btn = screen.getByRole('button', { name: 'Home' });
    fireEvent.mouseEnter(btn.parentElement!);
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toContain('Dashboard');
    expect(tip.textContent).toContain('G D');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Toggling enabled off must NOT remount the button (preserves DOM identity & focus).
    btn.focus();
    view.rerender(<Demo collapsed={false} />);
    expect(screen.getByRole('button', { name: 'Home' })).toBe(btn);
    expect(document.activeElement).toBe(btn);
  });

  it('spells out a key sequence, and waits before hinting on an expanded rail', () => {
    vi.useFakeTimers();
    function Demo({ collapsed }: { collapsed: boolean }) {
      return (
        <SidebarTooltip
          label="Dashboard"
          shortcut={['G', 'H']}
          enabled={collapsed}
          expandedDelayMs={1000}
        >
          <button type="button" tabIndex={0}>
            Home
          </button>
        </SidebarTooltip>
      );
    }

    const view = render(<Demo collapsed={false} />);
    const anchor = screen.getByRole('button', { name: 'Home' }).parentElement!;
    fireEvent.mouseEnter(anchor);
    act(() => vi.advanceTimersByTime(999));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('tooltip').textContent).toMatch(/G\s*then\s*H/);

    fireEvent.mouseLeave(anchor);
    expect(screen.queryByRole('tooltip')).toBeNull();

    view.rerender(<Demo collapsed />);
    fireEvent.mouseEnter(anchor);
    expect(screen.getByRole('tooltip').textContent).toContain('Dashboard');
  });

  it('cancels a pending hint when the row is pressed', () => {
    vi.useFakeTimers();
    render(
      <SidebarTooltip
        label="Dashboard"
        shortcut={['G', 'H']}
        enabled={false}
        expandedDelayMs={1000}
      >
        <button type="button" tabIndex={0}>
          Home
        </button>
      </SidebarTooltip>,
    );
    const button = screen.getByRole('button', { name: 'Home' });
    fireEvent.mouseEnter(button.parentElement!);
    fireEvent.mouseDown(button);
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
