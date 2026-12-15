/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabsBlock } from './LayoutBlocks';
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
