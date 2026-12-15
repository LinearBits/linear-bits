/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameSearchInput } from './GameFilters';

describe('GameSearchInput', () => {
  afterEach(cleanup);

  it('offers a localized clear button only while there is a query', () => {
    const onChange = vi.fn<(value: string) => void>();
    const { rerender } = render(
      <GameSearchInput value="" onChange={onChange} label="ابحث" clearLabel="مسح" />,
    );
    expect(screen.queryByRole('button', { name: 'مسح' })).toBeNull();

    rerender(<GameSearchInput value="jig" onChange={onChange} label="ابحث" clearLabel="مسح" />);
    fireEvent.click(screen.getByRole('button', { name: 'مسح' }));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('keeps the search name and forwards the shortcut hint and ref', () => {
    const ref = { current: null as HTMLInputElement | null };
    render(
      <GameSearchInput
        size="sm"
        value=""
        onChange={vi.fn()}
        label="Search games"
        clearLabel="Clear"
        keyShortcut="/"
        inputRef={ref}
      />,
    );
    const input = screen.getByRole('searchbox', { name: 'Search games' });
    expect(input.getAttribute('aria-keyshortcuts')).toBe('/');
    expect(ref.current).toBe(input);
  });
});
