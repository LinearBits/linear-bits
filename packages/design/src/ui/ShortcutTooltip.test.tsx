// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ButtonTooltip,
  describeShortcut,
  detectShortcutPlatform,
  formatShortcutKeys,
  ShortcutBadge,
  ShortcutTooltip,
  toAriaKeyShortcuts,
} from './ShortcutTooltip';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function hoverAndReveal(el: HTMLElement) {
  vi.useFakeTimers();
  fireEvent.mouseEnter(el.closest('.design-tooltip')!);
  act(() => {
    vi.advanceTimersByTime(300);
  });
  return document.body.querySelector('.design-tooltip__bubble--portal');
}

describe('formatShortcutKeys', () => {
  it('maps modifiers per platform and uppercases single characters', () => {
    expect(formatShortcutKeys(['mod', 'shift', 'k'], 'mac')).toEqual(['⌘', '⇧', 'K']);
    expect(formatShortcutKeys(['mod', 'shift', 'k'], 'other')).toEqual(['Ctrl', 'Shift', 'K']);
    expect(formatShortcutKeys(['alt', 'enter'], 'mac')).toEqual(['⌥', '↵']);
    expect(formatShortcutKeys(['Option', 'Return', 'esc', 'up'], 'other')).toEqual([
      'Alt',
      '↵',
      'Esc',
      '↑',
    ]);
    expect(formatShortcutKeys(['cmd', 'F5'], 'other')).toEqual(['Win', 'F5']);
  });

  it('detects the platform from navigator and falls back to other', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: '' });
    expect(detectShortcutPlatform()).toBe('mac');
    expect(formatShortcutKeys(['mod', 'k'])).toEqual(['⌘', 'K']);
    vi.stubGlobal('navigator', { platform: 'Win32', userAgent: 'Windows NT' });
    expect(detectShortcutPlatform()).toBe('other');
    vi.stubGlobal('navigator', undefined);
    expect(detectShortcutPlatform()).toBe('other');
  });

  it('builds spoken descriptions and aria-keyshortcuts values', () => {
    expect(describeShortcut(['mod', 'k'], 'mac')).toBe('Command K');
    expect(describeShortcut(['mod', 'k'], 'other')).toBe('Control K');
    expect(describeShortcut([['g'], ['t']], 'mac')).toBe('G then T');
    expect(toAriaKeyShortcuts(['mod', 'shift', 'p'], 'mac')).toBe('Meta+Shift+P');
    expect(toAriaKeyShortcuts(['mod', 'enter'], 'other')).toBe('Control+Enter');
    expect(toAriaKeyShortcuts([['g'], ['t']], 'mac')).toBeUndefined();
    expect(toAriaKeyShortcuts([['mod', 's']], 'mac')).toBe('Meta+S');
  });
});

describe('ShortcutBadge', () => {
  it('renders keys through KeyboardShortcut with a screen-reader spelling', () => {
    const { container } = render(
      <ShortcutBadge keys={['mod', 'k']} platform="mac" variant="keycaps" />,
    );
    const caps = Array.from(container.querySelectorAll('kbd')).map((k) => k.textContent);
    expect(caps).toEqual(['⌘', 'K']);
    expect(
      container.querySelector('[aria-hidden="true"]')?.contains(container.querySelector('kbd')),
    ).toBe(true);
    expect(container.querySelector('.sr-only')?.textContent).toBe('Command K');
  });

  it('separates sequence steps with "then"', () => {
    const { container } = render(<ShortcutBadge keys={[['g'], ['t']]} platform="other" />);
    expect(container.querySelectorAll('[data-slot="keyboard-shortcut"]')).toHaveLength(2);
    expect(container.textContent).toContain('then');
  });
});

describe('ShortcutTooltip', () => {
  it('shows label and keys in the bubble and adds aria-keyshortcuts to the trigger', () => {
    render(
      <ShortcutTooltip label="Search" keys={['mod', 'k']} platform="mac">
        <button tabIndex={0} type="button">
          Find
        </button>
      </ShortcutTooltip>,
    );
    const trigger = screen.getByRole('button', { name: 'Find' });
    expect(trigger.getAttribute('aria-keyshortcuts')).toBe('Meta+K');
    const bubble = hoverAndReveal(trigger);
    expect(bubble?.textContent).toContain('Search');
    expect(bubble?.querySelector('[data-slot="shortcut-badge"]')).toBeTruthy();
  });

  it('keeps a trigger-provided aria-keyshortcuts', () => {
    render(
      <ShortcutTooltip label="Save" keys={['mod', 's']} platform="other">
        <button tabIndex={0} type="button" aria-keyshortcuts="F2">
          Save
        </button>
      </ShortcutTooltip>,
    );
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('aria-keyshortcuts')).toBe(
      'F2',
    );
  });
});

describe('ButtonTooltip', () => {
  it('names an icon-only button from its tooltip and exposes the shortcut', () => {
    const onClick = vi.fn();
    render(
      <ButtonTooltip
        tooltip="Refresh"
        shortcut={['mod', 'r']}
        platform="other"
        icon={<svg />}
        onClick={onClick}
      />,
    );
    const button = screen.getByRole('button', { name: 'Refresh' });
    expect(button.getAttribute('aria-keyshortcuts')).toBe('Control+R');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    const bubble = hoverAndReveal(button);
    expect(bubble?.textContent).toContain('Refresh');
  });

  it('prefers an explicit aria-label', () => {
    render(<ButtonTooltip tooltip="Refresh data" aria-label="Refresh" icon={<svg />} />);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });

  it('stays focusable but inert when disabled, unless opted out', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <ButtonTooltip tooltip="Delete" icon={<svg />} disabled onClick={onClick} />,
    );
    let button = screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    rerender(
      <ButtonTooltip
        tooltip="Delete"
        icon={<svg />}
        disabled
        focusableWhenDisabled={false}
        onClick={onClick}
      />,
    );
    button = screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});
