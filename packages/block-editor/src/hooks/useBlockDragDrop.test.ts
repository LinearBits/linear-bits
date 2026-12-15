import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { DropResult } from '@hello-pangea/dnd';
import { useBlockDragDrop } from './useBlockDragDrop';
import type { Block } from '../types';

const block = (id: string) => ({ id, type: 'paragraph', content: id }) as unknown as Block;

function dropOnto(blocks: Block[], result: Partial<DropResult>): Block[] {
  let next = blocks;
  const { result: hook } = renderHook(() =>
    useBlockDragDrop((update) => {
      next = typeof update === 'function' ? update(next) : update;
    }),
  );
  hook.current.handleDragEnd(result as DropResult);
  return next;
}

describe('useBlockDragDrop', () => {
  it('moves the dragged block by id after the list changed under the drag', () => {
    // "c" was dragged from index 2; a peer inserted "x" above it meanwhile.
    const after = dropOnto([block('a'), block('x'), block('b'), block('c')], {
      draggableId: 'c',
      source: { index: 2, droppableId: 'blocks' },
      destination: { index: 0, droppableId: 'blocks' },
    });
    expect(after.map((b) => b.id)).toEqual(['c', 'a', 'x', 'b']);
  });

  it('leaves the list alone when the dragged block is gone', () => {
    const before = [block('a')];
    const after = dropOnto(before, {
      draggableId: 'deleted',
      source: { index: 3, droppableId: 'blocks' },
      destination: { index: 0, droppableId: 'blocks' },
    });
    expect(after).toBe(before);
  });
});
