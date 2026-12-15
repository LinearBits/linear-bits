/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, type RefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IdeaBoardSearch } from './IdeaBoardSearch';
import type { IdeaNote } from './ideaBoardDocument';

afterEach(cleanup);

const hit = (id: string, title: string) =>
  ({ id, title, kind: 'text', status: 'open' }) as unknown as IdeaNote;

describe('IdeaBoardSearch', () => {
  it('is a combobox that points at the active hit', () => {
    const onPick = vi.fn();
    render(
      <IdeaBoardSearch
        query="two"
        onQueryChange={vi.fn()}
        hits={[hit('a', 'Two Sum'), hit('b', 'Two Pointers')]}
        onPick={onPick}
        pageTitleOf={() => null}
        inputRef={createRef<HTMLInputElement>() as RefObject<HTMLInputElement | null>}
      />,
    );
    const field = screen.getByRole('combobox', { name: 'Find a card' });
    const list = screen.getByRole('listbox', { name: 'Matching cards' });
    expect(field.getAttribute('aria-expanded')).toBe('true');
    expect(field.getAttribute('aria-controls')).toBe(list.id);
    const [first, second] = screen.getAllByRole('option');
    expect(field.getAttribute('aria-activedescendant')).toBe(first!.id);
    expect(first!.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(field.getAttribute('aria-activedescendant')).toBe(second!.id);
    expect(second!.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });
});
