/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SearchHitKind, SearchSection } from '@/lib/search';
import { matchesSearchScope, SearchCategoryFilter } from './SearchCategoryFilter';

afterEach(cleanup);

function results(...kinds: SearchHitKind[]): SearchSection[] {
  return [
    {
      id: 'matches',
      label: 'Matches',
      hits: kinds.map((kind, i) => ({ kind, id: String(i), title: kind, score: 1 })),
    },
  ];
}

it('counts the actual result kinds, including mixed sections, with keyboard focus and activation', () => {
  const choose = vi.fn();
  render(
    <SearchCategoryFilter
      sections={results('erp_order', 'erp_employee', 'job_application', 'company', 'course')}
      selected="all"
      onSelect={choose}
    />,
  );
  const all = screen.getByRole('button', { name: 'All 5' });
  const erp = screen.getByRole('button', { name: 'ERP records 2' });
  const jobs = screen.getByRole('button', { name: 'Jobs 2' });
  expect(screen.queryByRole('button', { name: /problems/i })).toBeNull();
  fireEvent.keyDown(all, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(erp);
  fireEvent.keyDown(erp, { key: 'End' });
  expect(document.activeElement).toBe(jobs);
  fireEvent.click(jobs);
  expect(choose).toHaveBeenCalledWith('jobs');
});

it('retains an escape from a selected scope when a query returns no matches', () => {
  const choose = vi.fn();
  render(<SearchCategoryFilter selected="erp" sections={[]} onSelect={choose} />);
  fireEvent.click(screen.getByRole('button', { name: /Search all categories/ }));
  expect(choose).toHaveBeenCalledWith('all');
  expect(matchesSearchScope('erp', 'erp_document')).toBe(true);
  expect(matchesSearchScope('erp', 'ticket')).toBe(false);
  expect(matchesSearchScope('jobs', 'erp_employee')).toBe(false);
  expect(matchesSearchScope('action', 'effect')).toBe(true);
});

it('omits the filter strip for results that all share the same scope', () => {
  const { container } = render(
    <SearchCategoryFilter
      selected="all"
      sections={results('erp_order', 'erp_invoice')}
      onSelect={vi.fn()}
    />,
  );
  expect(container.childElementCount).toBe(0);
});
