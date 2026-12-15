/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  it('moves focus into the menu when the caret opens it from the keyboard', async () => {
    render(<HeaderSplitNav item={item} trigger={<button type="button">Interviews</button>} />);
    const caret = screen.getByRole('button', { name: 'More Interviews pages' });
    caret.focus();
    fireEvent.keyDown(caret, { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('menuitem')[0]));
  });

  it('leaves focus alone when the caret is clicked', async () => {
    render(<HeaderSplitNav item={item} trigger={<button type="button">Interviews</button>} />);
    const caret = screen.getByRole('button', { name: 'More Interviews pages' });
    caret.focus();
    fireEvent.click(caret);
    await screen.findAllByRole('menuitem');
    expect(document.activeElement).toBe(caret);
  });
});
