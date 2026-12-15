/**
 * @vitest-environment happy-dom
 *
 * Guard test: SortableRow must opt out of React Flow node drag/pan so
 * dnd-kit block reordering does not move the parent canvas node, and
 * `handle` mode must move the drag activator off the row onto SortableGrip
 * so Enter/Space on nested controls is not claimed by the KeyboardSensor.
 */
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { SortableGrip, SortableRow } from './sortable';

vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({
    attributes: { role: 'button', tabIndex: 0, 'aria-roledescription': 'sortable' },
    listeners: {},
    setNodeRef: () => undefined,
    setActivatorNodeRef: () => undefined,
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));

describe('SortableRow guard', () => {
  it('renders with nodrag and nopan so React Flow ignores pointer drags', () => {
    const { container } = render(createElement(SortableRow, { id: 'block-1', children: 'Block' }));
    const row = container.firstElementChild;
    expect(row).not.toBeNull();
    expect(row!.className).toContain('nodrag');
    expect(row!.className).toContain('nopan');
  });

  it('spreads the drag activator on the row by default', () => {
    const { container } = render(createElement(SortableRow, { id: 'block-1', children: 'Block' }));
    const row = container.firstElementChild!;
    expect(row.getAttribute('role')).toBe('button');
    expect(row.getAttribute('tabindex')).toBe('0');
  });

  it('moves the drag activator onto SortableGrip in handle mode', () => {
    const { container } = render(
      createElement(SortableRow, {
        id: 'block-1',
        handle: true,
        children: createElement(SortableGrip, { className: 'grip', children: 'Grip' }),
      }),
    );
    const row = container.firstElementChild!;
    expect(row.getAttribute('role')).toBeNull();
    expect(row.getAttribute('tabindex')).toBeNull();
    const grip = row.querySelector('.grip')!;
    expect(grip.getAttribute('role')).toBe('button');
    expect(grip.getAttribute('tabindex')).toBe('0');
  });
});
