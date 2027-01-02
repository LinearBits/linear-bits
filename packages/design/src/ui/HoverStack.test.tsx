import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HoverStack } from './HoverStack';

afterEach(cleanup);

describe('HoverStack', () => {
  it('renders compact stacked pills with overflow badge and expands on toggle', () => {
    const onClick = vi.fn();
    render(
      <HoverStack
        label="Assigned roles"
        maxCollapsed={2}
        items={[
          { id: 'r1', label: 'Company Admin', tone: 'warn', onClick },
          { id: 'r2', label: 'Store Manager', tone: 'accent' },
          { id: 'r3', label: 'POS Cashier', tone: 'good' },
          { id: 'r4', label: 'Accountant', tone: 'default' },
        ]}
      />,
    );

    const more = screen.getByRole('button', { name: /Show all 4 assigned roles/i });
    expect(more.textContent).toBe('+2');
    expect(more.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');

    // Expanded tray shows all 4 items and supports clicking interactive items.
    const adminBtns = screen.getAllByRole('button', { name: 'Company Admin' });
    fireEvent.click(adminBtns[0]!);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders color swatch dots and empty fallback cleanly', () => {
    const { rerender } = render(
      <HoverStack label="Colors" items={[]} empty={<span>None</span>} />,
    );
    expect(screen.getByText('None')).toBeTruthy();

    rerender(
      <HoverStack
        label="Colors"
        items={[
          { id: 'c1', label: 'Black', swatch: '#111827' },
          { id: 'c2', label: 'Beige', swatch: '#d6c7b2' },
        ]}
      />,
    );
    expect(screen.getByText('Black')).toBeTruthy();
    expect(screen.getByText('Beige')).toBeTruthy();
  });
});
