// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BookSectionShelf, estimateReadingTime, filterSections } from './BookSectionShelf';

const sections = [
  { id: 'reference', label: 'Reference', detail: '3 blocks', controlsId: 'left-page' },
  { id: 'practice', label: 'Practice', detail: '4 blocks', controlsId: 'right-page' },
  { id: 'review', label: 'Review', detail: '2 blocks', controlsId: 'review-page' },
] as const;

describe('BookSectionShelf', () => {
  it('exposes page details, location, progress, and step controls', () => {
    const { container } = render(
      <BookSectionShelf sections={sections} ariaLabel="Lesson pages" context="Java · 7 min" />,
    );

    expect(screen.getByRole('navigation', { name: 'Lesson pages' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Page choices' })).toBeTruthy();
    expect(container.querySelector('.book-section-shelf__leaf--left')).toBeTruthy();
    expect(container.querySelector('.book-section-shelf__leaf--right')).toBeTruthy();
    expect(screen.getByText('Java · 7 min')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reference/ }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('button', { name: /Reference/ }).getAttribute('aria-controls')).toBe(
      'left-page',
    );
    expect(
      (screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      screen.getByRole('progressbar', { name: 'Page position' }).getAttribute('aria-valuenow'),
    ).toBe('1');

    const practice = screen.getByRole('button', { name: /Practice/ });
    const focus = vi.spyOn(practice, 'focus');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(practice.getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(practice);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(
      screen.getByRole('progressbar', { name: 'Page position' }).getAttribute('aria-valuenow'),
    ).toBe('2');
  });

  it('splits sections across left and right leaves', () => {
    const { container } = render(<BookSectionShelf sections={sections} ariaLabel="Book pages" />);

    const left = container.querySelector('.book-section-shelf__leaf--left');
    const right = container.querySelector('.book-section-shelf__leaf--right');
    expect(left?.textContent).toMatch(/Reference/);
    expect(left?.textContent).toMatch(/Practice/);
    expect(left?.textContent).not.toMatch(/Review/);
    expect(right?.textContent).toMatch(/Review/);
    expect(right?.textContent).toMatch(/1\/3/);
  });

  it('supports roving arrow, Home, and End keyboard navigation', () => {
    const onSectionChange = vi.fn();
    render(
      <BookSectionShelf
        sections={sections}
        ariaLabel="Book pages"
        onSectionChange={onSectionChange}
      />,
    );

    const first = screen.getByRole('button', { name: /Reference/ });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(onSectionChange).not.toHaveBeenCalled();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Practice/ }));
    expect(onSectionChange).toHaveBeenLastCalledWith(sections[1]);

    fireEvent.keyDown(screen.getByRole('button', { name: /Practice/ }), { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Review/ }));

    fireEvent.keyDown(screen.getByRole('button', { name: /Review/ }), { key: 'Home' });
    expect(document.activeElement).toBe(first);
  });

  it('resets to the first page when a new book opens', () => {
    const { rerender } = render(
      <BookSectionShelf sections={sections} ariaLabel="Book pages" resetKey="lesson-a" />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Review/ }));

    rerender(<BookSectionShelf sections={sections} ariaLabel="Book pages" resetKey="lesson-b" />);

    expect(screen.getByRole('button', { name: /Reference/ }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('preserves page numbers when filtering and waits for a real selection', () => {
    const changed = vi.fn();
    render(
      <BookSectionShelf
        sections={sections}
        ariaLabel="Pages"
        searchable
        onSectionChange={changed}
      />,
    );
    const search = screen.getByRole('textbox');
    fireEvent.change(search, { target: { value: 'practice' } });
    const match = screen.getByRole('button', { name: /Practice/ });
    expect(match.tabIndex).toBe(0);
    expect(match.hasAttribute('aria-current')).toBe(false);
    expect(match.textContent).toContain('2');
    expect(screen.getByText('1 match')).toBeTruthy();
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(changed).toHaveBeenCalledWith(sections[1]);
    expect(match.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('3');
  });

  it('reverses only horizontal arrows in RTL and preserves browser shortcuts', () => {
    const changed = vi.fn();
    render(<BookSectionShelf sections={sections} ariaLabel="Pages" onSectionChange={changed} />);
    screen.getByRole('group', { name: 'Page choices' }).style.direction = 'rtl';
    const first = screen.getByRole('button', { name: /Reference/ });
    expect(fireEvent.keyDown(first, { key: 'ArrowLeft', altKey: true })).toBe(true);
    expect(changed).not.toHaveBeenCalled();
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(changed).toHaveBeenLastCalledWith(sections[1]);
    fireEvent.keyDown(screen.getByRole('button', { name: /Practice/ }), { key: 'ArrowDown' });
    expect(changed).toHaveBeenLastCalledWith(sections[2]);
  });

  it('calculates reading time from word count accurately', () => {
    expect(estimateReadingTime(0)).toBe(0);
    expect(estimateReadingTime(-10)).toBe(0);
    expect(estimateReadingTime(100)).toBe(1);
    expect(estimateReadingTime(200)).toBe(1);
    expect(estimateReadingTime(201)).toBe(2);
    expect(estimateReadingTime(500)).toBe(3);
    expect(estimateReadingTime(1000, 250)).toBe(4);
  });

  it('filters sections with case-insensitive multi-token query', () => {
    const matched = filterSections(sections, 'rev 2');
    expect(matched).toHaveLength(1);
    expect(matched[0]?.id).toBe('review');

    expect(filterSections(sections, '   ')).toHaveLength(3);
    expect(filterSections(sections, 'nonexistent')).toHaveLength(0);
  });

  it('reserves caret keys for search and opens the visible section on Enter', () => {
    const changed = vi.fn();
    render(
      <BookSectionShelf
        sections={sections}
        ariaLabel="Searchable pages"
        searchable
        onSectionChange={changed}
      />,
    );
    const search = screen.getByRole('textbox', { name: 'Search sections' });
    search.focus();
    fireEvent.keyDown(search, { key: 'End' });
    fireEvent.keyDown(search, { key: 'ArrowRight' });
    expect(changed).not.toHaveBeenCalled();
    fireEvent.change(search, { target: { value: 'practice' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(changed).toHaveBeenCalledWith(sections[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear section search' }));
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('button', { name: /Practice/ }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('has no invalid page position or enabled next step for an empty search and resets between books', () => {
    const shelf = (key: string) => (
      <BookSectionShelf sections={sections} ariaLabel="Pages" resetKey={key} searchable />
    );
    const { rerender } = render(shelf('first'));
    const search = screen.getByRole<HTMLInputElement>('textbox', { name: 'Search sections' });
    fireEvent.change(search, { target: { value: 'missing' } });
    expect(screen.getByText('No matches')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next page' }).disabled).toBe(
      true,
    );
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search.value).toBe('');
    fireEvent.change(search, { target: { value: 'review' } });
    rerender(shelf('second'));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Search sections' }).value).toBe(
      '',
    );
    expect(screen.getByRole('button', { name: /Reference/ }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('supports interactive search filtering and clear button', () => {
    render(<BookSectionShelf sections={sections} ariaLabel="Searchable pages" searchable />);

    const searchInput = screen.getByRole('textbox', { name: 'Search sections' });
    expect(searchInput).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reference/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Practice/ })).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: 'prac' } });
    expect(screen.queryByRole('button', { name: /Reference/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Practice/ })).toBeTruthy();

    const clearBtn = screen.getByRole('button', { name: 'Clear section search' });
    fireEvent.click(clearBtn);
    expect(screen.getByRole('button', { name: /Reference/ })).toBeTruthy();
  });
});
