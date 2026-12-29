import { useCallback } from 'react';
import type { DropResult } from '@hello-pangea/dnd';
import type { Block as BlockType } from '../types';

export function useBlockDragDrop(setBlocks: React.Dispatch<React.SetStateAction<BlockType[]>>) {
  const handleDragEnd = useCallback(
    (result: DropResult) => {
      if (!result.destination) return;
      setBlocks((prev) => {
        // By id, not the drag-start index: a host or peer sync can reshape the
        // list mid-drag, and the old index then moved the wrong block (or
        // spliced in undefined when the list had shrunk).
        const from = prev.findIndex((block) => block.id === result.draggableId);
        if (from < 0) return prev;
        const items = Array.from(prev);
        const [reorderedItem] = items.splice(from, 1);
        if (!reorderedItem) return prev;
        items.splice(Math.min(result.destination!.index, items.length), 0, reorderedItem);
        return items;
      });
    },
    [setBlocks],
  );

  return {
    handleDragEnd,
  };
}
