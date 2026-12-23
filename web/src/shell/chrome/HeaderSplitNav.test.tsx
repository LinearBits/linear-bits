/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryHouseIcon } from './HeaderWayfindingIcons';
import { HeaderSplitNav } from './HeaderSplitNav';
import type { NavItem } from './navItems';

const page = (id: string, label: string): NavItem => ({
  id,
  label,
  icon: MemoryHouseIcon,
  active: false,
  onSelect: vi.fn(),
});

const item: NavItem = {
  id: 'interviews',
  label: 'Interviews',
  icon: MemoryHouseIcon,
  active: false,
  onSelect: vi.fn(),
  menu: [page('practice', 'Practice'), page('schedule', 'Schedule')],
};

describe('HeaderSplitNav', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('moves focus into the menu when the caret opens it from the keyboard', async () => {
    render(
      <HeaderSplitNav
        item={item}
        trigger={
          <button tabIndex={0} type="button">
            Interviews
          </button>
        }
      />,
    );
    const caret = screen.getByRole('button', { name: 'More Interviews pages' });
    caret.focus();
    fireEvent.keyDown(caret, { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('menuitem')[0]));
  });

  it('leaves focus alone when the caret is clicked', async () => {
    render(
      <HeaderSplitNav
        item={item}
        trigger={
          <button tabIndex={0} type="button">
            Interviews
          </button>
        }
      />,
    );
    const caret = screen.getByRole('button', { name: 'More Interviews pages' });
    caret.focus();
    fireEvent.click(caret);
    await screen.findAllByRole('menuitem');
    expect(document.activeElement).toBe(caret);
  });

  it('expands on mouse hover and stays open when moving into the panel', () => {
    vi.useFakeTimers();
    const { container } = render(
      <HeaderSplitNav
        item={item}
        trigger={
          <button tabIndex={0} type="button">
            Interviews
          </button>
        }
      />,
    );
    const shell = container.querySelector('.app-header-split-nav')!;

    fireEvent.pointerEnter(shell, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    const menu = screen.getByRole('menu', { name: 'More Interviews pages' });
    expect(menu).toBeTruthy();

    fireEvent.pointerLeave(shell, { pointerType: 'mouse' });
    fireEvent.pointerEnter(menu, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('menu', { name: 'More Interviews pages' })).toBeTruthy();

    fireEvent.pointerLeave(menu, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes the open menu when a neighbouring one opens', async () => {
    const other: NavItem = { ...item, id: 'mastery', label: 'Mastery' };
    render(
      <>
        <HeaderSplitNav
          item={item}
          trigger={
            <button type="button" tabIndex={0}>
              Interviews
            </button>
          }
        />
        <HeaderSplitNav
          item={other}
          trigger={
            <button type="button" tabIndex={0}>
              Mastery
            </button>
          }
        />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More Interviews pages' }));
    await screen.findByRole('menu', { name: 'More Interviews pages' });
    fireEvent.click(screen.getByRole('button', { name: 'More Mastery pages' }));
    await screen.findByRole('menu', { name: 'More Mastery pages' });
    expect(screen.getAllByRole('menu')).toHaveLength(1);
  });

  it('pins a hover-opened menu open when the caret is clicked', () => {
    vi.useFakeTimers();
    const { container } = render(
      <HeaderSplitNav
        item={item}
        trigger={
          <button tabIndex={0} type="button">
            Interviews
          </button>
        }
      />,
    );
    const shell = container.querySelector('.app-header-split-nav')!;
    const caret = screen.getByRole('button', { name: 'More Interviews pages' });

    fireEvent.pointerEnter(shell, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(caret);
    fireEvent.pointerLeave(shell, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(caret);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('ignores touch pointer enter so taps rely on click', () => {
    vi.useFakeTimers();
    const { container } = render(
      <HeaderSplitNav
        item={item}
        trigger={
          <button tabIndex={0} type="button">
            Interviews
          </button>
        }
      />,
    );
    const shell = container.querySelector('.app-header-split-nav')!;

    fireEvent.pointerEnter(shell, { pointerType: 'touch' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
