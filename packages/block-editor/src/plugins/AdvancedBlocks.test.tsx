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
});
