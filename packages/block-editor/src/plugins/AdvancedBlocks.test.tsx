/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '../types';
import { KanbanBlock } from './AdvancedBlocks';

describe('KanbanBlock', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('gives cards added in the same millisecond distinct ids', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    let block: Block = { id: 'k', type: 'kanban', content: '', props: {} };
    const onUpdate = (updates: Partial<Block>) => {
      block = { ...block, ...updates };
    };
    const { rerender } = render(<KanbanBlock block={block} onUpdate={onUpdate} />);
    fireEvent.click(screen.getAllByText('Add Card')[0]!);
    rerender(<KanbanBlock block={block} onUpdate={onUpdate} />);
    fireEvent.click(screen.getAllByText('Add Card')[0]!);
    const columns = block.props?.columns as Array<{ cards: Array<{ id: string }> }>;
    const ids = columns[0]!.cards.map((card) => card.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('moves a card to the next column with a button and stops at the last one', () => {
    const block: Block = {
      id: 'k',
      type: 'kanban',
      content: '',
      props: {
        columns: [
          { id: 'a', title: 'To Do', cards: [{ id: '1', title: 'Write' }] },
          { id: 'b', title: 'Done', cards: [{ id: '2', title: 'Ship' }] },
        ],
      },
    };
    const onUpdate = vi.fn<(updates: Partial<Block>) => void>();
    render(<KanbanBlock block={block} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move card Write to the next column' }));
    const columns = onUpdate.mock.calls[0]![0].props?.columns as Array<{
      cards: Array<{ id: string }>;
    }>;
    expect(columns.map((column) => column.cards.map((card) => card.id))).toEqual([[], ['2', '1']]);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Move card Ship to the next column' })
        .disabled,
    ).toBe(true);
  });
});
