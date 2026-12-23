// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SelectionListState } from './SelectionListState';

afterEach(cleanup);

describe('SelectionListState', () => {
  it('loading renders skeleton rows with aria-busy and a hidden status', () => {
    const { container } = render(<SelectionListState state="loading" loadingRows={4} />);
    const root = container.querySelector('[data-slot="selection-list-state"]');
    expect(root?.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelectorAll('[data-slot="selection-list-skeleton-row"]')).toHaveLength(4);
    expect(screen.getByRole('status').textContent).toBe('Loading options');
  });

  it('loading clamps loadingRows to at least one row', () => {
    const { container } = render(
      <SelectionListState state="loading" loadingRows={0} loadingLabel="Loading tables" />,
    );
    expect(container.querySelectorAll('[data-slot="selection-list-skeleton-row"]')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('Loading tables');
  });

  it('error uses role="alert" and calls onRetry', () => {
    const onRetry = vi.fn();
    render(
      <SelectionListState state="error" errorMessage="Could not load schemas" onRetry={onRetry} />,
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Could not load schemas');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('error hides the retry button without onRetry', () => {
    render(<SelectionListState state="error" />);
    expect(screen.getByRole('alert').textContent).toContain('Unable to load options');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('empty shows muted text and an optional action; forwards ref', () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <SelectionListState
        ref={ref}
        state="empty"
        emptyMessage="No buckets yet"
        emptyAction={
          <button tabIndex={0} type="button">
            Create bucket
          </button>
        }
      />,
    );
    const status = screen.getByRole('status');
    expect(status).toBe(ref.current);
    expect(status.className).toContain('text-ink3');
    expect(status.textContent).toContain('No buckets yet');
    expect(screen.getByRole('button', { name: 'Create bucket' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
