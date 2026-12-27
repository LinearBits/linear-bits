/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ColumnsBlock, TabsBlock } from './LayoutBlocks';
import type { Block } from '../types';

afterEach(cleanup);

describe('tabs block', () => {
  it('edits tab titles in fields that are not inside a <button>, and focus selects the tab', () => {
    const block = {
      id: 't1',
      type: 'tabs',
      content: '',
      props: {
        tabs: [
          { title: 'One', content: 'first' },
          { title: 'Two', content: 'second' },
        ],
      },
    } as Block;
    render(<TabsBlock block={block} onUpdate={vi.fn()} />);
    const second = screen.getByLabelText('Tab 2 title');
    expect(second.closest('button')).toBeNull();
    fireEvent.focus(second);
    expect(second.getAttribute('aria-current')).toBe('true');
    expect((screen.getByPlaceholderText('Tab content...') as HTMLTextAreaElement).value).toBe(
      'second',
    );
  });
});

describe('columns block', () => {
  const at = (props: Record<string, unknown>) =>
    ({ id: 'c', type: 'columns', content: '', props }) as Block;

  it('keeps the text of a column that is taken away', () => {
    const onUpdate = vi.fn();
    render(<ColumnsBlock block={at({ columns: 2, content: ['a', 'b'] })} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove column' }));
    expect(onUpdate).toHaveBeenCalledWith({ props: { columns: 1, content: ['a', 'b'] } });
  });

  it('draws a bad stored column count', () => {
    render(<ColumnsBlock block={at({ columns: -3 })} onUpdate={vi.fn()} />);
    expect(screen.getByText('2 columns')).toBeTruthy();
  });

  it('types into a real tab after a teammate removed the open one', () => {
    const onUpdate = vi.fn();
    const tabs = [
      { title: 'One', content: '1' },
      { title: 'Two', content: '2' },
    ];
    const { rerender } = render(<TabsBlock block={at({ tabs })} onUpdate={onUpdate} />);
    fireEvent.focus(screen.getByLabelText('Tab 2 title'));
    rerender(<TabsBlock block={at({ tabs: tabs.slice(0, 1) })} onUpdate={onUpdate} />);
    fireEvent.change(screen.getByLabelText('One content'), { target: { value: 'new' } });
    expect(onUpdate).toHaveBeenCalledWith({
      props: { tabs: [{ title: 'One', content: 'new' }] },
    });
  });
});
