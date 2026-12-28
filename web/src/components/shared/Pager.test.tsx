/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Pager } from '@linearbits/shared/ui/Pager';

describe('Pager', () => {
  it('reads one-based and steps a page at a time', () => {
    const onPageChange = vi.fn();
    render(<Pager page={1} pageCount={3} onPageChange={onPageChange} label="Result pages" />);

    expect(screen.getByRole('navigation', { name: 'Result pages' })).toBeTruthy();
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(0);
  });

  it('disables the ends instead of stepping out of range', () => {
    const { rerender } = render(<Pager page={0} pageCount={2} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Previous page' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Next page' }).hasAttribute('disabled')).toBe(false);

    rerender(<Pager page={1} pageCount={2} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Next page' }).hasAttribute('disabled')).toBe(true);
  });

  it('renders nothing when there are no pages', () => {
    const { container } = render(<Pager page={0} pageCount={0} onPageChange={() => {}} />);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByText(/Page 1 of 0/)).toBeNull();
  });

  it('lets callers name the buttons for their own list', () => {
    render(
      <Pager
        page={0}
        pageCount={2}
        onPageChange={() => {}}
        previousLabel="Previous past bookings page"
        nextLabel="Next past bookings page"
      />,
    );
    expect(screen.getByRole('button', { name: 'Next past bookings page' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous past bookings page' })).toBeTruthy();
  });
});
